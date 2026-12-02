"use client";

/* Hooks */
import { useState } from "react";

/* Components */
import AxisCard, { shortName } from "./AxisCard";
import FilterHelp from "@/app/observatories/components/FilterHelp";
import { POPUP_Z_INDEX } from "@/app/observatories/components/PanelInfo";

/* lib */
import { TILE_COLORS } from "@/lib/observatories/palette";

/* Texts */
import {
  CAPPED_OUT, COLUMNS, PROVISIONAL, SHOW_ALL, SHOW_ALL_HELP, SHOW_ALL_HELP_LABEL, SHOW_TOP, TOP_COLUMN, documentName, fill,
} from "./agendaTexts";

/* UI Library Components */
import { Button, ConfigProvider, Popover, Table, Tooltip, Typography } from "antd";

/* Constants */
const FULL_LIST_HEIGHT = 520;
const EXPAND_WIDTH = 32;
const TOP_WIDTH = 40;
/* Fixed width of the box of subregions: the title breaks in the lines it needs and the table takes the whole width (F146e, D-332). */
const SUBREGION_WIDTH = 420;
/* Compact tables (F140): the width they free goes to the graph. */
const COMPACT_THEME = { components: { Table: { cellPaddingBlockSM: 5, cellPaddingInlineSM: 5, cellFontSizeSM: 13 } } };
const DASH = PROVISIONAL.noData;
const TWO_LINES = { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden", lineHeight: 1.35 };
const DOC_LINES = { ...TWO_LINES, fontSize: 10.5, lineHeight: 1.3 };
const PLAIN_BUTTON = { display: "block", width: "100%", border: 0, background: "transparent", padding: 0, font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer" };

export const fmt = (n) => (typeof n === "number" ? n.toLocaleString("es-CO") : DASH);
export const fmtDecimal = (n, digits = 2) =>
  typeof n === "number" ? n.toLocaleString("es-CO", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : DASH;

/**
 * Header of a column with its (?) button. The button goes inline, glued to the last word, so it stays on the line of the text and
 * aligned with it also when the header takes two lines (F145, D-328).
 */
function Header({ column, rules, label = column.label }) {
  const words = String(label).split(" ");
  const last = words.pop();
  return (
    <span style={{ fontSize: 12 }}>
      {words.length ? `${words.join(" ")} ` : null}
      <span style={{ whiteSpace: "nowrap" }}>
        {last}
        {column.help ? (
          <span style={{ display: "inline-block", marginInlineStart: 3, lineHeight: 1, verticalAlign: "-0.125em" }}>
            <FilterHelp label={label} ariaLabel={PROVISIONAL.columnHelp(label)}>{fill(column.help, { rules })}</FilterHelp>
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** A text in two lines at most; the whole text is in its tooltip. */
export function Clamp({ text, testId, style }) {
  return (
    <Tooltip title={text} mouseEnterDelay={0.4}>
      <span data-testid={testId} style={{ ...TWO_LINES, ...style }}>{text}</span>
    </Tooltip>
  );
}

/** Mentions by subregion: the figure opens the table of the nine subregions. */
function Mentions({ row }) {
  if (typeof row.mentions !== "number") return DASH;
  if (!row.subregions) return fmt(row.mentions);
  return (
    <Popover
      trigger="click"
      zIndex={POPUP_Z_INDEX}
      title={<div style={{ width: SUBREGION_WIDTH, whiteSpace: "normal", overflowWrap: "anywhere" }} data-testid="subregion-title">{`${PROVISIONAL.subregionsOf} «${row.name}»`}</div>}
      content={
        <div style={{ width: SUBREGION_WIDTH }} data-testid="subregion-table">
          <Table
            size="small"
            tableLayout="fixed"
            style={{ width: "100%" }}
            pagination={false}
            rowKey={(r) => r[0]}
            dataSource={[...row.subregions].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "es"))}
            summary={(rows) => (
              <Table.Summary.Row data-testid="subregion-total">
                <Table.Summary.Cell index={0}><strong>{PROVISIONAL.total}</strong></Table.Summary.Cell>
                <Table.Summary.Cell index={1} align="right"><strong>{fmt(rows.reduce((n, r) => n + r[1], 0))}</strong></Table.Summary.Cell>
              </Table.Summary.Row>
            )}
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

const number = (key, column, render, rules, width) => ({ key, title: <Header column={column} rules={rules} />, render, align: "right", width });

/**
 * Columns of the lists of axes, by name. The column with `isName` names the row (draw it through `nameColumn`): it selects the item in
 * the graph and, with `card`, opens the card of the axis.
 */
export function axisColumns(keys, rules) {
  const all = {
    rank: { key: "rank", title: "#", render: (r) => r.rank, width: 28, align: "right" },
    axis: {
      key: "axis", width: 164, isName: true, card: true, title: <Header column={COLUMNS.axis} rules={rules} />,
      render: (r) => <span data-testid="axis-name" data-axis={r.id} style={{ ...TWO_LINES, fontSize: 12.5 }}>{shortName(r)}</span>,
      below: (r) => <Typography.Text type="secondary" style={DOC_LINES}>{documentName(r.doc)} · {r.level}</Typography.Text>,
    },
    theme: { key: "theme", width: 90, title: <Header column={COLUMNS.theme} rules={rules} />, render: (r) => <Clamp text={r.themeName} style={{ fontSize: 12 }} /> },
    products: number("products", COLUMNS.products, (r) => fmt(r.products), rules, 68),
    fwci: number("fwci", COLUMNS.fwci, (r) => fmtDecimal(r.fwci), rules, 42),
    strong: number("strong", COLUMNS.strong, (r) => (typeof r.classified === "number" ? <span style={{ whiteSpace: "nowrap" }}>{PROVISIONAL.strongOf(r.strong, r.classified)}</span> : DASH), rules, 58),
    demand: number("demand", COLUMNS.demand, (r) => (typeof r.convDocs === "number" ? <span style={{ fontSize: 12 }}>{PROVISIONAL.documents(r.convDocs)}</span> : DASH), rules, 88),
    mentions: number("mentions", COLUMNS.mentions, (r) => <Mentions row={r} />, rules, 92),
    low: number("low", COLUMNS.low, (r) => fmt(r.low), rules, 76),
    withSector: { key: "withSector", title: PROVISIONAL.withSector, render: (r) => fmt(r.withSector), align: "right", width: 74 },
    withActors: { key: "withActors", title: PROVISIONAL.withActors, render: (r) => fmt(r.withActors), align: "right", width: 74 },
    specialization: number("specialization", COLUMNS.specialization, (r) => fmtDecimal(r.specialization), rules, 90),
  };
  return keys.map((k) => all[k]);
}

/**
 * The cell that names a row. When the item is in the graph it is a button, so the graph can be focused from the keyboard. The label of
 * an item left out of the top 10 by the cap of its theme goes under the name.
 */
export function nameColumn(column, focus, capText) {
  const { isName, card, below, render, ...rest } = column;
  return {
    ...rest,
    render: (r) => {
      const main = (
        <>
          {render(r)}
          {below?.(r)}
        </>
      );
      let named = main;
      if (focus?.ids.has(r.id)) {
        named = <button type="button" data-testid="focus-row" aria-pressed={focus.selected === r.id} style={PLAIN_BUTTON} onClick={() => focus.toggle(r.id)}>{main}</button>;
      } else if (card) {
        named = <span tabIndex={0} style={{ display: "block" }}>{main}</span>;
      }
      return (
        <>
          {card ? <AxisCard axis={r}>{named}</AxisCard> : named}
          {r.cappedOut && capText ? (
            <span data-testid="capped-out" style={{ display: "block", fontSize: 11, lineHeight: 1.3, fontStyle: "italic" }}>{capText}</span>
          ) : null}
        </>
      );
    },
  };
}

/* The column «Top 10» of the complete list takes its width from the column that names the row, so the list does not get wider. */
function withTopColumn(columns, top) {
  const numbers = new Map(top.map((r) => [r.key, r.rank]));
  const column = { key: "topRank", title: <span style={{ fontSize: 12 }}>{TOP_COLUMN}</span>, width: TOP_WIDTH, align: "right", render: (r) => numbers.get(r.key) ?? "" };
  const out = columns.map((c) => (c.isName ? { ...c, width: c.width - TOP_WIDTH } : c));
  out.splice(1, 0, column);
  return out;
}

/**
 * A ranking with the button of its complete list: the top 10 first and, on demand, every item that meets the criteria, ordered by the
 * same rules (D-315). The complete list adds the column «Top 10»: the number of the item in the top 10 and in the graph (D-318). A click
 * on a row of an item of the graph focuses the graph on it.
 *
 * @param {Object[]} top
 * @param {Object[]} [full] - Without it there is no button (tab 5: all the themes are in view).
 * @param {Object[]} columns
 * @param {{ selected: string|null, toggle: Function, ids: Set<string> }} [focus]
 * @param {number} [cap] - Cap of items per theme of the list.
 * @param {string} [buttonText] - Text of the button, with `{n_cumplen}` or `{n}`.
 * @param {string} [helpText] - Text of the (i) of the button.
 * @param {Object} [expandable] - Of the table of Ant Design.
 * @param {string} testId
 */
export default function RankingTable({ top, full, columns, focus, cap, buttonText = SHOW_ALL, helpText = SHOW_ALL_HELP, expandable, testId }) {
  const [showFull, setShowFull] = useState(false);
  const rows = showFull ? full : top;
  const capText = cap ? fill(CAPPED_OUT, { rules: { tope: cap } }) : "";
  const listed = showFull ? withTopColumn(columns, top) : columns;
  const shown = listed.map((c) => (c.isName ? nameColumn(c, focus, capText) : c));
  const width = shown.reduce((n, c) => n + (c.width || 120), expandable ? EXPAND_WIDTH : 0);

  /* The buttons of a cell (and the content of their popovers) keep their own click. */
  const onRow = (r) => {
    if (!focus?.ids.has(r.id)) return {};
    return {
      onClick: (event) => {
        if (!event.currentTarget.contains(event.target) || event.target.closest("button, a")) return;
        focus.toggle(r.id);
      },
      style: { cursor: "pointer", background: focus.selected === r.id ? TILE_COLORS.background : undefined },
    };
  };

  return (
    <div data-testid={testId}>
      {rows.length ? (
        <ConfigProvider theme={COMPACT_THEME}>
          <Table
            size="small"
            tableLayout="fixed"
            pagination={false}
            rowKey="key"
            columns={shown}
            dataSource={rows}
            onRow={onRow}
            expandable={expandable ? { columnWidth: EXPAND_WIDTH, ...expandable } : undefined}
            scroll={showFull ? { x: width, y: FULL_LIST_HEIGHT } : { x: width }}
            virtual={false}
          />
        </ConfigProvider>
      ) : (
        <Typography.Paragraph type="secondary">{PROVISIONAL.emptyList}</Typography.Paragraph>
      )}
      {full?.length ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 8 }}>
          <Button size="small" aria-expanded={showFull} onClick={() => setShowFull((s) => !s)} style={{ height: "auto", whiteSpace: "normal" }}>
            {showFull ? SHOW_TOP : fill(buttonText, { n_cumplen: full.length, n: full.length })}
          </Button>
          <FilterHelp label={SHOW_ALL_HELP_LABEL} ariaLabel={SHOW_ALL_HELP_LABEL}>{helpText}</FilterHelp>
        </span>
      ) : null}
    </div>
  );
}
