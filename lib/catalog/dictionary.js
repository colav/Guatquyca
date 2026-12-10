/**
 * Data dictionary of the downloads, built from the catalog: one row per column of each file, and where
 * it is related to another file. Pure functions; the rows are built on the server and the browser writes the file (dictionaryFile).
 *
 * @module lib/catalog/dictionary
 */

import { listColumns, titleLabel } from "./catalog";

/**
 * @param {Object[]} themes - Themes of the catalog.
 * @returns {string[][]} Rows without the header: file, column, label, type, description, relation.
 */
export function dictionaryRows(themes) {
  const keyOwner = new Map(themes.map((t) => [t.clave, `${t.id}.${t.clave}`]));
  const tableOwner = new Map(themes.map((t) => [t.tabla, t]));
  // `primary_topic_id` is related to `topic_id`: the name ends with the key.
  const relation = (col, tipo) => {
    if (keyOwner.has(col)) return keyOwner.get(col);
    if (tipo !== "id") return "";
    const key = [...keyOwner.keys()].find((k) => col.endsWith(`_${k}`) || col.endsWith(k));
    return key ? keyOwner.get(key) : "";
  };
  // D-057: a column with `valores` says which code each label stands for; the CSV brings the label.
  const describe = (c) => {
    const text = c.descripcion ?? c.nota ?? "";
    if (!c.valores) return text;
    const pairs = Object.entries(c.valores).map(([code, label]) => (code === "__null__" ? `vacío = ${label}` : `${code} = ${label}`));
    return [text, `Valores: ${pairs.join("; ")}.`].filter(Boolean).join(" ");
  };
  const row = (file, c, extra = "") => [
    file,
    c.col,
    c.etiqueta,
    c.tipo,
    describe(c),
    extra || relation(c.col, c.tipo),
  ];

  return themes.flatMap((theme) => {
    const main = [
      row(theme.id, { col: theme.clave, etiqueta: theme.columnas.find((c) => c.col === theme.clave)?.etiqueta ?? "ID", tipo: "id" }),
      row(theme.id, { col: "title", etiqueta: titleLabel(theme), tipo: "texto" }),
      ...listColumns(theme).filter((c) => c.col !== theme.clave).map((c) => row(theme.id, c)),
    ];
    const related = theme.detalle
      .filter((section) => section.descargable)
      .flatMap((section) => {
        const parent = row(section.tabla, { col: section.por, etiqueta: `ID del registro de ${theme.etiqueta}`, tipo: "id" }, `${theme.id}.${theme.clave}`);
        const own = section.columnas.filter((c) => c.col !== section.por).map((c) => row(section.tabla, c));
        const linked = section.enlazar;
        const target = linked && tableOwner.get(linked.tabla);
        const links = (linked?.columnas ?? []).map((c) => row(section.tabla, c));
        // The key that brings the linked columns is related to the key of that table.
        if (linked && target) {
          const at = own.findIndex((r) => r[1] === linked.por);
          if (at >= 0) own[at][5] = `${target.id}.${linked.por_destino ?? linked.por}`;
        }
        return [parent, ...own, ...links];
      });
    return [...main, ...related];
  });
}
