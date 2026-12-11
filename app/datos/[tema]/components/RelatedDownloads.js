"use client";

/* Hooks */
import { useEffect, useRef, useState } from "react";

/* Icons */
import { DownloadOutlined } from "@ant-design/icons";

/* lib */
import { SEMICOLON } from "@/app/datos/components/SeparatorOption";
import URLBuilder from "@/lib/utils/URLBuilder";
import { formatNumber } from "@/lib/utils/formatNumber";
import { SPLIT_ADVICE, focusYearFilter, megabytes, saveSmall, startLarge, tooBig } from "./downloads";

/* UI Library Components */
import { Alert, Button, Checkbox, Modal, Space } from "antd";

const ESTIMATES_AT_ONCE = 2;
const WAIT_ATTEMPTS = 12; // a slot is free in a minute or two; this is the longest it waits
const DEFAULT_WAIT_SECONDS = 60;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What can be said of a table from its estimate: whether it can be chosen and its text. */
function describe(estimate) {
  if (!estimate) return { text: "calculando…", disabled: true };
  if (estimate.error) return { text: "no se pudo calcular", disabled: true };
  if (!estimate.total) return { text: "sin filas con estos filtros", disabled: true };
  const big = tooBig(estimate);
  if (big) return { text: `no cabe: ${big}. ${SPLIT_ADVICE}`, disabled: true };
  return { text: `${formatNumber(estimate.total)} filas, unos ${formatNumber(megabytes(estimate.bytes_estimados))} MB`, disabled: false };
}

/** Short reason of a failed download. */
function failure(error) {
  if (error.type === "limite") return "Hay otras descargas en curso; intenta de nuevo en unos minutos.";
  if (error.type === "validacion" && error.total) return `Tiene ${formatNumber(error.total)} filas. ${SPLIT_ADVICE}`;
  if (error.type === "red") return "No fue posible conectar con el servicio de datos.";
  return "El servicio de datos tuvo un problema. Intenta de nuevo en unos minutos.";
}

/**
 * RelatedDownloads offers the tables of the detail that the catalog lets download (`descargable`), each
 * as a file of its own with the filters of the view, so that they can be related by their key in Excel
 * or Power BI. Quyca lets one large download run at a time: the next one waits for its turn.
 *
 * @param {string} pathname - Path of the theme.
 * @param {Object} filters - Filters of the view, as they travel in the URL.
 * @param {{ tabla: string, etiqueta: string }[]} tables
 * @param {string} [yearFilter] - Label of the range filter of the year: the dialog offers to go to it.
 * @param {boolean} semicolon - Separator for Excel in Spanish.
 * @returns {JSX.Element}
 */
export default function RelatedDownloads({ pathname, filters, tables, yearFilter, semicolon }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState([]);
  const [estimates, setEstimates] = useState({});
  const [progress, setProgress] = useState(null);
  const stop = useRef(false);

  const query = (tabla) => ({ ...filters, tabla, ...(semicolon && { sep: SEMICOLON }) });
  // The estimates belong to the filters they were asked with.
  const signature = URLBuilder(pathname, filters);
  const known = estimates.signature === signature ? estimates.byTable : {};

  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    const pending = tables.map((t) => t.tabla).filter((tabla) => !known[tabla]);
    const next = async () => {
      while (current && pending.length) {
        const tabla = pending.shift();
        const response = await fetch(URLBuilder(`${pathname}/csv/estimar`, query(tabla))).catch(() => null);
        const body = await response?.json().catch(() => null);
        const estimate = response?.ok && body ? body : { error: body?.error ?? { type: "servidor" } };
        if (current) setEstimates((s) => ({ signature, byTable: { ...(s.signature === signature ? s.byTable : {}), [tabla]: estimate } }));
      }
    };
    for (let i = 0; i < ESTIMATES_AT_ONCE; i += 1) next();
    return () => {
      current = false;
    };
  }, [open, signature]);

  const mark = (tabla, status) =>
    setProgress((p) => ({ ...p, items: p.items.map((item) => (item.tabla === tabla ? { ...item, ...status } : item)) }));

  const run = async () => {
    stop.current = false;
    const queue = tables.filter((t) => chosen.includes(t.tabla) && !describe(known[t.tabla]).disabled);
    setProgress({ running: true, items: queue.map((t) => ({ ...t, state: "pendiente" })) });
    for (const table of queue) {
      if (stop.current) break;
      const url = URLBuilder(`${pathname}/csv`, query(table.tabla));
      mark(table.tabla, { state: "descargando" });
      if (!known[table.tabla].grande) {
        const failed = await saveSmall(url, `impactu_${table.tabla}.csv`);
        mark(table.tabla, failed ? { state: "error", error: failed } : { state: "lista" });
        continue;
      }
      // Quyca lets one large download run at a time: while another one goes on, it answers 429.
      for (let attempt = 1; attempt <= WAIT_ATTEMPTS && !stop.current; attempt += 1) {
        const failed = await startLarge(url);
        if (!failed) {
          mark(table.tabla, { state: "iniciada" });
          break;
        }
        if (failed.type !== "limite" || attempt === WAIT_ATTEMPTS) {
          mark(table.tabla, { state: "error", error: failed });
          break;
        }
        for (let left = failed.retryAfter || DEFAULT_WAIT_SECONDS; left > 0 && !stop.current; left -= 1) {
          mark(table.tabla, { state: "esperando", left });
          await sleep(1000);
        }
      }
      if (stop.current) mark(table.tabla, { state: "cancelada" });
    }
    setProgress((p) => ({ ...p, running: false }));
  };

  const finish = () => {
    stop.current = true;
    setOpen(false);
  };
  const states = {
    pendiente: "en espera de turno",
    descargando: "descargando…",
    iniciada: "iniciada; revísala en las descargas del navegador",
    lista: "descargada",
    cancelada: "cancelada",
  };
  const statusText = (item) => {
    if (item.state === "esperando") return `hay otras descargas en curso; reintento en ${item.left} s`;
    if (item.state === "error") return "no se pudo descargar";
    return states[item.state];
  };

  return (
    <>
      <Button size="small" icon={<DownloadOutlined />} onClick={() => setOpen(true)} data-testid="related-open">
        Descargar tablas relacionadas
      </Button>
      <Modal
        open={open}
        title="Descargar tablas relacionadas"
        onCancel={finish}
        destroyOnClose={false}
        footer={
          <Space>
            <Button onClick={finish}>{progress?.running ? "Detener y cerrar" : "Cerrar"}</Button>
            <Button
              type="primary"
              data-testid="related-run"
              disabled={!chosen.some((tabla) => !describe(known[tabla]).disabled) || progress?.running}
              onClick={run}
            >
              Descargar seleccionadas
            </Button>
          </Space>
        }
      >
        <p>
          Cada tabla se descarga como un archivo aparte, con los filtros de esta vista. Todas traen en la primera
          columna la clave del registro principal, para relacionarlas en Excel o Power BI.
        </p>
        <Checkbox.Group
          value={chosen}
          onChange={setChosen}
          style={{ display: "flex", flexDirection: "column", gap: 6 }}
          options={tables.map((t) => {
            const { text, disabled } = describe(known[t.tabla]);
            return { value: t.tabla, disabled, label: `${t.etiqueta} (${t.tabla}): ${text}` };
          })}
        />
        {tables.some((t) => known[t.tabla] && tooBig(known[t.tabla])) && yearFilter && (
          <Button
            size="small"
            style={{ marginTop: 8 }}
            data-testid="related-year"
            onClick={() => {
              finish();
              focusYearFilter(yearFilter);
            }}
          >
            Filtrar por año
          </Button>
        )}
        {progress && (
          <div data-testid="related-progress" style={{ marginTop: 16 }}>
            {progress.items.map((item) => (
              <Alert
                key={item.tabla}
                showIcon
                style={{ marginBottom: 6 }}
                type={{ lista: "success", iniciada: "success", error: "error", esperando: "warning" }[item.state] ?? "info"}
                message={`${item.etiqueta}: ${statusText(item)}`}
                description={item.error ? failure(item.error) : null}
              />
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}
