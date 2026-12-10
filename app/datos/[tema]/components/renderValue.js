/* lib */
import { formatNumber } from "@/lib/utils/formatNumber";

const link = (href, text) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {text}
  </a>
);

const isWeb = (value) => /^https?:\/\//i.test(value);

/**
 * Value of a cell according to the type the catalog gives to its column.
 *
 * @param {*} value
 * @param {{ col: string, tipo: string, valores?: Object<string, string> }} column
 * @returns {JSX.Element|string|number}
 */
export default function renderValue(value, { col, tipo, valores }) {
  // D-057: a column with `valores` shows the label of the code the base keeps; the empty one has its own.
  if (valores) return value === null || value === undefined || value === "" ? (valores.__null__ ?? "—") : (valores[String(value)] ?? String(value));
  if (value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length)) return "—";
  if (tipo === "booleano") return value ? "Sí" : "No";
  if (Array.isArray(value)) return value.join(", ");
  if (col === "doi") return link(`https://doi.org/${value}`, value);
  if ((col === "oa_url" || col === "url") && isWeb(value)) return link(value, "Abrir");
  // Years are numbers without thousands separator.
  if (col.includes("year")) return value;
  if (tipo === "decimal") return value.toLocaleString("es-CO", { maximumFractionDigits: 4 });
  return tipo === "entero" ? formatNumber(value) : String(value);
}
