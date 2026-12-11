/* lib */
import { getVersion } from "@/lib/apis/datos.api";
import { attributionText } from "@/lib/catalog/dictionaryFile";

/* Styles */
import styles from "../styles.module.css";

/**
 * Attribution that goes with the data: the version they are cited with is their cut-off date, `AAAA-MM-DD`.
 *
 * @param {{ fecha_corte?: string }|null} version
 * @returns {string|undefined}
 */
export const cutoff = (version) => (/^\d{4}-\d{2}-\d{2}/.test(version?.fecha_corte ?? "") ? version.fecha_corte.slice(0, 10) : undefined);

/**
 * License of the data (D-049), from the catalog: the license, how to cite the data and the warning that
 * no sensitive personal data is published.
 *
 * @param {Object} licencia - `catalogo.licencia`.
 * @param {{ titulo: string, url: string }[]} documentacion - `catalogo.documentacion`.
 * @returns {Promise<JSX.Element|null>}
 */
export default async function License({ licencia, documentacion }) {
  if (!licencia) return null;
  const version = await getVersion().catch(() => null);
  const limits = documentacion?.find((doc) => doc.url.includes("fuentes_y_limitaciones"));

  return (
    <p className={styles.license} data-testid="license">
      Datos abiertos bajo licencia{" "}
      <a href={licencia.url} target="_blank" rel="noopener noreferrer">
        {licencia.nombre}
      </a>
      . Cítalos como: {attributionText(licencia, cutoff(version))} {licencia.aviso_sensibles}
      {limits && (
        <>
          {" "}
          <a href={limits.url} target="_blank" rel="noopener noreferrer">
            {limits.titulo}
          </a>
          .
        </>
      )}
    </p>
  );
}
