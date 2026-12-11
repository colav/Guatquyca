"use client";

/* Components */
import DetailDrawer from "./DetailDrawer";
import renderValue from "./renderValue";

/* Hooks */
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

/* lib */
import URLBuilder from "@/lib/utils/URLBuilder";

/* UI Library Components */
import { Button, Table } from "antd";

/* Styles */
import styles from "../styles.module.css";

const NUMERIC = ["entero", "decimal"];
const WIDE = ["source_name", "publisher_name", "book_title", "keywords", "data_sources", "abstract"];

/**
 * DataTable shows the page of a theme; the title is the main column and opens the detail.
 *
 * @param {string} theme - Id of the theme.
 * @param {string[]} themes - Ids of the published themes.
 * @param {Object[]} rows
 * @param {Object[]} columns - Columns of the catalog on screen.
 * @param {string} keyColumn - Column that identifies a row.
 * @param {string} titleLabel - Header of the title column.
 * @param {string} [titleColumn] - Column that the title shows, to order by it if the catalog allows.
 * @param {string} [sort] - Current order: `col` or `-col`.
 * @param {string[]} sortable - Columns that the catalog marks `ordenable` (D-059).
 * @param {Object} urlParams - Current parameters of the URL.
 * @returns {JSX.Element}
 */
export default function DataTable({ theme, themes, rows, columns, keyColumn, titleLabel, titleColumn, sort, sortable = [], urlParams = {} }) {
  const [selected, setSelected] = useState(null);
  const router = useRouter();
  const pathname = usePathname();

  // Order in the header: ascending, descending and, to remove it, the order of the theme. It goes in the URL,
  // goes back to the first page, and the filters, the pages and the CSV keep it.
  const sortCol = sort?.replace(/^-/, "");
  const sorting = (col) =>
    sortable.includes(col) ? { sorter: true, sortOrder: sortCol === col ? (sort.startsWith("-") ? "descend" : "ascend") : null } : {};
  const onChange = (_, __, sorter) => {
    const one = [].concat(sorter)[0];
    const col = one?.columnKey === "title" ? titleColumn : one?.columnKey;
    const next = col && one?.order ? `${one.order === "descend" ? "-" : ""}${col}` : undefined;
    const { sort: _old, ...rest } = urlParams;
    router.replace(URLBuilder(pathname, rest, { ...(next && { sort: next }), page: 1 }), { scroll: false });
  };

  const tableColumns = [
    {
      title: titleLabel,
      dataIndex: "title",
      key: "title",
      width: 320,
      ...(titleColumn ? sorting(titleColumn) : {}),
      render: (title, row) => (
        <Button
          type="link"
          className={styles.titleLink}
          onClick={() => setSelected({ theme, id: row[keyColumn], title })}
        >
          {title || "Sin título"}
        </Button>
      ),
    },
    ...columns.map((column) => ({
      title: column.etiqueta,
      dataIndex: column.col,
      key: column.col,
      width: WIDE.includes(column.col) ? 220 : 150,
      align: NUMERIC.includes(column.tipo) ? "right" : "left",
      ...sorting(column.col),
      render: (value) => renderValue(value, column),
    })),
  ];

  return (
    <>
      <Table
        size="small"
        bordered
        rowKey={keyColumn}
        columns={tableColumns}
        dataSource={rows}
        pagination={false}
        onChange={onChange}
        scroll={{ x: tableColumns.reduce((sum, c) => sum + c.width, 0) }}
      />
      <DetailDrawer target={selected} themes={themes} onClose={() => setSelected(null)} />
    </>
  );
}
