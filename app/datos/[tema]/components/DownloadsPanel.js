"use client";

/* Components */
import SeparatorOption, { useSemicolon } from "@/app/datos/components/SeparatorOption";

/* Hooks */
import { useEffect, useState } from "react";

/* Icons */
import { CheckOutlined, CopyOutlined } from "@ant-design/icons";

/* lib */
import { DATOS_GUIDE_URL } from "@/lib/constants";
import { formatNumber } from "@/lib/utils/formatNumber";
import { megabytes } from "./downloads";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Alert, Button, Collapse, Space, Table } from "antd";

const COPIED_MS = 2000;

/** Public URL of the API (D-068): the one of the environment, or the host of the site with `api.` in front. */
function apiOrigin() {
  const fixed = process.env.NEXT_PUBLIC_DATOS_API_URL;
  if (fixed) return fixed.replace(/\/$/, "");
  const { protocol, host } = window.location;
  return `${protocol}//${host.startsWith("api.") ? host : `api.${host}`}`;
}

/** Copies a text to the clipboard. The old way is the one that works without a secure page. */
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

/** Button that copies a text and says so for a moment. */
function CopyButton({ text, children, testId, type }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return undefined;
    const timer = setTimeout(() => setDone(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [done]);
  return (
    <Button
      size="small"
      type={type}
      icon={done ? <CheckOutlined /> : <CopyOutlined />}
      data-testid={testId}
      onClick={async () => {
        await copy(text);
        setDone(true);
      }}
    >
      {done ? "Copiado" : children}
    </Button>
  );
}

/** Years of a part, as the person reads them. */
const rangeLabel = ({ desde, hasta }) => {
  if (desde == null && hasta == null) return "Todo";
  if (desde == null) return `Hasta ${hasta}`;
  if (hasta == null) return `Desde ${desde}`;
  return desde === hasta ? `${desde}` : `${desde}–${hasta}`;
};

/**
 * DownloadsPanel shows the files of a view as `/datos/{tema}/descargas` gives them: each one with its rows, size and
 * parts, the URL of every part to copy, the relations among files and the scripts for Power Query and Python.
 *
 * @param {Object} data - Answer of `/descargas`.
 * @param {string} viewUrl - Address of the view in the viewer, with its filters.
 * @returns {JSX.Element}
 */
export default function DownloadsPanel({ data, viewUrl }) {
  const [semicolon, setSemicolon] = useSemicolon();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(apiOrigin()), []);

  const files = data.archivos ?? [];
  const urlOf = (part) => (semicolon ? part.url_csv_excel : part.url_csv) ?? part.url_csv;
  const split = files.filter((f) => (f.partes?.length ?? 0) > 1);
  const unsplit = files.filter((f) => !f.partes?.length);

  const columns = [
    { title: "Archivo", dataIndex: "etiqueta", render: (label, file) => `${label} (${file.tabla})` },
    { title: "Filas", dataIndex: "filas", align: "right", render: (rows) => formatNumber(rows) },
    { title: "Tamaño", dataIndex: "bytes_estimados", align: "right", render: (bytes) => `${formatNumber(megabytes(bytes))} MB` },
    {
      title: "",
      align: "right",
      // A file of one part has its button in its own row; one with several parts has them below.
      render: (_, file) =>
        file.partes?.length === 1 && (
          <CopyButton text={urlOf(file.partes[0])} testId={`copy-${file.tabla}`}>
            Copiar URL
          </CopyButton>
        ),
    },
  ];

  return (
    <div data-testid="downloads-panel">
      <Space wrap className={styles.notice}>
        <CopyButton text={typeof window === "undefined" ? viewUrl : `${window.location.origin}${viewUrl}`} testId="copy-view">
          Copiar enlace de esta vista
        </CopyButton>
        {origin && (
          <CopyButton text={`${origin}${viewUrl}`} testId="copy-api">
            Copiar URL de la API (JSON)
          </CopyButton>
        )}
        <SeparatorOption semicolon={semicolon} onChange={setSemicolon} />
      </Space>

      {files.length === 0 && <Alert type="info" showIcon message="Esta vista no tiene archivos para descargar." />}
      {split.length > 0 && (
        <Alert
          type="warning"
          showIcon
          className={styles.notice}
          message={`${split.map((f) => f.etiqueta).join(", ")}: pasa del máximo de una descarga y va en partes por año.`}
          description="Cada parte es un archivo con su URL. En Excel o Power BI se cargan todas y se unen en una sola tabla; el script de Power Query ya lo hace."
        />
      )}
      {unsplit.length > 0 && (
        <Alert
          type="warning"
          showIcon
          className={styles.notice}
          message={`${unsplit.map((f) => f.etiqueta).join(", ") || "Esta vista"}: pasa del máximo de una descarga.`}
          description={unsplit.map((f) => f.sugerencia).find(Boolean) ?? data.sugerencia ?? "Usa filtros, por ejemplo por año, y descarga varios archivos."}
        />
      )}

      <Table
        size="small"
        rowKey="tabla"
        pagination={false}
        scroll={{ x: true }}
        dataSource={files}
        columns={columns}
        expandable={{
          defaultExpandAllRows: true,
          showExpandColumn: files.some((f) => f.partes?.length > 1),
          rowExpandable: (file) => file.partes?.length > 1,
          expandedRowRender: (file) => (
            <Table
              size="small"
              rowKey={(part) => part.url_csv}
              pagination={false}
              showHeader={false}
              dataSource={file.partes}
              columns={[
                { dataIndex: "desde", render: (_, part) => rangeLabel(part) },
                { dataIndex: "filas", align: "right", render: (rows) => `${formatNumber(rows)} filas` },
                { dataIndex: "bytes_estimados", align: "right", render: (bytes) => `${formatNumber(megabytes(bytes))} MB` },
                {
                  align: "right",
                  render: (_, part) => (
                    <CopyButton text={urlOf(part)} testId={`copy-${file.tabla}`}>
                      Copiar URL
                    </CopyButton>
                  ),
                },
              ]}
            />
          ),
        }}
      />

      {data.relaciones?.length > 0 && (
        <>
          <h2>Cómo se relacionan los archivos</h2>
          <ul data-testid="relations">
            {data.relaciones.map((r) => (
              <li key={`${r.desde}-${r.hacia}`}>
                <code>{r.desde}</code> → <code>{r.hacia}</code> ({r.cardinalidad})
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Scripts</h2>
      <Space wrap>
        {data.power_query && (
          <CopyButton text={data.power_query} testId="copy-powerquery">
            Copiar script de Power Query
          </CopyButton>
        )}
        {data.python && (
          <CopyButton text={data.python} testId="copy-python">
            Copiar script de Python
          </CopyButton>
        )}
      </Space>

      <h2>Pasos</h2>
      <Collapse
        defaultActiveKey={["excel", "powerbi"]}
        items={[
          {
            key: "excel",
            label: "Excel",
            children: (
              <ol>
                <li>Copia la URL de un archivo (o de cada parte).</li>
                <li>En Excel: Datos › Obtener datos › Desde otras fuentes › Desde la web; pega la URL y acepta.</li>
                <li>Pulsa Cargar. Cuando haya datos nuevos: Datos › Actualizar todo.</li>
                <li>Si Excel está en español y las columnas salen juntas, marca «Para Excel en español (punto y coma)» y copia de nuevo.</li>
              </ol>
            ),
          },
          {
            key: "powerbi",
            label: "Power BI",
            children: (
              <ol>
                <li>Inicio › Obtener datos › Web; pega la URL de cada archivo, o usa el script de Power Query (Consulta en blanco › Editor avanzado).</li>
                <li>Si pide credenciales, elige «Anónimo».</li>
                <li>
                  Relaciona las tablas en la vista de modelo por <code>work_id</code>, <code>person_id</code> o <code>affiliation_id</code>, como indica la lista de
                  arriba.
                </li>
              </ol>
            ),
          },
        ]}
      />
      <p>
        <a href={DATOS_GUIDE_URL} target="_blank" rel="noreferrer">
          Guía completa: conectar Excel y Power BI a la API
        </a>
      </p>
    </div>
  );
}
