/* Next */
import { headers } from "next/headers";

/* Components */
import DownloadsPanel from "../components/DownloadsPanel";
import ErrorNotice from "../components/ErrorNotice";

/* lib */
import { describeError, getDownloads, visitorIp } from "@/lib/apis/datos.api";
import { parseFilters, parseSort, requestedFields, selectedColumns } from "@/lib/catalog/catalog";

/**
 * DownloadsList asks quyca for the files of the view (it may take a minute the first time) and shows them. It is a child of
 * the page, inside a Suspense, so that the page is painted before the answer arrives (F27).
 *
 * @param {Object} theme
 * @param {Object} searchParams
 * @param {string} viewUrl - Address of the view in the viewer.
 * @param {string[]|undefined} tablas - The files chosen, when not all (F30).
 * @returns {Promise<JSX.Element>}
 */
export default async function DownloadsList({ theme, searchParams, viewUrl, tablas }) {
  const { filtros, invalid } = parseFilters(searchParams, theme);
  const fields = requestedFields(theme, selectedColumns(theme, searchParams.fields ?? searchParams.cols));
  const sort = parseSort(searchParams.sort, theme);

  const result = invalid.length
    ? { error: { type: "validacion", message: `Revisa estos filtros: ${invalid.join(", ")}.` } }
    : await getDownloads(theme.id, { filtros, fields, sort, tablas, visitor: visitorIp(headers()) }).catch((error) => ({ error: describeError(error) }));

  return result.error ? (
    <ErrorNotice showMessage error={result.error} context="No se pudo preparar la lista de archivos." />
  ) : (
    <DownloadsPanel data={result} viewUrl={viewUrl} />
  );
}
