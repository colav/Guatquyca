"use client";

/* Hooks */
import { useEffect, useState } from "react";

/* UI Library Components */
import { Checkbox } from "antd";

const KEY = "datos.csv.separador";
export const SEMICOLON = "punto_y_coma";

/**
 * Whether the CSV files go separated by semicolons, for Excel in Spanish. The choice is kept in the
 * browser; where it cannot be kept (private mode) it lasts the visit.
 *
 * @returns {[boolean, (value: boolean) => void]}
 */
export function useSemicolon() {
  const [semicolon, setSemicolon] = useState(false);
  useEffect(() => {
    try {
      setSemicolon(localStorage.getItem(KEY) === SEMICOLON);
    } catch {}
  }, []);
  const change = (value) => {
    setSemicolon(value);
    try {
      if (value) localStorage.setItem(KEY, SEMICOLON);
      else localStorage.removeItem(KEY);
    } catch {}
  };
  return [semicolon, change];
}

/** Checkbox of the separator, for Excel in Spanish. */
export default function SeparatorOption({ semicolon, onChange }) {
  return (
    <Checkbox checked={semicolon} onChange={(e) => onChange(e.target.checked)}>
      Para Excel en español (punto y coma)
    </Checkbox>
  );
}
