"use client";

/* Hooks */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Checkbox, Space } from "antd";

const WAIT_MS = 600; // several boxes in a row ask the page once

/**
 * FileChoice has one box per file of the view, all ticked at the start (F30). Unticking one asks the page again with
 * `tablas=<the ticked ones>`; with all ticked the parameter goes away. The address has the choice, as the API does (D-068).
 * At least one stays ticked.
 *
 * @param {{ tabla: string, etiqueta: string }[]} files - Every file of the theme.
 * @param {string[]} selected - Tables ticked now.
 * @returns {JSX.Element}
 */
export default function FileChoice({ files, selected }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const [value, setValue] = useState(selected);
  const timer = useRef(null);
  // What was asked last: an older answer must not undo a box that was ticked after it was asked.
  const asked = useRef(null);
  const key = selected.join(",");

  // The address is the truth: when the page answers what was asked last, the boxes follow it.
  useEffect(() => {
    if (asked.current === null || asked.current === key) {
      asked.current = null;
      setValue(selected);
    }
  }, [key]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (tables) => {
    if (!tables.length) return;
    setValue(tables);
    asked.current = "changing";
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // Keep the order of the theme, not the order of the clicks.
      const ordered = files.map((f) => f.tabla).filter((tabla) => tables.includes(tabla));
      asked.current = ordered.join(",") === key ? null : ordered.join(",");
      const next = new URLSearchParams(searchParams.toString());
      if (ordered.length === files.length) next.delete("tablas");
      else next.set("tablas", ordered.join(","));
      startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
    }, WAIT_MS);
  };

  return (
    <div className={styles.notice} data-testid="file-choice">
      <b>Archivos que quieres incluir</b>
      <div>
        <Space wrap>
          <Checkbox.Group
            value={value}
            onChange={change}
            options={files.map((f) => ({
              value: f.tabla,
              label: f.etiqueta,
              disabled: value.length === 1 && value[0] === f.tabla,
            }))}
          />
        </Space>
      </div>
    </div>
  );
}
