/* lib */
import { formatNumber } from "@/lib/utils/formatNumber";

/** Megabytes of a size in bytes, never less than one. */
export const megabytes = (bytes) => Math.max(1, Math.round(bytes / 1e6));

/** Time of a large download, by the size of the file; it travels compressed, about a third. */
export function duration(mb) {
  if (mb < 20) return "puede tardar menos de un minuto";
  return mb < 100 ? "puede tardar 1–2 minutos" : "puede tardar varios minutos";
}

/**
 * Why a download does not fit, from the answer of `csv/estimar`: more rows or more bytes than quyca allows.
 *
 * @param {{ total: number, max: number, bytes_estimados?: number, max_bytes?: number }} estimate
 * @returns {string|null} A phrase that goes after «El resultado tiene», or null when it fits.
 */
export function tooBig({ total, max, bytes_estimados: bytes, max_bytes: maxBytes }) {
  if (total > max) return `${formatNumber(total)} filas y el máximo por descarga es ${formatNumber(max)}`;
  if (maxBytes && bytes > maxBytes) {
    return `unos ${formatNumber(megabytes(bytes))} MB y el máximo por descarga es ${formatNumber(megabytes(maxBytes))} MB`;
  }
  return null;
}

/** What to do when a download does not fit: several files, each with a part of the data. */
export const SPLIT_ADVICE = "Usa filtros, por ejemplo por año, y descarga varios archivos.";

/**
 * Takes the visitor to the filter of the year, to start splitting a download.
 *
 * @param {string} label - Label of the range filter of the year, such as «Año de publicación».
 */
export function focusYearFilter(label) {
  const input = document.querySelector(`[aria-label="${label} desde"]`);
  input?.scrollIntoView({ block: "center", behavior: "smooth" });
  input?.focus({ preventScroll: true });
}

/** Saves a small file. It is read here, and not opened as a link, so that a failure is explained in the page. */
export async function saveSmall(url, fallbackName) {
  const response = await fetch(url);
  if (!response.ok) return (await response.json().catch(() => null))?.error ?? { type: "servidor" };
  const blob = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = blob;
  link.download = response.headers.get("content-disposition")?.match(/filename="?([^";]+)"?/)?.[1] ?? fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blob);
  return null;
}

const FRAME_WAIT_MS = 4000;

/**
 * A large file is left to the downloads of the browser: it goes to disk as it arrives and goes on if
 * the visitor moves to another view. It is asked in a hidden frame, which only loads a page when the
 * answer is not a file; that is how a failure is known. A file that starts does not announce itself,
 * so the answer is «no failure» when none arrives in a few seconds.
 *
 * @param {string} url
 * @returns {Promise<Object|null>} The error that quyca gave, or null if the download started.
 */
export function startLarge(url) {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    const timer = setTimeout(() => resolve(null), FRAME_WAIT_MS);
    frame.onload = () => {
      clearTimeout(timer);
      let error = { type: "servidor" };
      try {
        error = JSON.parse(frame.contentDocument.body.textContent).error ?? error;
      } catch {}
      frame.remove();
      resolve(error);
    };
    frame.src = url;
    document.body.appendChild(frame);
  });
}
