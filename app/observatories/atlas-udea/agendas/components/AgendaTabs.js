"use client";

/* Hooks */
import { useCallback, useState } from "react";

/* Components */
import ChartCard from "@/app/observatories/components/ChartCard";
import { shortName } from "./AxisCard";
import GroupGraph from "./GroupGraph";
import RankingTable, { Clamp, axisColumns, fmt, fmtDecimal, nameColumn } from "./RankingTable";
import CategoryMark from "@/app/observatories/components/CategoryMark";
import FilterHelp from "@/app/observatories/components/FilterHelp";

/* lib */
import { CATEGORY_LABELS } from "@/lib/observatories/capacity/constants";

/* Texts */
import {
  AREAS, AREA_PRODUCTS, COLUMNS, DEMANDS_FILTER_NOTE, DEMANDS_LOW_NOTE, DEMANDS_LOW_TITLE, DEMANDS_MID_RULE, DEMANDS_MID_TITLE, DEMANDS_NOTE, DEMANDS_TITLE, GAPS_DESCRIPTION,
  GAPS_TITLE, GRAPH_HELP, GRAPH_TITLE, NOTICES, PROVISIONAL, SECTOR_TABS, SHOW_ALL_SUBFIELDS, SHOW_ALL_SUBFIELDS_HELP, SINGLE_THEME_ROW, TABS, fill,
} from "./agendaTexts";

/* UI Library Components */
import { Alert, Col, Row, Table, Tabs, Typography } from "antd";

const tabText = (key) => TABS.find((t) => t.key === key);

function Notice({ text, testId = "agendas-notice" }) {
  return <Alert type="info" showIcon message={text} data-testid={testId} style={{ marginBottom: 8 }} />;
}

/**
 * Ranking at the left and graph of its groups at the right (one below the other under 1.200 px). It keeps the item the graph is focused
 * on (F140): `children` receives what the table needs to select it, nothing when there is no graph.
 */
function WithGraph({ graph, names, cards, view, rules, title, children }) {
  const [picked, setPicked] = useState(null);
  const toggle = useCallback((id) => setPicked((p) => (id === null || p === id ? null : id)), []);
  const ids = new Set(graph?.items.map((it) => it.id));
  const selected = ids.has(picked) ? picked : null;
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} xl={13} style={{ minWidth: 0 }}>{children(ids.size ? { selected, toggle, ids } : undefined)}</Col>
      <Col xs={24} xl={11} style={{ minWidth: 0 }}>
        <ChartCard title={GRAPH_TITLE} info={{ what: fill(GRAPH_HELP, { rules }) }}>
          {graph && graph.items.length ? (
            <GroupGraph graph={graph} groups={view.groups} names={names} cards={cards} rules={rules} title={title} selected={selected} onSelect={toggle} />
          ) : (
            <Typography.Paragraph type="secondary" data-testid="no-graph">{view.mock && view.filtered ? PROVISIONAL.mockNoGraph : PROVISIONAL.emptyList}</Typography.Paragraph>
          )}
        </ChartCard>
      </Col>
    </Row>
  );
}

/* Names and cards of the items of a graph of axes. */
const namesOf = (rows) => Object.fromEntries(rows.map((r) => [r.id, r.name ? shortName(r) : r.id]));
const cardsOf = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));

/** Tabs 1 and 2: one ranking of axes. */
function AxisRanking({ tab, block, columns, view, rules, graph, cap }) {
  const { title, description } = tabText(tab);
  return (
    <WithGraph graph={graph} names={namesOf(block.top)} cards={cardsOf(block.top)} view={view} rules={rules} title={title}>
      {(focus) => (
        <ChartCard title={title}>
          <Typography.Paragraph style={{ fontSize: 13 }}>{fill(description, { rules })}</Typography.Paragraph>
          {view.filtered && !block.full.length ? <Notice text={fill(NOTICES.empty, { rules })} /> : null}
          <RankingTable testId={`ranking-${tab}`} top={block.top} full={block.full} columns={axisColumns(columns, rules)} focus={focus} cap={cap} />
        </ChartCard>
      )}
    </WithGraph>
  );
}

function Gaps({ view, rules, graph }) {
  const { title } = tabText("p3");
  const { gaps, gapNotice, demandsMid, demandsLow } = view.p3;
  const columns = axisColumns(["rank", "axis", "theme", "products", "fwci", "strong", "demand", "low"], rules);
  const midColumns = axisColumns(["rank", "axis", "theme", "products", "demand", "low"], rules);
  const lowColumns = axisColumns(["axis", "products", "low"], rules).map((c) => (c.isName ? nameColumn(c) : c));
  return (
    <>
      <Typography.Title level={4} style={{ marginTop: 0 }}>{title}</Typography.Title>
      <WithGraph graph={graph} names={namesOf(gaps.top)} cards={cardsOf(gaps.top)} view={view} rules={rules} title={GAPS_TITLE}>
        {(focus) => (
          <ChartCard title={GAPS_TITLE}>
            <Typography.Paragraph style={{ fontSize: 13 }}>{fill(GAPS_DESCRIPTION, { rules })}</Typography.Paragraph>
            {gapNotice ? <Notice text={fill(NOTICES[gapNotice], { rules })} testId={`notice-${gapNotice}`} /> : null}
            <RankingTable testId="ranking-gaps" top={gaps.top} full={gaps.full} columns={columns} focus={focus} cap={rules.tope_p3} />
          </ChartCard>
        )}
      </WithGraph>
      {/* No graph in this block (D-311 e). */}
      <ChartCard title={DEMANDS_TITLE} style={{ marginTop: 12, height: "auto" }}>
        {view.filtered && demandsMid ? <Typography.Paragraph type="secondary" data-testid="demands-filter-note" style={{ fontSize: 13 }}>{DEMANDS_FILTER_NOTE}</Typography.Paragraph> : null}
        <Alert type="warning" showIcon message={DEMANDS_NOTE} data-testid="demands-note" style={{ marginBottom: 12 }} />
        {demandsMid ? (
          <>
            {/* The upper limit shown is the last whole number of the section: `demanda_max` is exclusive. */}
            <Typography.Title level={5}>{fill(DEMANDS_MID_TITLE, { rules: { ...rules, demanda_max: rules.demanda_max - 1 } })}</Typography.Title>
            <Typography.Paragraph style={{ fontSize: 13 }}>{fill(DEMANDS_MID_RULE, { rules })}</Typography.Paragraph>
            <RankingTable testId="ranking-demands-mid" top={demandsMid.top} full={demandsMid.full} columns={midColumns} cap={rules.tope_p3} />
            <Typography.Title level={5} style={{ marginTop: 16 }}>{fill(DEMANDS_LOW_TITLE, { rules })}</Typography.Title>
            <Typography.Paragraph style={{ fontSize: 13 }}>{DEMANDS_LOW_NOTE}</Typography.Paragraph>
            <div data-testid="demands-low">
              {demandsLow.map((g) => (
                <div key={g.theme || "none"} data-testid="demands-low-group" style={{ marginBottom: 12 }}>
                  <Typography.Text strong>{g.name} ({g.rows.length})</Typography.Text>
                  <Table size="small" tableLayout="fixed" pagination={false} rowKey="key" columns={lowColumns} dataSource={g.rows} scroll={{ x: 300 }} />
                </div>
              ))}
            </div>
          </>
        ) : (
          <Typography.Paragraph type="secondary">{PROVISIONAL.mockNoBlock}</Typography.Paragraph>
        )}
      </ChartCard>
    </>
  );
}

/** Category of capacity with the Spanish label and the mark of the board 1 (F146c): the internal value is never shown. */
function CategoryCell({ category }) {
  /* The test data (?source=mock) already has its category in Spanish; the real data has the internal value of the board 1. */
  const label = CATEGORY_LABELS[category] ?? category;
  if (!label) return PROVISIONAL.noData;
  return (
    <span data-testid="category-cell" style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      <CategoryMark category={category} size={12} />
      {label.charAt(0).toUpperCase() + label.slice(1)}
    </span>
  );
}

function Subfields({ view, rules, graph }) {
  const { title, description } = tabText("p4");
  const columns = [
    { key: "rank", title: "#", render: (r) => r.rank, width: 30, align: "right" },
    { key: "subfield", title: PROVISIONAL.subfield, width: 150, isName: true, render: (r) => <Clamp text={r.id} testId="subfield-name" /> },
    { key: "field", title: PROVISIONAL.field, width: 115, render: (r) => <Clamp text={r.field} style={{ fontSize: 12 }} /> },
    {
      key: "category", width: 104,
      title: <span>{COLUMNS.category.label} <FilterHelp label={COLUMNS.category.label} ariaLabel={PROVISIONAL.columnHelp(COLUMNS.category.label)}>{COLUMNS.category.help}</FilterHelp></span>,
      render: (r) => <CategoryCell category={r.category} />,
    },
    { key: "products", title: COLUMNS.products.label, width: 72, align: "right", render: (r) => fmt(r.products) },
    { key: "fwci", title: COLUMNS.fwci.label, width: 48, align: "right", render: (r) => fmtDecimal(r.fwci) },
  ];
  return (
    <WithGraph graph={graph} names={namesOf(view.p4.top)} view={view} rules={rules} title={title}>
      {(focus) => (
        <ChartCard title={title}>
          <Typography.Paragraph style={{ fontSize: 13 }}>{fill(description, { rules })}</Typography.Paragraph>
          {view.filtered && !view.p4.full.length ? <Notice text={fill(NOTICES.empty, { rules })} /> : null}
          <RankingTable testId="ranking-p4" top={view.p4.top} full={view.p4.full} columns={columns} focus={focus} buttonText={SHOW_ALL_SUBFIELDS} helpText={SHOW_ALL_SUBFIELDS_HELP} />
        </ChartCard>
      )}
    </WithGraph>
  );
}

const percent = (v) => (typeof v === "number" ? `${Math.round(100 * v)} %` : PROVISIONAL.noData);

/** Tab 5: the themes, all of them. The theme of one axis has no articulation figures. */
function Articulation({ view, rules, graph, nThemes }) {
  const { title, description } = tabText("p5");
  const rows = view.p5;
  const help = (column) => (
    <span>{column.label} <FilterHelp label={column.label} ariaLabel={PROVISIONAL.columnHelp(column.label)}>{column.help}</FilterHelp></span>
  );
  const columns = [
    { key: "rank", title: "#", width: 30, align: "right", render: (r) => r.rank },
    { key: "theme", title: PROVISIONAL.themeColumn, width: 170, isName: true, render: (r) => <Clamp text={r.name} testId="theme-name" /> },
    { key: "axes", title: PROVISIONAL.axesColumn, width: 46, align: "right", render: (r) => r.axes },
    { key: "products", title: COLUMNS.products.label, width: 72, align: "right", render: (r) => fmt(r.products) },
    {
      key: "diversity", title: help(COLUMNS.diversity), width: 90, align: "right",
      onCell: (r) => (r.single ? { colSpan: 2 } : {}),
      render: (r) => (r.single ? <span style={{ fontSize: 12, display: "block", textAlign: "left" }}>{SINGLE_THEME_ROW}</span> : fmtDecimal(r.shannon)),
    },
    { key: "topShare", title: help(COLUMNS.topShare), width: 86, align: "right", onCell: (r) => (r.single ? { colSpan: 0 } : {}), render: (r) => percent(r.topShare) },
  ];
  /* The themes are always in view (no button, 23 §2 bis); each row opens its production by area. */
  const expandable = { expandedRowRender: (r) => <ThemeAreas row={r} /> };
  return (
    <WithGraph graph={graph} names={rows ? Object.fromEntries(rows.map((r) => [r.id, r.name])) : {}} view={view} rules={rules} title={title}>
      {(focus) => (
        <ChartCard title={title}>
          <Typography.Paragraph style={{ fontSize: 13 }}>{fill(description, { rules, n_temas: nThemes })}</Typography.Paragraph>
          {rows ? (
            <>
              {view.mock ? <Notice text={PROVISIONAL.mockTab5} testId="mock-tab5" /> : null}
              <RankingTable testId="ranking-p5" top={rows} columns={columns} focus={focus} expandable={expandable} />
            </>
          ) : (
            <Typography.Paragraph type="secondary">{PROVISIONAL.mockNoBlock}</Typography.Paragraph>
          )}
        </ChartCard>
      )}
    </WithGraph>
  );
}

/** Production of a theme by the broad OECD area of its groups. */
function ThemeAreas({ row }) {
  const products = Object.fromEntries(row.areas);
  return (
    <div data-testid="theme-areas" style={{ fontSize: 12 }}>
      <Typography.Text strong style={{ fontSize: 12 }}>{AREA_PRODUCTS}</Typography.Text>
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        {AREAS.map(([area, label]) => <li key={area}>{label}: {fmt(products[area])}</li>)}
      </ul>
    </div>
  );
}

function Sectors({ view, rules, sector, onSector }) {
  const { title, description } = tabText("p6");
  const columns = ["rank", "axis", "theme", "withSector", "withActors", "specialization", "products"];
  const block = view.p6?.[sector];
  const label = SECTOR_TABS.find((s) => s.key === sector).label;
  return (
    <>
      <Tabs size="small" activeKey={sector} onChange={onSector} items={SECTOR_TABS.map((s) => ({ key: s.key, label: s.label }))} data-testid="sector-tabs" />
      {/* Another sector starts with its complete graph. */}
      <WithGraph key={sector} graph={view.graphs?.[`p6_${sector}`]} names={block ? namesOf(block.top) : {}} cards={block ? cardsOf(block.top) : undefined} view={view} rules={rules} title={`${title} · ${label}`}>
        {(focus) => (
          <ChartCard title={title}>
            <Typography.Paragraph style={{ fontSize: 13 }}>{fill(description, { rules })}</Typography.Paragraph>
            {block ? (
              <RankingTable key={sector} testId="ranking-p6" top={block.top} full={block.full} columns={axisColumns(columns, rules)} focus={focus} />
            ) : (
              <Typography.Paragraph type="secondary">{PROVISIONAL.mockNoBlock}</Typography.Paragraph>
            )}
          </ChartCard>
        )}
      </WithGraph>
    </>
  );
}

/**
 * Content of one of the six inner tabs.
 *
 * @param {string} tab - "p1" to "p6".
 * @param {Object} view - View of `lib/observatories/agendas` with `groups` added.
 */
export default function AgendaTab({ tab, view, rules, nThemes, sector, onSector }) {
  const graph = view.graphs?.[tab];
  if (tab === "p1") {
    return <AxisRanking tab="p1" block={view.p1} columns={["rank", "axis", "theme", "products", "fwci", "strong", "demand"]} view={view} rules={rules} graph={graph} cap={rules.tope_p1} />;
  }
  if (tab === "p2") {
    return <AxisRanking tab="p2" block={view.p2} columns={["rank", "axis", "theme", "products", "fwci", "strong", "demand", "mentions"]} view={view} rules={rules} graph={graph} />;
  }
  if (tab === "p3") return <Gaps view={view} rules={rules} graph={view.graphs?.p3} />;
  if (tab === "p4") return <Subfields view={view} rules={rules} graph={graph} />;
  if (tab === "p5") return <Articulation view={view} rules={rules} graph={graph} nThemes={nThemes} />;
  return <Sectors view={view} rules={rules} sector={sector} onSector={onSector} />;
}
