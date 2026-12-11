"use client";

/* lib */
import { formatNumber } from "@/lib/utils/formatNumber";
import { SPLIT_ADVICE } from "./downloads";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Alert } from "antd";

const TITLES = {
  validacion: "La consulta no es válida.",
  limite: "Se alcanzó el límite de consultas.",
  pesada: "La consulta es demasiado pesada.",
  servidor: "El servicio de datos tuvo un problema.",
  red: "No fue posible conectar con el servicio de datos.",
};

/**
 * ErrorNotice explains a failure of the data service by its type (contract 02 §4.5), inside the page.
 *
 * @param {{ type: string, message?: string, retryAfter?: number|null, total?: number|null }} error
 * @param {string} [context] - What could not be loaded.
 * @param {boolean} [showMessage] - Also shows the message and the type that quyca gave (F26), for pages that explain a failure.
 * @param {boolean} [download] - The failure is of a download: its limit is of downloads at the same time.
 * @returns {JSX.Element}
 */
export default function ErrorNotice({ error, context, download, showMessage }) {
  let advice = "Intenta de nuevo en unos minutos.";
  if (error.type === "pesada") advice = "Agrega filtros, o muestra menos columnas o filas por página.";
  if (error.type === "validacion") advice = error.message || "Revisa los filtros.";
  // Only the CSV brings a total: the view has more rows than a file admits.
  if (error.total) advice = `El resultado tiene ${formatNumber(error.total)} filas. ${SPLIT_ADVICE}`;
  if (error.type === "limite") {
    const unit = Number(error.retryAfter) === 1 ? "segundo" : "segundos";
    advice = error.retryAfter ? `Intenta de nuevo en ${error.retryAfter} ${unit}.` : "Espera un minuto e intenta de nuevo.";
  }

  let title = TITLES[error.type] ?? TITLES.servidor;
  if (download && error.type === "limite") {
    const unit = Number(error.retryAfter) === 1 ? "segundo" : "segundos";
    const wait = error.retryAfter ? `en ${error.retryAfter} ${unit}` : "en un momento";
    title = `Hay otras descargas en curso; intenta ${wait}.`;
    advice = "";
  }

  return (
    <Alert
      data-testid={`data-error-${error.type}`}
      className={styles.notice}
      type={error.type === "servidor" || error.type === "red" ? "error" : "warning"}
      showIcon
      message={title}
      description={
        <>
          {context ? `${context} ${advice}` : advice}
          {showMessage && error.message && (
            <div data-testid="data-error-detail">
              Detalle técnico ({error.type}{error.status ? `, ${error.status}` : ""}): {error.message}
            </div>
          )}
        </>
      }
    />
  );
}
