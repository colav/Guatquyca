/* lib */
import { getVersion } from "@/lib/apis/datos.api";

const FORMAT = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * DataVersion tells up to which date the data goes (contract 02 §4.3). Without an answer from quyca it
 * shows nothing: the query of the page reports the failure.
 *
 * @returns {Promise<JSX.Element|null>}
 */
export default async function DataVersion() {
  const version = await getVersion().catch(() => null);
  const date = new Date(version?.fecha_corte ?? "");
  if (Number.isNaN(date.getTime())) return null;

  return <p data-testid="data-version">Datos al {FORMAT.format(date)}</p>;
}
