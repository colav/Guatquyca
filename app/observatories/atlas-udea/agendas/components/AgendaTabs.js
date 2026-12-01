"use client";

/* Components */
import ChartCard from "@/app/observatories/components/ChartCard";
import GroupGraph from "./GroupGraph";
import RankingTable, { axisColumns, fmt, fmtDecimal, statusColumn } from "./RankingTable";
import FilterHelp from "@/app/observatories/components/FilterHelp";

/* Texts */
import {
  COLUMNS, DEMANDS_LOW_NOTE, DEMANDS_LOW_TITLE, DEMANDS_MID_RULE, DEMANDS_MID_TITLE, DEMANDS_NOTE, DEMANDS_TITLE, GAPS_DESCRIPTION,
  GAPS_TITLE, GRAPH_HELP, GRAPH_TITLE, NOTICES, PROVISIONAL, SECTOR_TABS, SINGLE_THEME_ROW, TABS, fill,
} from "./agendaTexts";

/* UI Library Components */
import { Alert, Col, Row, Table, Tabs, Typography } from "antd";

const tabText = (key) => TABS.find((t) => t.key === key);

function Notice({ text, testId = "agendas-notice" }) {
  return <Alert type="info" showIcon message={text} data-testid={testId} style={{ marginBottom: 8 }} />;
}

/** Ranking at the left and graph of its groups at the right (one below the other under 1.200 px). */
function WithGraph({ graph, names, view, rules, title, children }) {
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} xl={14} style={{ minWidth: 0 }}>{children}</Col>
      <Col xs={24} xl={10} style={{ minWidth: 0 }}>
        <ChartCard title={GRAPH_TITLE} info={{ what: fill(GRAPH_HELP, { rules }) }}>
          {graph && graph.items.length ? (
            <GroupGraph graph={graph} groups={view.groups} names={names} rules={rules} title={title} />
          ) : (
            <Typography.Paragraph type="secondary" data-testid="no-graph">{view.filtered ? PROVISIONAL.mockNoGraph : PROVISIONAL.emptyList}</Typography.Paragraph>
          )}
        </ChartCard>
      </Col>
    </Row>
  );
}

const namesOf = (rows) => Object.fromEntries(rows.map((r) => [r.id, r.name ?? r.id]));

/** Tabs 1 and 2: one ranking of axes. */
function AxisRanking({ tab, block, columns, view, rules, graph, belowReason }) {
  const { title, description } = tabText(tab);
  return (
    <WithGraph graph={graph} names={namesOf(block.top)} view={view} rules={rules} title={title}>
      <ChartCard title={title}>
        <Typography.Paragraph style={{ fontSize: 13 }}>{fill(description, { rules })}</Typography.Paragraph>
        {view.filtered && !block.full.length ? <Notice text={fill(NOTICES.empty, { rules })} /> : null}
        <RankingTable testId={`ranking-${tab}`} top={block.top} full={block.full} columns={axisColumns(columns, rules)} status={statusColumn(belowReason)} />
      </ChartCard>
    </WithGraph>
  );
}

function Gaps({ view, rules, graph }) {
  const { title } = tabText("p3");
  const { gaps, gapNotice, demandsMid, demandsLow } = view.p3;
  const columns = axisColumns(["rank", "axis", "theme", "products", "fwci", "strong", "demand", "low"], rules);
  const midColumns = axisColumns(["rank", "axis", "theme", "products", "demand", "low"], rules);
  const lowColumns = axisColumns(["axis", "products", "low"], rules);
  return (
    <>
      <Typography.Title level={4} style={{ marginTop: 0 }}>{title}</Typography.Title>
      <WithGraph graph={graph} names={namesOf(gaps.top)} view={view} rules={rules} title={GAPS_TITLE}>
        <ChartCard title={GAPS_TITLE}>
          <Typography.Paragraph style={{ fontSize: 13 }}>{fill(GAPS_DESCRIPTION, { rules })}</Typography.Paragraph>
          {gapNotice ? <Notice text={fill(NOTICES[gapNotice], { rules })} testId={`notice-${gapNotice}`} /> : null}
          <RankingTable testId="ranking-gaps" top={gaps.top} full={gaps.full} columns={columns} status={statusColumn()} />
        </ChartCard>
      </WithGraph>
      {/* No graph in this block (D-311 e). */}
      <ChartCard title={DEMANDS_TITLE} style={{ marginTop: 12, height: "auto" }}>
        <Alert type="warning" showIcon message={DEMANDS_NOTE} data-testid="demands-note" style={{ marginBottom: 12 }} />
        {demandsMid ? (
          <>
            {/* The upper limit shown is the last whole number of the section: `demanda_max` is exclusive. */}
            <Typography.Title level={5}>{fill(DEMANDS_MID_TITLE, { rules: { ...rules, demanda_max: rules.demanda_max - 1 } })}</Typography.Title>
            <Typography.Paragraph style={{ fontSize: 13 }}>{fill(DEMANDS_MID_RULE, { rules })}</Typography.Paragraph>
            <RankingTable testId="ranking-demands-mid" top={demandsMid.top} full={demandsMid.full} columns={midColumns} status={statusColumn()} />
            <Typography.Title level={5} style={{ marginTop: 16 }}>{fill(DEMANDS_LOW_TITLE, { rules })}</Typography.Title>
            <Typography.Paragraph style={{ fontSize: 13 }}>{DEMANDS_LOW_NOTE}</Typography.Paragraph>
            <div data-testid="demands-low">
              {demandsLow.map((g) => (
                <div key={g.theme || "none"} data-testid="demands-low-group" style={{ marginBottom: 12 }}>
                  <Typography.Text strong>{g.name} ({g.rows.length})</Typography.Text>
                  <Table size="small" tableLayout="fixed" pagination={false} rowKey="key" columns={lowColumns} dataSource={g.rows} scroll={{ x: 410 }} />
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

function Subfields({ view, rules, graph }) {
  const { title, description } = tabText("p4");
  const columns = [
    { key: "rank", title: "#", render: (r) => r.rank, width: 48, align: "right" },
    { key: "subfield", title: PROVISIONAL.subfield, width: 190, render: (r) => <span data-testid="subfield-name">{r.id}</span> },
    { key: "field", title: PROVISIONAL.field, width: 140, render: (r) => r.field },
    {
      key: "category", width: 112,
      title: <span>{COLUMNS.category.label} <FilterHelp label={COLUMNS.category.label} ariaLabel={PROVISIONAL.columnHelp(COLUMNS.category.label)}>{COLUMNS.category.help}</FilterHelp></span>,
      render: (r) => (r.category ? r.category.charAt(0).toUpperCase() + r.category.slice(1) : PROVISIONAL.noData),
    },
    { key: "products", title: COLUMNS.products.label, width: 90, align: "right", render: (r) => fmt(r.products) },
    { key: "fwci", title: COLUMNS.fwci.label, width: 60, align: "right", render: (r) => fmtDecimal(r.fwci) },
  ];
  const status = { key: "status", title: PROVISIONAL.status, width: 160, render: (r) => (r.passes ? PROVISIONAL.passes : PROVISIONAL.notRecognised) };
  return (
    <WithGraph graph={graph} names={namesOf(view.p4.top)} view={view} rules={rules} title={title}>
      <ChartCard title={title}>
        <Typography.Paragraph style={{ fontSize: 13 }}>{fill(description, { rules })}</Typography.Paragraph>
        {view.filtered && !view.p4.full.length ? <Notice text={fill(NOTICES.empty, { rules })} /> : null}
        <RankingTable testId="ranking-p4" top={view.p4.top} full={view.p4.full} columns={columns} status={status} />
      </ChartCard>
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
  const base = [
    { key: "rank", title: "#", width: 42, align: "right", render: (r) => r.rank },
    { key: "theme", title: PROVISIONAL.themeColumn, width: 230, render: (r) => <span data-testid="theme-name">{r.name}</span> },
    { key: "axes", title: PROVISIONAL.axesColumn, width: 56, align: "right", render: (r) => r.axes },
    { key: "products", title: COLUMNS.products.label, width: 98, align: "right", render: (r) => fmt(r.products) },
    {
      key: "diversity", title: help(COLUMNS.diversity), width: 110, align: "right",
      onCell: (r) => (r.single ? { colSpan: 2 } : {}),
      render: (r) => (r.single ? <span style={{ fontSize: 12, display: "block", textAlign: "left" }}>{SINGLE_THEME_ROW}</span> : fmtDecimal(r.shannon)),
    },
    { key: "topShare", title: help(COLUMNS.topShare), width: 110, align: "right", onCell: (r) => (r.single ? { colSpan: 0 } : {}), render: (r) => percent(r.topShare) },
  ];
  const areas = (rows?.[0]?.areas ?? []).map(([area], i) => ({ key: area, title: area, width: 110, align: "right", render: (r) => fmt(r.areas[i][1]) }));
  return (
    <WithGraph graph={graph} names={rows ? Object.fromEntries(rows.map((r) => [r.id, r.name])) : {}} view={view} rules={rules} title={title}>
      <ChartCard title={title}>
        <Typography.Paragraph style={{ fontSize: 13 }}>{fill(description, { rules, n_temas: nThemes })}</Typography.Paragraph>
        {rows ? (
          <>
            <Notice text={PROVISIONAL.mockTab5} testId="mock-tab5" />
            <ThemeList rows={rows} base={base} areas={areas} />
          </>
        ) : (
          <Typography.Paragraph type="secondary">{PROVISIONAL.mockNoBlock}</Typography.Paragraph>
        )}
      </ChartCard>
    </WithGraph>
  );
}

/* The 14 themes are always in view; the complete list adds the production by area. */
function ThemeList({ rows, base, areas }) {
  return <RankingTable testId="ranking-p5" top={rows} full={rows} columns={base} fullColumns={areas} />;
}

function Sectors({ view, rules, sector, onSector }) {
  const { title, description } = tabText("p6");
  const columns = ["rank", "axis", "theme", "withSector", "withActors", "specialization", "products"];
  const block = view.p6?.[sector];
  const label = SECTOR_TABS.find((s) => s.key === sector).label;
  return (
    <>
      <Tabs size="small" activeKey={sector} onChange={onSector} items={SECTOR_TABS.map((s) => ({ key: s.key, label: s.label }))} data-testid="sector-tabs" />
      <WithGraph graph={view.graphs?.[`p6_${sector}`]} names={block ? namesOf(block.top) : {}} view={view} rules={rules} title={`${title} · ${label}`}>
        <ChartCard title={title}>
          <Typography.Paragraph style={{ fontSize: 13 }}>{fill(description, { rules })}</Typography.Paragraph>
          {block ? (
            <RankingTable key={sector} testId="ranking-p6" top={block.top} full={block.full} columns={axisColumns(columns, rules)} />
          ) : (
            <Typography.Paragraph type="secondary">{PROVISIONAL.mockNoBlock}</Typography.Paragraph>
          )}
        </ChartCard>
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
    return <AxisRanking tab="p1" block={view.p1} columns={["rank", "axis", "theme", "products", "fwci", "strong", "demand"]} view={view} rules={rules} graph={graph} />;
  }
  if (tab === "p2") {
    return <AxisRanking tab="p2" block={view.p2} columns={["rank", "axis", "theme", "products", "fwci", "strong", "demand", "mentions"]} view={view} rules={rules} graph={graph} belowReason={fill(PROVISIONAL.belowMinP2, { rules })} />;
  }
  if (tab === "p3") return <Gaps view={view} rules={rules} graph={view.graphs?.p3} />;
  if (tab === "p4") return <Subfields view={view} rules={rules} graph={graph} />;
  if (tab === "p5") return <Articulation view={view} rules={rules} graph={graph} nThemes={nThemes} />;
  return <Sectors view={view} rules={rules} sector={sector} onSector={onSector} />;
}
