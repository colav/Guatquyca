"use client";

/* Hooks */
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/* lib */
import URLBuilder from "@/lib/utils/URLBuilder";
import { joinValues } from "@/lib/catalog/values";
import { formatNumber } from "@/lib/utils/formatNumber";
import dayjs from "dayjs";

/* Components */
import FilterLabel from "./FilterLabel";
import SelectorControl from "./SelectorControl";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Button, Card, DatePicker, Form, Input, Select, Space } from "antd";

const BOOLEAN_LABELS = { true: "Sí", false: "No" };
const NULL_VALUE = "__null__"; // contract 02 rule 26: the empty value, as a filter
const CONTAINS_MIN = 3; // contract 02 §3.11
const CONTAINS_DELAY_MS = 400;

const tooShort = (text) => !!text && text.length < CONTAINS_MIN;

/** A filter as it is written in the URL. */
const toText = (value) => (Array.isArray(value) ? joinValues(value) : String(value ?? "")).trim();

/** To search a place without minding accents or capitals. */
const plain = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** One text per set of filters, to tell whether the URL changed by something this form did. */
const serialize = (filtros) =>
  Object.entries(filtros)
    .map(([key, value]) => [key, toText(value)])
    .filter(([key, text]) => text && !(key.endsWith("__contiene") && tooShort(text)))
    .sort(([a], [b]) => a.localeCompare(b))
    .map((entry) => entry.join("="))
    .join("&");

/** What the visitor reads of a value: the label of the catalog (`valores`), Sí / No, or the value itself. */
const valueLabel = (column, value) => column.valores?.[String(value)] ?? (column.tipo === "booleano" ? BOOLEAN_LABELS[value] : value);

/**
 * Options of a Select with the count of each value. The rows without value are the last option, «Sin información»,
 * that the URL keeps as `__null__` (D-058); a range cannot take them, so it asks without them.
 */
function facetOptions(column, { groups = [] } = {}, { empty = true } = {}) {
  const options = groups
    .filter((g) => g.value !== null)
    .map((g) => ({ value: String(g.value), label: `${valueLabel(column, g.value)} (${formatNumber(g.count)})` }));
  if (column.tipo === "entero") options.sort((a, b) => Number(b.value) - Number(a.value));
  const none = groups.find((g) => g.value === null && g.count > 0);
  if (empty && none) options.push({ value: NULL_VALUE, label: `${column.valores?.[NULL_VALUE] ?? "Sin información"} (${formatNumber(none.count)})` });
  return options;
}

/**
 * Options of a list that quyca gives fixed (`opciones_fijas`, D-063): no counts, because asking them is slow.
 * The last one is «Sin información» (`__null__`).
 */
function fixedOptions(column) {
  const options = column.opciones_fijas.map((value) => ({ value, label: value }));
  if (column.valores?.[NULL_VALUE]) options.push({ value: NULL_VALUE, label: column.valores[NULL_VALUE] });
  return options;
}

function RangeControl({ column, facets, values, onChange }) {
  return (
    <Space.Compact block>
      {[["gte", "desde"], ["lte", "hasta"]].map(([op, word]) => {
        const key = `${column.col}__${op}`;
        const common = { "aria-label": `${column.etiqueta} ${word}`, placeholder: word, style: { width: "50%" } };
        if (facets) {
          return (
            <Select
              key={key}
              {...common}
              allowClear
              showSearch
              popupMatchSelectWidth={false}
              value={values[key]}
              options={facetOptions(column, facets, { empty: false })}
              onChange={(v) => onChange(key, v)}
            />
          );
        }
        if (column.tipo === "fecha") {
          return (
            <DatePicker
              key={key}
              {...common}
              value={values[key] ? dayjs(values[key]) : null}
              onChange={(date) => onChange(key, date?.format("YYYY-MM-DD"))}
            />
          );
        }
        return <Input key={key} {...common} inputMode="decimal" value={values[key] ?? ""} onChange={(e) => onChange(key, e.target.value)} />;
      })}
    </Space.Compact>
  );
}

/**
 * Values taken from another theme (`opciones`), without counts: they are not the ones of this theme.
 * What is not in the list, such as a place outside Colombia, is offered only when nothing matches, so
 * that Enter does not take a half written name.
 */
function OptionsControl({ column, facets: { groups = [] } = {}, values, onChange }) {
  const [search, setSearch] = useState("");
  const options = groups
    .filter((g) => g.value !== null && g.value !== "")
    .map((g) => ({ value: String(g.value), label: String(g.value) }))
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
  const typed = search.trim();
  const matches = (input, option) => plain(option.value).includes(plain(input.trim()));
  if (typed && !options.some((option) => matches(typed, option))) options.push({ value: typed, label: `Usar «${typed}»` });
  return (
    <Select
      mode="multiple"
      aria-label={column.etiqueta}
      allowClear
      style={{ width: "100%" }}
      placeholder="Todos"
      value={[].concat(values[column.col] ?? [])}
      options={options}
      filterOption={matches}
      searchValue={search}
      onSearch={setSearch}
      onChange={(v) => {
        setSearch("");
        onChange(column.col, v);
      }}
    />
  );
}

function Control({ column, facets, values, onChange }) {
  const { col, etiqueta, filtro, tipo } = column;
  if (filtro === "rango") return <RangeControl column={column} facets={facets} values={values} onChange={onChange} />;
  if (column.opciones) return <OptionsControl column={column} facets={facets} values={values} onChange={onChange} />;

  if (filtro === "contiene") {
    const key = `${col}__contiene`;
    return (
      <Input
        aria-label={etiqueta}
        allowClear
        maxLength={100}
        placeholder={`Contiene… (mínimo ${CONTAINS_MIN} letras)`}
        status={tooShort(values[key]?.trim()) ? "warning" : undefined}
        value={values[key] ?? ""}
        onChange={(e) => onChange(key, e.target.value)}
      />
    );
  }

  if (filtro === "lista" && column.opciones_fijas) {
    return (
      <Select
        mode="multiple"
        aria-label={etiqueta}
        allowClear
        showSearch
        optionFilterProp="label"
        style={{ width: "100%" }}
        placeholder="Todos"
        popupMatchSelectWidth={false}
        value={[].concat(values[col] ?? [])}
        options={fixedOptions(column)}
        onChange={(v) => onChange(col, v)}
      />
    );
  }

  if (filtro === "lista") {
    // Without counts the values are typed by hand.
    return (
      <Select
        mode={facets ? "multiple" : "tags"}
        aria-label={etiqueta}
        allowClear
        style={{ width: "100%" }}
        placeholder={facets ? "Todos" : "Escribe un valor y pulsa Enter"}
        tokenSeparators={facets ? undefined : [","]}
        value={[].concat(values[col] ?? [])}
        options={facetOptions(column, facets)}
        onChange={(v) => onChange(col, v)}
      />
    );
  }

  if (tipo === "booleano") {
    const options = facets
      ? facetOptions(column, facets)
      : Object.entries(BOOLEAN_LABELS).map(([value, label]) => ({ value, label: column.valores?.[value] ?? label }));
    return (
      <Select
        aria-label={etiqueta}
        allowClear
        style={{ width: "100%" }}
        placeholder="Todos"
        value={values[col]}
        options={options}
        onChange={(v) => onChange(col, v)}
      />
    );
  }

  return <Input aria-label={etiqueta} allowClear value={values[col] ?? ""} onChange={(e) => onChange(col, e.target.value)} />;
}

/**
 * FiltersForm edits the filters of the catalog and writes them in the URL. The «contiene» filters apply
 * by themselves shortly after the user stops typing; the others, with the button.
 *
 * @param {Object[]} columns - Filterable columns of the catalog.
 * @param {Object} facets - Answer of `/conteos`, by column.
 * @param {Object} filtros - Applied filters, with the parameter names of quyca.
 * @param {Object} selected - Names of the IDs of the selectors, by column (catalog 1.7).
 * @param {Object} urlParams - Current parameters of the URL.
 * @returns {JSX.Element}
 */
export default function FiltersForm({ columns, facets, filtros, selected = {}, urlParams }) {
  const router = useRouter();
  const pathname = usePathname();
  const [values, setValues] = useState(filtros);
  const sent = useRef(serialize(filtros));
  const applied = serialize(filtros);

  const onChange = (key, value) => setValues((current) => ({ ...current, [key]: value }));

  const go = (next) => {
    sent.current = serialize(next);
    const params = {
      ...(urlParams.max && { max: urlParams.max }),
      ...((urlParams.fields ?? urlParams.cols) && { fields: urlParams.fields ?? urlParams.cols }),
      ...(urlParams.sort && { sort: urlParams.sort }),
    };
    for (const [key, value] of Object.entries(next)) {
      const text = toText(value);
      if (text && !(key.endsWith("__contiene") && tooShort(text))) params[key] = text;
    }
    router.push(URLBuilder(pathname, params), { scroll: false });
  };

  // The URL changed from outside (back button, a link): the form follows it. What it sent itself is not
  // copied back, so that the letters typed meanwhile are not lost.
  useEffect(() => {
    if (applied === sent.current) return;
    sent.current = applied;
    setValues(filtros);
  }, [applied]);

  const containsKeys = columns.filter((c) => c.filtro === "contiene").map((c) => `${c.col}__contiene`);
  const typed = containsKeys.map((key) => (values[key] ?? "").trim()).join("\n");
  const typedBefore = useRef(typed);
  useEffect(() => {
    if (typed === typedBefore.current) return undefined;
    const timer = setTimeout(() => {
      typedBefore.current = typed;
      if (serialize(values) !== sent.current && !containsKeys.some((key) => tooShort(values[key]?.trim()))) go(values);
    }, CONTAINS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  // F17: every filter is always visible, in a regular grid. A numeric range takes half a cell; the rest, one cell.
  // A range with a list of years (Selects) needs the whole cell; the numeric and the date ones, no.
  const cellOf = (column) => (column.filtro === "rango" && column.tipo !== "fecha" && !facets[column.col] ? styles.cell_range : styles.cell);
  const hasPlaces = columns.some((c) => c.opciones);
  const grid = (
    <div className={styles.filters_grid}>
      {columns.map((column) =>
        column.selector ? (
          <SelectorControl key={column.col} base={pathname} column={column} values={values} selected={selected[column.col]} onChange={onChange} />
        ) : (
          <Form.Item
            key={column.col}
            label={<FilterLabel text={column.etiqueta} />}
            className={`${styles.filter} ${cellOf(column)}`}
            extra={facets[column.col]?.truncado ? "Se muestran solo los primeros 1.000 valores." : null}
          >
            <Control column={column} facets={facets[column.col]} values={values} onChange={onChange} />
          </Form.Item>
        ),
      )}
      {hasPlaces && (
        <p className={styles.grid_note}>Departamento y ciudad: lista de Colombia; solo cuenta registros con afiliación conocida.</p>
      )}
    </div>
  );

  return (
    <Card size="small" className={styles.notice}>
      <Form layout="vertical" size="small" onFinish={() => go(values)}>
        {grid}
        <Space>
          <Button type="primary" htmlType="submit">
            Aplicar filtros
          </Button>
          <Button
            onClick={() => {
              setValues({});
              go({});
            }}
          >
            Limpiar
          </Button>
        </Space>
      </Form>
    </Card>
  );
}
