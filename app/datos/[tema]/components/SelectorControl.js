"use client";

/* Hooks */
import { useEffect, useRef, useState } from "react";

/* Components */
import FilterLabel from "./FilterLabel";

/* lib */
import { SEARCH_MAX, SEARCH_MIN, variantsOf } from "@/lib/catalog/selector";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Form, Select, Spin, Switch } from "antd";

const SEARCH_DELAY_MS = 250; // F19
const RETRY_DEFAULT_S = 2;
const RETRY_MAX_S = 30;
/** Answers already got in this browser, by theme, list and text: the same word is not asked twice. */
const CACHE = new Map();

/** A wait that the visitor can cut by writing again. */
const pause = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("aborted", "AbortError"));
    });
  });
const NO_NAMES = {}; // a stable value: an effect depends on it

/**
 * One list of a selector: the visitor writes at least three letters, waits a moment and chooses among
 * the names that quyca finds in the other theme. Only the ID goes to the filter.
 */
function VariantSelect({ base, column, variant, index, ids, names, onPick }) {
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState([]);
  const [state, setState] = useState("idle"); // idle | loading | waiting (quyca asked to wait) | error | rejected
  const [reason, setReason] = useState(""); // what quyca says when it does not accept the search (F20)
  const timer = useRef(null);
  const request = useRef(null);
  const label = variant.etiqueta ?? column.etiqueta;

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current?.abort();
    },
    [],
  );

  const look = (text) => {
    clearTimeout(timer.current);
    request.current?.abort();
    const typed = text.trim();
    setSearch(text);
    if (typed.length < SEARCH_MIN || typed.length > SEARCH_MAX) {
      setOptions([]);
      setState("idle");
      return;
    }
    const key = `${base}|${column.col}|${index}|${typed.toLowerCase()}`;
    if (CACHE.has(key)) {
      setOptions(CACHE.get(key));
      setState("idle");
      return;
    }
    setState("loading");
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      const url = `${base}/selector?${new URLSearchParams({ col: column.col, variante: String(index), q: typed })}`;
      try {
        let res = await fetch(url, { signal: controller.signal });
        if (res.status === 429) {
          // Too many queries: say so, wait what quyca asks and try once more. It is not an error of the visitor.
          setState("waiting");
          const seconds = Math.min(Number(res.headers.get("Retry-After")) || RETRY_DEFAULT_S, RETRY_MAX_S);
          await pause(seconds * 1000, controller.signal);
          res = await fetch(url, { signal: controller.signal });
          if (res.status === 429) return; // it keeps saying «Espera un momento…»; writing again asks anew
        }
        const body = await res.json().catch(() => null);
        if (res.status >= 500 || !body) throw new Error("server");
        if (res.status === 400) {
          // quyca did not accept the search: its own message is shown under the search, not «Sin resultados».
          setReason(body.error?.message ?? "La búsqueda no es válida.");
          setOptions([]);
          setState("rejected");
          return;
        }
        const found = res.ok ? body.options.map((o) => ({ value: o.value, label: o.label, name: o.name })) : [];
        if (res.ok) CACHE.set(key, found);
        setOptions(found);
        setState("idle");
      } catch (error) {
        if (error.name === "AbortError") return;
        setOptions([]);
        setState("error");
      }
    }, SEARCH_DELAY_MS);
  };

  const typed = search.trim();
  let empty = "Sin resultados";
  if (typed.length < SEARCH_MIN) empty = `Escribe al menos ${SEARCH_MIN} letras`;
  if (state === "error") empty = "No se pudo buscar. Intenta de nuevo.";
  if (state === "rejected") empty = reason;
  const busy = { loading: "Buscando…", waiting: "Espera un momento…" }[state];

  return (
    <div data-testid={`${column.col}-selector`}>
      <Select
        mode="multiple"
        labelInValue
        showSearch
        filterOption={false}
        aria-label={`${column.etiqueta}: ${label}`}
        allowClear
        style={{ width: "100%" }}
        placeholder="Escribe para buscar…"
        searchValue={search}
        onSearch={look}
        onBlur={() => look("")}
        value={ids.map((id) => ({ value: id, label: names[id]?.name ?? id }))}
        options={options}
        popupMatchSelectWidth={false}
        notFoundContent={
          busy ? (
            <span data-testid="selector-busy">
              <Spin size="small" /> {busy}
            </span>
          ) : (
            empty
          )
        }
        dropdownRender={(menu) => (
          <>
            {menu}
            {busy && options.length > 0 && (
              <div className={styles.selector_busy} data-testid="selector-busy">
                <Spin size="small" /> {busy}
              </div>
            )}
          </>
        )}
        onChange={(chosen, picked) => {
          look("");
          onPick(
            chosen.map((c) => ({ id: c.value, name: [].concat(picked).find((o) => o?.value === c.value)?.name ?? names[c.value]?.name })),
            index,
          );
        }}
      />
      {state === "rejected" && (
        <div role="alert" className={styles.selector_busy} data-testid="selector-rejected">
          {reason}
        </div>
      )}
    </div>
  );
}

/**
 * Filter of a column with `selector` (catalog 1.7): one list with search per variant, such as
 * Instituciones, Facultades, Departamentos and Grupos. All write the IDs in the same filter (OR).
 *
 * @param {string} base - Path of the theme, where `/selector` answers.
 * @param {Object} column - Column of the catalog.
 * @param {Object} values - Filters of the form.
 * @param {Object<string, { name: string, variant: number }>} selected - Names found for the IDs of the URL.
 * @param {(key: string, value: *) => void} onChange
 */
export default function SelectorControl({ base, column, values, selected = NO_NAMES, onChange }) {
  const [names, setNames] = useState(selected);
  useEffect(() => setNames((current) => ({ ...selected, ...current })), [selected]);

  const all = [].concat(values[column.col] ?? []);
  const variants = variantsOf(column.selector);
  const variantOf = (id) => names[id]?.variant ?? 0; // an ID with no name goes to the first list

  const onPick = (chosen, index) => {
    setNames((current) => {
      const next = { ...current };
      for (const { id, name } of chosen) next[id] = { name: name ?? current[id]?.name ?? id, variant: index };
      return next;
    });
    const others = all.filter((id) => variantOf(id) !== index);
    onChange(column.col, [...others, ...chosen.map((c) => c.id)]);
  };

  const dependencies = column.incluir_dependencias;

  return (
    <>
      {variants.map((variant, index) => (
        <Form.Item key={index} label={<FilterLabel text={variant.etiqueta ?? column.etiqueta} help={variant.nota} />} className={`${styles.filter} ${styles.cell}`}>
          <VariantSelect
            base={base}
            column={column}
            variant={variant}
            index={index}
            ids={all.filter((id) => variantOf(id) === index)}
            names={names}
            onPick={onPick}
          />
        </Form.Item>
      ))}
      {dependencies && (
        <Form.Item label={<FilterLabel text="Dependencias" />} className={`${styles.filter} ${styles.cell}`}>
          <label className={styles.dependencies}>
            <Switch
              data-testid={`${column.col}-dependencias`}
              checked={values[`${column.col}__dependencias`] !== "false"}
              onChange={(on) => onChange(`${column.col}__dependencias`, on ? undefined : "false")}
            />
            <span>{dependencies.etiqueta}</span>
          </label>
        </Form.Item>
      )}
    </>
  );
}
