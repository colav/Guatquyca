"use client";

/* Hooks */
import { memo, useEffect, useMemo, useRef, useState } from "react";

/* Components */
import AxisCard from "./AxisCard";
import FillHeight from "@/app/observatories/components/FillHeight";

/* lib */
import { BRIDGE_WIDTH, ITEM_SIDE, layoutGroupGraph } from "@/lib/observatories/agendas/graphLayout";
import { graphLabelsAround } from "@/lib/observatories/collabGraph";
import { BRAND, NEUTRAL, OECD_AREA_COLORS, darken } from "@/lib/observatories/palette";

/* Texts */
import {
  AREAS, GRAPH_FOCUS_HELP, LEGEND_AREAS, LEGEND_BRIDGE, LEGEND_INTERNATIONAL, LEGEND_ITEM, MORE_GROUPS, PROVISIONAL, areaLabel, fill,
} from "./agendaTexts";

/* UI Library Components */
import { Typography } from "antd";

/* Constants */
/* The card of the graph has the height of the card of the table of the top 10 (F145, D-328): the drawing is out of the flow, takes what
   the card leaves and never less than this, so the graph never changes the height of the cards. */
const MIN_HEIGHT = 520;
const FALLBACK_COLOR = NEUTRAL.dark;
/* The line of a group with international collaboration in the item is dark and thick; the others are light and thin. */
const INTERNATIONAL_LINE = { stroke: BRAND.header, strokeWidth: 2.4 };
const PLAIN_LINE = { stroke: NEUTRAL.medium, strokeWidth: 1 };
const LIT_LINE = { stroke: darken(NEUTRAL.dark), strokeWidth: 1.2 };
/* Items that share no group with the focused one. */
const FADED = 0.3;

const Swatch = ({ style }) => <i style={{ display: "inline-block", width: 11, height: 11, marginRight: 6, verticalAlign: "-1px", boxSizing: "content-box", ...style }} />;

export function GraphLegend({ rules }) {
  return (
    <div data-testid="graph-legend" style={{ fontSize: 12, display: "flex", flexDirection: "column", gap: 3, marginTop: 6 }}>
      <span><Swatch style={{ background: BRAND.header }} />{LEGEND_ITEM}</span>
      <span style={{ display: "flex", flexWrap: "wrap", gap: "2px 12px" }}>
        <span>{LEGEND_AREAS}:</span>
        {AREAS.map(([area, label]) => (
          <span key={area}><Swatch style={{ background: OECD_AREA_COLORS[area], borderRadius: "50%" }} />{label}</span>
        ))}
      </span>
      <span><Swatch style={{ borderRadius: "50%", border: `${BRIDGE_WIDTH}px solid ${BRAND.text}`, width: 7, height: 7 }} />{LEGEND_BRIDGE}</span>
      <span><Swatch style={{ width: 18, height: 0, borderTop: `${INTERNATIONAL_LINE.strokeWidth}px solid ${INTERNATIONAL_LINE.stroke}`, verticalAlign: "3px" }} />{fill(LEGEND_INTERNATIONAL, { rules })}</span>
    </div>
  );
}

/**
 * Graph «Grupos que producen en cada ítem» (F139, F140): squares are the items of the ranking, with their number; circles are research
 * groups coloured by OECD area; thick border = bridge group; thick dark line = international collaboration of the group in that item.
 * Drawn in SVG from the positions of `layoutGroupGraph`. Pointing at a square or a circle leaves only its lines in view. With a
 * focused item (`selected`) only its groups are drawn, with all their lines, so the other items where they produce stand out; the
 * positions do not change.
 *
 * @param {Object} graph - `{ items, links }` of the data.
 * @param {Object} groups - id -> `{ name, area }`.
 * @param {Object} names - Item id -> name.
 * @param {Object} [cards] - Item id -> axis, when the items are axes: their squares open the card.
 * @param {Object} rules
 * @param {string} title - Title of the ranking (accessible name).
 * @param {string|null} selected - Focused item.
 * @param {Function} onSelect - Receives the item of a click, or null for the background.
 */
function GroupGraph({ rules, ...props }) {
  return (
    <div style={{ flex: "1 1 auto", minHeight: 0, display: "flex", flexDirection: "column" }}>
      <FillHeight min={MIN_HEIGHT}>{(height) => <Drawing {...props} height={height} />}</FillHeight>
      <Typography.Paragraph type="secondary" data-testid="graph-focus-help" style={{ fontSize: 12, margin: "6px 0 0" }}>{GRAPH_FOCUS_HELP}</Typography.Paragraph>
      <GraphLegend rules={rules} />
    </div>
  );
}

/** The drawing, in the height that the card leaves. */
function Drawing({ graph, groups, names, cards, title, selected, onSelect, height }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const measure = () => setWidth((w) => (Math.abs(node.clientWidth - w) > 8 ? node.clientWidth : w));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const drawing = useMemo(() => {
    if (!width) return null;
    const t0 = performance.now();
    const layout = layoutGroupGraph(graph, groups, { width, height });
    return { ...layout, layoutMs: Math.round(performance.now() - t0) };
  }, [graph, groups, width, height]);

  /* What is drawn: everything, or the groups of the focused item with all their lines. */
  const shown = useMemo(() => {
    if (!drawing) return null;
    const nodes = selected ? drawing.nodes.filter((n) => n.links.some((l) => l.item === selected)) : drawing.nodes;
    const ids = new Set(nodes.map((n) => n.id));
    const edges = drawing.edges.filter((e) => ids.has(e.group));
    const items = new Set(selected ? [selected, ...edges.map((e) => e.item)] : drawing.items.map((it) => it.id));
    const placed = [
      ...drawing.items.map((it) => ({ id: it.id, name: fill(MORE_GROUPS, { n: it.hidden }), degree: 1e9, r: ITEM_SIDE / 2, x: it.x, y: it.y })),
      ...nodes.map((n) => ({ id: n.id, name: n.name, degree: n.degree * 1e6 + n.total, r: n.r, x: n.x, y: n.y })),
    ];
    const labels = graphLabelsAround(placed, { maxChars: 22, bounds: { width: drawing.width, height: drawing.height } });
    /* The lines of international collaboration go on top. */
    return { nodes, items, edges: [...edges].sort((a, b) => a.highlighted - b.highlighted), labels };
  }, [drawing, selected]);

  const lit = (item, group) => !hover || hover === item || hover === group;
  const anchor = { bottom: "middle", top: "middle", right: "start", left: "end" };
  const labelAt = (n, r, placement) => ({
    x: placement === "right" ? n.x + r + 3 : placement === "left" ? n.x - r - 3 : n.x,
    y: placement === "bottom" ? n.y + r + 12 : placement === "top" ? n.y - r - 5 : n.y + 4,
    textAnchor: anchor[placement],
  });
  const halo = { stroke: BRAND.white, strokeWidth: 3, paintOrder: "stroke", pointerEvents: "none" };

  /* The clicks inside a card (a portal) reach these handlers through React: only the ones inside the drawing count. */
  const inside = (event) => event.currentTarget.contains(event.target);
  const clickBackground = (event) => {
    if (selected && inside(event)) onSelect(null);
  };

  const itemSquare = (it) => {
    const press = (event) => {
      if (!inside(event)) return;
      event.stopPropagation();
      onSelect(it.id);
    };
    return (
      <g
        data-testid="graph-item"
        data-item={it.id}
        role="button"
        tabIndex={0}
        aria-pressed={selected === it.id}
        aria-label={`${it.rank}. ${names[it.id]}`}
        opacity={shown.items.has(it.id) ? 1 : FADED}
        style={{ cursor: "pointer" }}
        onClick={press}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          press(event);
        }}
        onMouseEnter={() => setHover(it.id)}
        onMouseLeave={() => setHover(null)}
      >
        {cards?.[it.id] ? null : <title>{`${it.rank}. ${names[it.id]}`}</title>}
        <rect
          x={it.x - ITEM_SIDE / 2} y={it.y - ITEM_SIDE / 2} width={ITEM_SIDE} height={ITEM_SIDE} rx={3} fill={BRAND.header}
          stroke={selected === it.id ? BRAND.text : "none"} strokeWidth={3}
        />
        <text x={it.x} y={it.y + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill={BRAND.white}>{it.rank}</text>
        {it.hidden && (!selected || selected === it.id) ? (
          <text x={it.x} y={it.y + ITEM_SIDE / 2 + 13} textAnchor="middle" fontSize={11} fontWeight={600} fill={BRAND.text} {...halo}>{fill(MORE_GROUPS, { n: it.hidden })}</text>
        ) : null}
      </g>
    );
  };

  return (
    <div>
      <div ref={ref} style={{ width: "100%" }}>
        {drawing ? (
          <svg
            data-testid="group-graph"
            data-layout-ms={drawing.layoutMs}
            data-focus={selected ?? ""}
            width={drawing.width}
            height={drawing.height}
            viewBox={`0 0 ${drawing.width} ${drawing.height}`}
            role="group"
            aria-label={PROVISIONAL.graphLabel(title)}
            style={{ display: "block", maxWidth: "100%" }}
            onClick={clickBackground}
          >
            <g>
              {shown.edges.map((e) => {
                const on = lit(e.item, e.group);
                const line = e.highlighted ? INTERNATIONAL_LINE : on && (hover || selected) ? LIT_LINE : PLAIN_LINE;
                return (
                  <line
                    key={`${e.item}|${e.group}`}
                    data-testid="graph-edge"
                    data-international={e.highlighted ? 1 : 0}
                    x1={e.from.x} y1={e.from.y} x2={e.to.x} y2={e.to.y}
                    {...line}
                    strokeOpacity={on ? 0.75 : 0.08}
                  />
                );
              })}
            </g>
            {shown.nodes.map((n) => {
              const color = OECD_AREA_COLORS[n.area] ?? FALLBACK_COLOR;
              const related = !hover || hover === n.id || n.links.some((l) => l.item === hover);
              return (
                <g
                  key={n.id} data-testid="graph-group" data-bridge={n.bridge ? 1 : 0} opacity={related ? 1 : 0.25}
                  onClick={(event) => event.stopPropagation()} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)}
                >
                  <title>
                    {[
                      n.name,
                      areaLabel(n.area),
                      ...n.links.map((l) => `${drawing.items.find((i) => i.id === l.item)?.rank}. ${names[l.item]}: ${PROVISIONAL.graphProducts(l.products)}, ${PROVISIONAL.graphInternational(l.international)}`),
                    ].join("\n")}
                  </title>
                  <circle cx={n.x} cy={n.y} r={n.r} fill={color} stroke={n.bridge ? BRAND.text : darken(color)} strokeWidth={n.bridge ? BRIDGE_WIDTH : 1} />
                </g>
              );
            })}
            {shown.nodes.map((n) => {
              const label = shown.labels.get(n.id);
              return label ? <text key={n.id} {...labelAt(n, n.r, label.placement)} fontSize={10.5} fill={BRAND.text} {...halo}>{label.text}</text> : null;
            })}
            {drawing.items.map((it) => (cards?.[it.id] ? (
              <AxisCard key={it.id} axis={cards[it.id]}>{itemSquare(it)}</AxisCard>
            ) : (
              <g key={it.id}>{itemSquare(it)}</g>
            )))}
          </svg>
        ) : (
          <div style={{ height }} />
        )}
      </div>
      {drawing && !drawing.nodes.length ? <Typography.Text type="secondary">{PROVISIONAL.emptyList}</Typography.Text> : null}
    </div>
  );
}

export default memo(GroupGraph);
