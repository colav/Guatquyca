/**
 * Several values in one parameter of the URL. Apart from the catalog so that the browser can use it
 * without loading the catalog.
 *
 * @module lib/catalog/values
 */

/** Some values have commas («Bogotá, D.C.»), written as `\,`. */
export const joinValues = (values) => values.map((v) => String(v).replace(/,/g, "\\,")).join(",");

export const splitValues = (text) =>
  text
    .split(/(?<!\\),/)
    .map((v) => v.replace(/\\,/g, ",").trim())
    .filter(Boolean);
