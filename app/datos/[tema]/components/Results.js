/* Next */
import Link from "next/link";
import { headers } from "next/headers";

/* Components */
import DataTable from "./DataTable";
import EmptyCard from "@/app/components/ClientSide/EmptyCard/EmptyCard";
import ErrorNotice from "./ErrorNotice";
import PaginationController from "@/app/components/ClientSide/PaginationController/PaginationController";
import Toolbar from "./Toolbar";
import { toUrlParams } from "./Filters";

/* lib */
import { describeError, listRows, reachableRows, toPaging, visitorIp } from "@/lib/apis/datos.api";
import {
  listColumns,
  parseFilters,
  parseSort,
  pickFields,
  relatedTables,
  requestedFields,
  selectedColumns,
  titleLabel,
} from "@/lib/catalog/catalog";
import URLBuilder from "@/lib/utils/URLBuilder";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Alert } from "antd";

/** One page of the theme with its total (`meta.count`); the titles come in the rows. */
async function getRows(theme, filtros, paging, columns, sort, visitor) {
  const fields = requestedFields(theme, columns);
  const { data, meta } = await listRows(theme.id, {
    filtros,
    fields,
    sort,
    page: paging.page,
    max: paging.max,
    visitor,
  });
  return { data: data.map((row) => pickFields(row, [...fields, "title"])), total: meta.count };
}

/**
 * Results is the server component that asks one page and lays out toolbar, table and pages.
 *
 * @param {Object} theme
 * @param {string[]} themes - Ids of the published themes, to link a detail with another.
 * @param {Object} searchParams
 * @returns {Promise<JSX.Element>}
 */
export default async function Results({ theme, themes, searchParams }) {
  const { filtros, invalid } = parseFilters(searchParams, theme);
  const paging = toPaging(searchParams.page, searchParams.max);
  const columns = selectedColumns(theme, searchParams.fields ?? searchParams.cols);
  const sort = parseSort(searchParams.sort, theme);
  const urlParams = { ...toUrlParams(searchParams), page: String(paging.page), max: String(paging.max) };

  const rows =
    !invalid.length && !paging.beyondCap
      ? await getRows(theme, filtros, paging, columns, sort, visitorIp(headers())).catch((error) => ({
          error: describeError(error),
        }))
      : null;

  const total = rows?.total ?? null;
  const reachable = total === null ? 0 : reachableRows(total, paging.max);

  return (
    <div id="list">
      {invalid.length > 0 && (
        <ErrorNotice error={{ type: "validacion", message: `Revisa estos filtros: ${invalid.join(", ")}.` }} />
      )}
      {rows?.error && <ErrorNotice error={rows.error} />}

      {total !== null && (
        <Toolbar
          theme={theme.id}
          total={total}
          catalogColumns={listColumns(theme)}
          clave={theme.clave}
          related={relatedTables(theme)}
          yearFilter={theme.columnas.find((c) => c.filtro === "rango" && /year/.test(c.col))?.etiqueta}
          columns={columns}
          filtros={filtros}
          sort={sort}
          urlParams={urlParams}
        />
      )}

      {paging.beyondCap && (
        <Alert
          type="info"
          showIcon
          className={styles.notice}
          message="No es posible avanzar más en esta consulta."
          description={
            <>
              Se pueden recorrer unas 100.000 filas. Afina los filtros para ver las demás, o{" "}
              <Link href={URLBuilder(`/datos/${theme.id}`, urlParams, { page: 1 })}>vuelve a la primera página</Link>.
            </>
          }
        />
      )}

      {rows?.data &&
        (rows.data.length ? (
          <DataTable
            theme={theme.id}
            themes={themes}
            rows={rows.data}
            columns={columns}
            keyColumn={theme.clave}
            titleLabel={titleLabel(theme)}
            titleColumn={theme.titulo.de === "raiz" ? theme.titulo.col : undefined}
            sort={sort}
            sortable={theme.columnas.filter((c) => c.ordenable).map((c) => c.col)}
            urlParams={urlParams}
          />
        ) : (
          <EmptyCard text="No hay resultados con estos filtros." />
        ))}

      {total > reachable && (
        <p className={styles.hint}>Las páginas llegan hasta unas 100.000 filas. Afina los filtros para ver las demás.</p>
      )}
      {total > 0 && <PaginationController totalItems={reachable} searchParams={urlParams} />}
    </div>
  );
}
