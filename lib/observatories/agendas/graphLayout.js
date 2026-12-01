/**
 * Layout of the graph «Grupos que producen en cada ítem» (F139): items (squares) on an ellipse and groups (circles) near the items
 * where they produce. A group of one item starts around it; a bridge group (2 or more items) starts at the centre of its items,
 * weighted by products. A final relaxation separates the shapes. Pure and deterministic: the same input gives the same drawing.
 *
 * @module lib/observatories/agendas/graphLayout
 */

export const ITEM_SIDE = 24;
export const BRIDGE_WIDTH = 3;
export const RING_GAP = 3;
const MIN_RADIUS = 5;
const MAX_RADIUS = 11;
const GAP = 2;
const MARGIN = 6;
const ITERATIONS = 400;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Radius of the whole drawing of a group: the ring and the thick border count. */
export const outerRadius = (n) => n.r + (n.ring ? RING_GAP + 1 : n.bridge ? BRIDGE_WIDTH / 2 : 0.5);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * @param {{ items: { id: string, hidden: number }[], links: Array[] }} graph - Links: [item, group, products, international, ring].
 * @param {Object} groups - id -> { name, area }.
 * @param {{ width: number, height: number }} size
 */
export function layoutGroupGraph(graph, groups, { width, height }) {
  const count = graph.items.length;
  const cx = width / 2;
  const cy = height / 2;
  const rx = count > 1 ? width * 0.34 : 0;
  const ry = count > 1 ? height * 0.36 : 0;
  const items = graph.items.map((it, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
    return { ...it, rank: i + 1, x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle), angle };
  });
  const itemById = new Map(items.map((it) => [it.id, it]));

  const byGroup = new Map();
  for (const [item, group, products, international, ring] of graph.links) {
    if (!byGroup.has(group)) byGroup.set(group, []);
    byGroup.get(group).push({ item, products, international, ring: !!ring });
  }
  const maxProducts = Math.max(1, ...graph.links.map((l) => l[2]));
  const singles = new Map();
  const nodes = [...byGroup.entries()]
    .map(([id, own]) => {
      const total = own.reduce((s, l) => s + l.products, 0);
      const top = Math.max(...own.map((l) => l.products));
      return {
        id, ...groups[id], links: own, total, degree: own.length, bridge: own.length > 1, ring: own.some((l) => l.ring),
        r: MIN_RADIUS + (MAX_RADIUS - MIN_RADIUS) * Math.sqrt(top / maxProducts),
      };
    })
    .sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));

  nodes.forEach((n, k) => {
    let tx = 0;
    let ty = 0;
    for (const l of n.links) {
      const it = itemById.get(l.item);
      tx += (it.x * l.products) / n.total;
      ty += (it.y * l.products) / n.total;
    }
    let x = tx + 8 * Math.cos(k * GOLDEN);
    let y = ty + 8 * Math.sin(k * GOLDEN);
    if (!n.bridge) {
      const home = itemById.get(n.links[0].item);
      const i = singles.get(home.id) ?? 0;
      singles.set(home.id, i + 1);
      /* sunflower around the item, turned towards the outside of the ellipse */
      const distance = 30 + 9 * Math.sqrt(i * 2);
      const angle = home.angle + ((i % 2 ? 1 : -1) * ((i + 1) >> 1) * GOLDEN) / 2.4;
      x = home.x + distance * Math.cos(angle);
      y = home.y + distance * Math.sin(angle);
      tx = x;
      ty = y;
    }
    n.x = x;
    n.y = y;
    n.tx = tx;
    n.ty = ty;
  });

  /* The square of an item and the text under it («+N grupos más») are fixed obstacles. */
  const obstacles = items.flatMap((it) => {
    const square = { x: it.x, y: it.y, r: ITEM_SIDE / 2 + 3 };
    if (!it.hidden) return [square];
    return [square, ...[-26, 0, 26].map((dx) => ({ x: it.x + dx, y: it.y + ITEM_SIDE / 2 + 9, r: 14 }))];
  });

  for (let step = 0; step < ITERATIONS; step++) {
    /* the pull towards the target fades out, so the last steps only separate */
    const pull = step < ITERATIONS * 0.7 ? 0.04 * (1 - step / (ITERATIONS * 0.7)) : 0;
    for (const n of nodes) {
      n.x += (n.tx - n.x) * pull;
      n.y += (n.ty - n.y) * pull;
    }
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const need = outerRadius(a) + outerRadius(b) + GAP;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= need) continue;
        if (d < 0.01) {
          dx = Math.cos(j * GOLDEN);
          dy = Math.sin(j * GOLDEN);
          d = 1;
        }
        const move = (need - d) / 2 / d;
        a.x -= dx * move;
        a.y -= dy * move;
        b.x += dx * move;
        b.y += dy * move;
      }
      for (const o of obstacles) {
        const need = outerRadius(a) + o.r + GAP;
        let dx = a.x - o.x;
        let dy = a.y - o.y;
        let d = Math.hypot(dx, dy);
        if (d >= need) continue;
        if (d < 0.01) {
          dx = Math.cos(i * GOLDEN);
          dy = Math.sin(i * GOLDEN);
          d = 1;
        }
        a.x += (dx / d) * (need - d);
        a.y += (dy / d) * (need - d);
      }
      const edge = outerRadius(a) + MARGIN;
      a.x = clamp(a.x, edge, width - edge);
      a.y = clamp(a.y, edge, height - edge);
    }
  }

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const edges = graph.links.map(([item, group, products, international, ring]) => ({
    item, group, products, international, ring: !!ring, from: itemById.get(item), to: nodeById.get(group),
  }));
  return { width, height, items, nodes, edges };
}

/**
 * Figures of the legibility of a drawing: pairs of shapes that overlap, crossings between lines and lines that pass under a circle
 * of another group.
 */
export function legibility({ items, nodes, edges }) {
  let nodePairs = 0;
  let nodeItem = 0;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < outerRadius(a) + outerRadius(b) - 0.5) nodePairs++;
    }
    for (const it of items) {
      const dx = Math.max(Math.abs(a.x - it.x) - ITEM_SIDE / 2, 0);
      const dy = Math.max(Math.abs(a.y - it.y) - ITEM_SIDE / 2, 0);
      if (Math.hypot(dx, dy) < outerRadius(a) - 0.5) nodeItem++;
    }
  }
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  let crossings = 0;
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i];
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j];
      if (a.item === b.item || a.group === b.group) continue;
      if (side(a.from, a.to, b.from) * side(a.from, a.to, b.to) < 0 && side(b.from, b.to, a.from) * side(b.from, b.to, a.to) < 0) crossings++;
    }
  }
  let covered = 0;
  for (const e of edges) {
    const dx = e.to.x - e.from.x;
    const dy = e.to.y - e.from.y;
    const length = dx * dx + dy * dy || 1;
    const hit = nodes.some((n) => {
      if (n.id === e.group) return false;
      const t = clamp(((n.x - e.from.x) * dx + (n.y - e.from.y) * dy) / length, 0, 1);
      return Math.hypot(n.x - e.from.x - t * dx, n.y - e.from.y - t * dy) < n.r;
    });
    if (hit) covered++;
  }
  return { nodes: nodes.length, edges: edges.length, items: items.length, nodePairs, nodeItem, crossings, edgesUnderNodes: covered };
}
