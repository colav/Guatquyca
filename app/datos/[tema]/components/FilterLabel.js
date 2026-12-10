"use client";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Tooltip } from "antd";

/**
 * Label of a filter: always one line, cut with «…» when it does not fit, and the whole text in a tooltip,
 * so that the controls of the grid keep the same line (F17).
 *
 * @param {string} text
 * @returns {JSX.Element}
 */
export default function FilterLabel({ text }) {
  return (
    <Tooltip title={text} mouseEnterDelay={0.3}>
      <span className={styles.filter_label}>{text}</span>
    </Tooltip>
  );
}
