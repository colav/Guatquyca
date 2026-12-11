/**
 * Local catalog checked against the one quyca publishes (`/datos/catalogo`). It runs on the server and
 * the answer is cached.
 *
 * @module lib/catalog/loadCatalog
 */

import { getCatalog } from "../apis/datos.api";
import { getSectionInfo, publishedThemes } from "./catalog";

const warned = new Set();

/**
 * If `/datos/catalogo` fails, the local catalog is used unchecked: the query that follows will report
 * the real error.
 *
 * @returns {Promise<{ themes: Object[], soon: string[], licencia: Object, documentacion: Object[] }>}
 */
export async function loadCatalog() {
  let served = null;
  try {
    served = await getCatalog();
  } catch (error) {
    console.warn(`[catalog] the catalog could not be checked against quyca: ${error.message}`);
  }
  const { themes, soon, warnings } = publishedThemes(served);
  for (const warning of warnings.filter((w) => !warned.has(w))) {
    warned.add(warning);
    console.warn(`[catalog] ${warning}`);
  }
  // The license and the documents are the ones quyca publishes; the local ones if it cannot be read.
  const { licencia, documentacion } = getSectionInfo();
  return { themes, soon, licencia: served?.licencia ?? licencia, documentacion: served?.documentacion ?? documentacion };
}
