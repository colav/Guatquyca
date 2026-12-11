"use client";

/* Components */
import ErrorNotice from "./ErrorNotice";
import RelatedDownloads from "./RelatedDownloads";
import SeparatorOption, { SEMICOLON, useSemicolon } from "@/app/datos/components/SeparatorOption";

/* Hooks */
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/* Icons */
import { DownloadOutlined, LinkOutlined, SettingOutlined } from "@ant-design/icons";

/* lib */
import URLBuilder from "@/lib/utils/URLBuilder";
import { joinValues } from "@/lib/catalog/values";
import { formatNumber } from "@/lib/utils/formatNumber";
import { SPLIT_ADVICE, duration, focusYearFilter, megabytes, saveSmall, startLarge, tooBig } from "./downloads";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Alert, Button, Checkbox, Flex, Popover, Space } from "antd";

/** Whether the menu of columns is open, by theme: in some browsers the toolbar is mounted again when the table arrives. */
let menuOf = { theme: null, open: false };

/**
 * Toolbar shows the total, the column selector and the CSV download of the filtered view.
 *
 * @param {string} theme - Id of the theme.
 * @param {number} total - Rows that match the filters.
 * @param {Object[]} catalogColumns - Every column the catalog allows.
 * @param {{ tabla: string, etiqueta: string }[]} related - Tables of the detail that can be downloaded.
 * @param {string} [yearFilter] - Label of the range filter of the year, if the theme has one.
 * @param {string} clave - Key column: «Quitar todas» leaves it, as the title, which is always shown.
 * @param {Object[]} columns - Columns on screen.
 * @param {Object} filtros - Applied filters.
 * @param {string} [sort] - Order of the table (`col` or `-col`); the CSV keeps it.
 * @param {Object} urlParams - Current parameters of the URL.
 * @returns {JSX.Element}
 */
export default function Toolbar({ theme, total, catalogColumns, clave, related, yearFilter, columns, filtros, sort, urlParams }) {
  const router = useRouter();
  const pathname = usePathname();
  const [downloading, setDownloading] = useState(false);
  // F27: the button answers at once while the page of the files is made.
  const [connecting, startConnecting] = useTransition();
  const [state, setState] = useState({});
  const [semicolon, setSemicolon] = useSemicolon();
  // F21: the menu of columns stays open while the table is renewed; only a click outside or the button closes it.
  const [columnsOpen, setOpen] = useState(menuOf.theme === theme && menuOf.open);
  const setColumnsOpen = (open) => {
    menuOf = { theme, open };
    setOpen(open);
  };

  const setColumns = (cols) => {
    // `cols` is the old name of `fields`; it is dropped so that the URL has only one.
    const { cols: _old, ...rest } = urlParams;
    if (cols.length) router.replace(URLBuilder(pathname, rest, { fields: cols.join(",") }), { scroll: false });
  };

  const filters = Object.fromEntries(Object.entries(filtros).map(([k, v]) => [k, Array.isArray(v) ? joinValues(v) : v]));
  const params = { ...filters, ...(sort && { sort }), fields: columns.map((c) => c.col).join(","), ...(semicolon && { sep: SEMICOLON }) };
  const url = URLBuilder(`${pathname}/csv`, params);
  // What was said about a download belongs to the view that asked for it.
  const { error, confirm, over, started } = state.url === url ? state : {};

  const run = async (task) => {
    setDownloading(true);
    setState({});
    try {
      await task();
    } catch {
      setState({ url, error: { type: "red" } });
    } finally {
      setDownloading(false);
    }
  };

  const download = () =>
    run(async () => {
      const response = await fetch(URLBuilder(`${pathname}/csv/estimar`, params));
      const body = await response.json().catch(() => null);
      if (!response.ok) return setState({ url, error: body?.error ?? { type: "servidor" } });
      if (tooBig(body)) return setState({ url, over: body });
      if (body.grande) return setState({ url, confirm: body });
      const failed = await saveSmall(url, `impactu_${theme}.csv`);
      if (failed) setState({ url, error: failed });
    });

  const downloadLarge = async () => {
    setState({ url, started: true });
    const failed = await startLarge(url);
    if (failed) setState({ url, error: failed });
  };

  const size = confirm && megabytes(confirm.bytes_estimados);

  return (
    <>
      <Flex justify="space-between" align="center" wrap="wrap" gap={8} className={styles.toolbar}>
        <b data-testid="total">
          {formatNumber(total)} {total === 1 ? "resultado" : "resultados"}
        </b>
        <Space wrap>
          <SeparatorOption semicolon={semicolon} onChange={setSemicolon} />
          <Popover
            trigger="click"
            open={columnsOpen}
            onOpenChange={setColumnsOpen}
            placement="bottomRight"
            content={
              <>
                <Space size="small">
                  <Button type="link" size="small" onClick={() => setColumns(catalogColumns.map((c) => c.col))}>
                    Seleccionar todas
                  </Button>
                  <Button type="link" size="small" onClick={() => setColumns([clave])}>
                    Quitar todas
                  </Button>
                </Space>
                <Checkbox.Group
                  className={styles.columns}
                  value={columns.map((c) => c.col)}
                  onChange={setColumns}
                  options={catalogColumns.map((c) => ({ value: c.col, label: c.etiqueta }))}
                />
              </>
            }
          >
            <Button size="small" icon={<SettingOutlined />}>
              Columnas
            </Button>
          </Popover>
          <Button
            size="small"
            icon={<DownloadOutlined />}
            loading={downloading}
            disabled={!total}
            onClick={download}
          >
            Descargar CSV
          </Button>
          <Button
            size="small"
            icon={<LinkOutlined />}
            data-testid="connect"
            loading={connecting}
            disabled={connecting}
            onClick={() => startConnecting(() => router.push(URLBuilder(`${pathname}/descargas`, { ...filters, ...(sort && { sort }), fields: columns.map((c) => c.col).join(",") })))}
          >
            {connecting ? "Preparando…" : "Conectar por API"}
          </Button>
          {related.length > 0 && <RelatedDownloads pathname={pathname} filters={filters} tables={related} yearFilter={yearFilter} semicolon={semicolon} />}
        </Space>
      </Flex>
      {confirm && (
        <Alert
          data-testid="csv-confirm"
          type="info"
          showIcon
          className={styles.notice}
          message={`La descarga tiene ${formatNumber(confirm.total)} filas, unos ${formatNumber(size)} MB; ${duration(size)}.`}
          description={
            <Space>
              <Button size="small" type="primary" onClick={downloadLarge}>
                Confirmar descarga
              </Button>
              <Button size="small" onClick={() => setState({})}>
                Cancelar
              </Button>
            </Space>
          }
        />
      )}
      {over && (
        <Alert
          data-testid="csv-limit"
          type="warning"
          showIcon
          className={styles.notice}
          message={`El resultado tiene ${tooBig(over)}.`}
          description={
            <Space direction="vertical" size={4}>
              <span>{SPLIT_ADVICE}</span>
              {yearFilter && (
                <Button size="small" onClick={() => focusYearFilter(yearFilter)}>
                  Filtrar por año
                </Button>
              )}
            </Space>
          }
        />
      )}
      {started && (
        <Alert
          data-testid="csv-started"
          type="success"
          showIcon
          closable
          onClose={() => setState({})}
          className={styles.notice}
          message="Preparando la descarga: aparecerá en las descargas del navegador."
        />
      )}
      {error && <ErrorNotice download error={error} context="No se pudo descargar el archivo." />}
    </>
  );
}
