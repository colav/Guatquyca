"use client";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Tooltip } from "antd";

/**
 * Label of a filter: always one line, cut with «…» when it does not fit, and the whole text in a tooltip,
 * so that the controls of the grid keep the same line (F17).
 *
 * With `help` (the `nota` of a variant of a selector, F32) a small (?) button follows the label: its text opens on hover, with
 * the keyboard (focus) and on touch (click).
 *
 * @param {string} text
 * @param {string} [help]
 * @returns {JSX.Element}
 */
export default function FilterLabel({ text, help }) {
  const label = (
    <Tooltip title={text} mouseEnterDelay={0.3}>
      <span className={styles.filter_label}>{text}</span>
    </Tooltip>
  );
  if (!help) return label;

  return (
    <span className={styles.filter_help_row}>
      {label}
      <Tooltip title={help} trigger={["hover", "focus", "click"]} placement="topLeft">
        <button type="button" className={styles.help_button} aria-label={`Ayuda: ${text}`} data-testid="filter-help">
          ?
        </button>
      </Tooltip>
    </span>
  );
}
