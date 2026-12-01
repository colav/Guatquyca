"use client";

/* Hooks */
import { useState } from "react";

/* Components */
import FilterHelp from "@/app/observatories/components/FilterHelp";

/* Texts */
import { COLUMNS, PROVISIONAL, fill } from "./agendaTexts";

/* UI Library Components */
import { Button, Popover, Table, Typography } from "antd";

/* Constants */
const FULL_LIST_HEIGHT = 520;
const DASH = PROVISIONAL.noData;

export const fmt = (n) => (typeof n === "number" ? n.toLocaleString("es-CO") : DASH);
export const fmtDecimal = (n, digits = 2) =>
  typeof n === "number" ? n.toLocaleString("es-CO", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : DASH;
/* [mock] The reasons come as written by B187, with the decimal point and «>=». */
const reasonText = (reason) => reason.replace(/(\d)\.(\d)/g, "$1,$2").replace(/>=/g, "≥").replace(/^./, (c) => c.toUpperCase());

/** Header of a column with its (i) button. */
function Header({ column, rules, label = column.label }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
      {label}
      {column.help ? <FilterHelp label={label} ariaLabel={PROVISIONAL.columnHelp(label)}>{fill(column.help, { rules })}</FilterHelp> : null}
    </span>
  );
}

const SUB = { display: "block", fontSize: 11, lineHeight: 1.3 };

/** Mentions by subregion: the figure opens the table of the nine subregions. */
function Mentions({ row }) {
  if (typeof row.mentions !== "number") return DASH;
  if (!row.subregions) return fmt(row.mentions);
  return (
    <Popover
      trigger="click"
      title={`${PROVISIONAL.subregionsOf} «${row.name}»`}
      content={
        <div style={{ width: 300 }} data-testid="subregion-table">
          <Table
            size="small"
            pagination={false}
            rowKey={(r) => r[0]}
            dataSource={row.subregions}
            columns={[
              { title: PROVISIONAL.subregion, render: (r) => r[0] },
              { title: COLUMNS.products.label, render: (r) => fmt(r[1]), align: "right", width: 90 },
            ]}
          />
        </div>
      }
    >
      <Button type="link" size="small" style={{ padding: 0, height: "auto" }} aria-label={`${COLUMNS.mentions.label}: ${row.mentions}`}>{fmt(row.mentions)}</Button>
    </Popover>
  );
}

const number = (key, column, render, rules, width = 86) => ({ key, title: <Header column={column} rules={rules} />, render, align: "right", width });

/** Columns of the lists of axes, by name. */
export function axisColumns(keys, rules) {
  const all = {
    rank: { key: "rank", title: "#", render: (r) => r.rank, width: 36, align: "right" },
    axis: {
      key: "axis", width: 158, title: <Header column={COLUMNS.axis} rules={rules} />,
      render: (r) => (
        <span data-testid="axis-name" data-axis={r.id}>
          {r.name}
          <Typography.Text type="secondary" style={SUB}>{r.doc} · {r.level}</Typography.Text>
        </span>
      ),
    },
    theme: { key: "theme", width: 92, title: <Header column={COLUMNS.theme} rules={rules} />, render: (r) => <span style={{ fontSize: 12 }}>{r.themeName}</span> },
    products: number("products", COLUMNS.products, (r) => fmt(r.products), rules, 76),
    fwci: number("fwci", COLUMNS.fwci, (r) => fmtDecimal(r.fwci), rules, 56),
    strong: number("strong", COLUMNS.strong, (r) => (typeof r.classified === "number" ? PROVISIONAL.strongOf(r.strong, r.classified) : DASH), rules, 68),
    demand: number("demand", COLUMNS.demand, (r) => (typeof r.convDocs === "number" ? PROVISIONAL.documents(r.convDocs) : DASH), rules, 90),
    mentions: number("mentions", COLUMNS.mentions, (r) => <Mentions row={r} />, rules, 90),
    low: number("low", COLUMNS.low, (r) => fmt(r.low), rules, 90),
    withSector: { key: "withSector", title: PROVISIONAL.withSector, render: (r) => fmt(r.withSector), align: "right", width: 90 },
    withActors: { key: "withActors", title: PROVISIONAL.withActors, render: (r) => fmt(r.withActors), align: "right", width: 90 },
    specialization: number("specialization", COLUMNS.specialization, (r) => fmtDecimal(r.specialization), rules, 106),
  };
  return keys.map((k) => all[k]);
}

/** Column «Estado en la regla» of the complete lists: why an item is not in the top 10. */
export function statusColumn(belowReason = "") {
  return {
    key: "status", title: PROVISIONAL.status, width: 170,
    render: (r) => (
      <span style={{ fontSize: 12 }}>
        {r.cappedOut ? PROVISIONAL.cappedOut : r.passes ? PROVISIONAL.passes : r.reason ? reasonText(r.reason) : belowReason}
      </span>
    ),
  };
}

/**
 * A ranking with its button «Ver lista completa»: the top 10 first and, on demand, every item ordered by the same rules.
 *
 * @param {Object[]} top
 * @param {Object[]} full
 * @param {Object[]} columns
 * @param {Object} [status] - Extra column of the complete list.
 * @param {Object[]} [fullColumns] - More columns of the complete list.
 * @param {string} testId
 */
export default function RankingTable({ top, full, columns, status, fullColumns = [], testId }) {
  const [showFull, setShowFull] = useState(false);
  const rows = showFull ? full : top;
  const shown = showFull ? [...columns, ...fullColumns, ...(status ? [status] : [])] : columns;
  const width = shown.reduce((n, c) => n + (c.width || 120), 0);
  return (
    <div data-testid={testId}>
      {rows.length ? (
        <Table
          size="small"
          tableLayout="fixed"
          pagination={false}
          rowKey="key"
          columns={shown}
          dataSource={rows}
          scroll={showFull ? { x: width, y: FULL_LIST_HEIGHT } : { x: width }}
          virtual={false}
        />
      ) : (
        <Typography.Paragraph type="secondary">{PROVISIONAL.emptyList}</Typography.Paragraph>
      )}
      {full.length ? (
        <Button size="small" style={{ marginTop: 8 }} aria-expanded={showFull} onClick={() => setShowFull((s) => !s)}>
          {showFull ? PROVISIONAL.showTop : `${PROVISIONAL.showFull} (${fmt(full.length)})`}
        </Button>
      ) : null}
    </div>
  );
}
