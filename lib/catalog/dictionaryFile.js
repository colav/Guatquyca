/**
 * File of the data dictionary: written in the browser from the rows that the server builds from the
 * catalog (`dictionary`). It has no imports so that the catalog does not travel to the browser.
 *
 * @module lib/catalog/dictionaryFile
 */

export const DICTIONARY_HEADER = ["archivo", "columna", "etiqueta", "tipo", "descripcion", "relacion"];

const quote = (value, delimiter, always = false) => {
  const text = String(value ?? "");
  return always || text.includes(delimiter) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Text of the dictionary file: the license and the way to relate the files as comments, then the table.
 *
 * @param {string[][]} rows - Rows of `dictionaryRows`, without the header.
 * @param {{ comments: string[], delimiter?: string }} options - `comments`: lines that go first, as `#` lines in
 *   quotes, so that a spreadsheet keeps each one in a single cell.
 * @returns {string}
 */
export function dictionaryCsv(rows, { comments, delimiter = "," }) {
  const lines = [
    ...comments.map((text) => quote(`# ${text.replace(/[\r\n]+/g, " ")}`, delimiter, true)),
    DICTIONARY_HEADER.join(delimiter),
    ...rows.map((r) => r.map((v) => quote(v, delimiter)).join(delimiter)),
  ];
  return `${lines.join("\r\n")}\r\n`;
}

/** Attribution text of the license, with the cut-off date of the data, as a sentence (the catalog leaves out the period). */
export function attributionText(licencia, fechaCorte) {
  const text = (licencia?.atribucion ?? "").replace("{fecha_corte}", fechaCorte ?? "").trim();
  return text && !/[.!?]$/.test(text) ? `${text}.` : text;
}

/** Line that explains how the files are related. */
export const RELATE_COMMENT =
  "Cómo relacionar los archivos: cada archivo de una tabla relacionada trae en su primera columna la clave del registro principal " +
  "(por ejemplo work_id en work_authors, que se une con work_id en productos). En Excel, use Datos > Obtener datos > Combinar consultas " +
  "(Power Query); en Power BI, Modelo > Administrar relaciones; en ambos, por esa columna. La columna relacion de este diccionario indica con qué se une cada clave.";