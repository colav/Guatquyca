"use client";

/* Hooks */
import { memo, useEffect, useMemo, useRef, useState } from "react";

/* lib */
import { BRIDGE_WIDTH, ITEM_SIDE, RING_GAP, layoutGroupGraph } from "@/lib/observatories/agendas/graphLayout";
import { graphLabelsAround } from "@/lib/observatories/collabGraph";
import { BRAND, NEUTRAL, OECD_AREA_COLORS, darken } from "@/lib/observatories/palette";

/* Texts */
import { LEGEND_BRIDGE, LEGEND_ITEM, LEGEND_RING, MORE_GROUPS, PROVISIONAL, fill } from "./agendaTexts";

/* UI Library Components */
import { Typography } from "antd";

/* Constants */
const MIN_HEIGHT = 520;
const MAX_HEIGHT = 760;
/** Height by the number of circles: a big graph (tab 5) takes the maximum. */
export const graphHeight = (circles) => Math.round(Math.min(MAX_HEIGHT, MIN_HEIGHT + Math.max(0, circles - 40) * 3));
const FALLBACK_COLOR = NEUTRAL.dark;

const Swatch = ({ style }) => <i style={{ display: "inline-block", width: 11, height: 11, marginRight: 6, verticalAlign: "-1px", boxSizing: "content-box", ...style }} />;

export function GraphLegend({ rules }) {
  return (
    <div data-testid="graph-legend" style={{ fontSize: 12, display: "flex", flexDirection: "column", gap: 3, marginTop: 6 }}>
      <span><Swatch style={{ background: BRAND.header }} />{LEGEND_ITEM}</span>
      <span style={{ display: "flex", flexWrap: "wrap", gap: "2px 12px" }}>
        <span>{PROVISIONAL.areaLegend}:</span>
        {Object.entries(OECD_AREA_COLORS).map(([area, color]) => (
          <span key={area}><Swatch style={{ background: color, borderRadius: "50%" }} />{area}</span>
        ))}
      </span>
      <span><Swatch style={{ borderRadius: "50%", border: `${BRIDGE_WIDTH}px solid ${BRAND.text}`, width: 7, height: 7 }} />{LEGEND_BRIDGE}</span>
      <span><Swatch style={{ borderRadius: "50%", background: NEUTRAL.dark, outline: `1.5px solid ${BRAND.header}`, outlineOffset: 2 }} />{fill(LEGEND_RING, { rules })}</span>
    </div>
  );
}

/**
 * Graph «Grupos que producen en cada ítem» (F139): squares are the items of the ranking, with their number; circles are research
 * groups coloured by OECD area; thick border = bridge group; ring = international collaboration in some of its items. Drawn in SVG
 * from the positions of `layoutGroupGraph`. Pointing at a square or a circle leaves only its lines in view.
 *
 * @param {Object} graph - `{ items, links }` of the data.
 * @param {Object} groups - id -> `{ name, area }`.
 * @param {Object} names - Item id -> name.
 * @param {Object} rules
 * @param {string} title - Title of the ranking (accessible name).
 */
function GroupGraph({ graph, groups, names, rules, title }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  const [focus, setFocus] = useState(null);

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
    const circles = new Set(graph.links.map((l) => l[1])).size;
    const layout = layoutGroupGraph(graph, groups, { width, height: graphHeight(circles) });
    const placed = [
      ...layout.items.map((it) => ({ id: it.id, name: fill(MORE_GROUPS, { n: it.hidden }), degree: 1e9, r: ITEM_SIDE / 2, x: it.x, y: it.y })),
      ...layout.nodes.map((n) => ({ id: n.id, name: n.name, degree: n.degree * 1e6 + n.total, r: n.r + (n.ring ? RING_GAP : 0), x: n.x, y: n.y })),
    ];
    const labels = graphLabelsAround(placed, { maxChars: 22, bounds: { width: layout.width, height: layout.height } });
    return { ...layout, labels, layoutMs: Math.round(performance.now() - t0) };
  }, [graph, groups, width]);

  const lit = (item, group) => !focus || focus === item || focus === group;
  const anchor = { bottom: "middle", top: "middle", right: "start", left: "end" };
  const labelAt = (n, r, placement) => ({
    x: placement === "right" ? n.x + r + 3 : placement === "left" ? n.x - r - 3 : n.x,
    y: placement === "bottom" ? n.y + r + 12 : placement === "top" ? n.y - r - 5 : n.y + 4,
    textAnchor: anchor[placement],
  });
  const halo = { stroke: BRAND.white, strokeWidth: 3, paintOrder: "stroke", pointerEvents: "none" };

  return (
    <div>
      <div ref={ref} style={{ width: "100%" }}>
        {drawing ? (
          <svg
            data-testid="group-graph"
            data-layout-ms={drawing.layoutMs}
            width={drawing.width}
            height={drawing.height}
            viewBox={`0 0 ${drawing.width} ${drawing.height}`}
            role="img"
            aria-label={PROVISIONAL.graphLabel(title)}
            style={{ display: "block", maxWidth: "100%" }}
          >
            <g>
              {drawing.edges.map((e) => (
                <line
                  key={`${e.item}|${e.group}`}
                  x1={e.from.x} y1={e.from.y} x2={e.to.x} y2={e.to.y}
                  stroke={lit(e.item, e.group) && focus ? BRAND.header : NEUTRAL.medium}
                  strokeOpacity={lit(e.item, e.group) ? 0.75 : 0.08}
                  strokeWidth={1}
                />
              ))}
            </g>
            {drawing.nodes.map((n) => {
              const color = OECD_AREA_COLORS[n.area] ?? FALLBACK_COLOR;
              const related = !focus || focus === n.id || n.links.some((l) => l.item === focus);
              return (
                <g key={n.id} data-testid="graph-group" data-bridge={n.bridge ? 1 : 0} data-ring={n.ring ? 1 : 0} opacity={related ? 1 : 0.25} onMouseEnter={() => setFocus(n.id)} onMouseLeave={() => setFocus(null)}>
                  <title>
                    {[
                      n.name,
                      n.area,
                      ...n.links.map((l) => `${drawing.items.find((i) => i.id === l.item)?.rank}. ${names[l.item]}: ${PROVISIONAL.graphProducts(l.products)}, ${PROVISIONAL.graphInternational(l.international)}`),
                    ].join("\n")}
                  </title>
                  {n.ring ? <circle cx={n.x} cy={n.y} r={n.r + RING_GAP} fill="none" stroke={BRAND.header} strokeWidth={1.2} /> : null}
                  <circle cx={n.x} cy={n.y} r={n.r} fill={color} stroke={n.bridge ? BRAND.text : darken(color)} strokeWidth={n.bridge ? BRIDGE_WIDTH : 1} />
                </g>
              );
            })}
            {drawing.nodes.map((n) => {
              const label = drawing.labels.get(n.id);
              return label ? <text key={n.id} {...labelAt(n, n.r + (n.ring ? RING_GAP : 0), label.placement)} fontSize={10.5} fill={BRAND.text} {...halo}>{label.text}</text> : null;
            })}
            {drawing.items.map((it) => (
              <g key={it.id} data-testid="graph-item" onMouseEnter={() => setFocus(it.id)} onMouseLeave={() => setFocus(null)}>
                <title>{`${it.rank}. ${names[it.id]}`}</title>
                <rect x={it.x - ITEM_SIDE / 2} y={it.y - ITEM_SIDE / 2} width={ITEM_SIDE} height={ITEM_SIDE} rx={3} fill={BRAND.header} />
                <text x={it.x} y={it.y + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill={BRAND.white}>{it.rank}</text>
                {it.hidden ? <text x={it.x} y={it.y + ITEM_SIDE / 2 + 13} textAnchor="middle" fontSize={11} fontWeight={600} fill={BRAND.text} {...halo}>{fill(MORE_GROUPS, { n: it.hidden })}</text> : null}
              </g>
            ))}
          </svg>
        ) : (
          <div style={{ height: MIN_HEIGHT }} />
        )}
      </div>
      <GraphLegend rules={rules} />
      {drawing && !drawing.nodes.length ? <Typography.Text type="secondary">{PROVISIONAL.emptyList}</Typography.Text> : null}
    </div>
  );
}

export default memo(GroupGraph);
