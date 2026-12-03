/**
 * What the board «Agendas y capacidades» draws for a set of filters (F139). Pure functions.
 *
 * [mock] The rankings arrive already computed (CSV of B187). In the real board the browser computes them from the facts of the bundle
 * (D-313); the shape returned by `buildMockView` is what the components need, whatever computes it. A `null` block means «this source
 * has no data for it», which only happens with the test data.
 *
 * @module lib/observatories/agendas/view
 */

/* There is no filter of subunit (D-339): the engine still knows it, the board does not offer it and ignores `subunit` in the URL. */
export const FILTER_KINDS = ["unit", "center"];
export const NO_FILTERS = Object.freeze({ unit: "", center: "" });
export const SECTOR_KEYS = ["government", "company", "nonprofit", "healthcare"];

export function mockFilterOptions(dataset) {
  return Object.fromEntries(
    FILTER_KINDS.map((kind) => [
      kind,
      Object.keys(dataset.filters[kind]).sort((a, b) => a.localeCompare(b, "es")).map((name) => ({ value: name, label: name })),
    ]),
  );
}

/** [mock] B187 computed one option at a time: choosing a filter clears the other one. */
export function mockFilterPatch(kind, value) {
  return { ...NO_FILTERS, [kind]: value || "" };
}

/** The filter that is on: the first of unit and centre whose value exists in the data. */
export function activeSelection(dataset, filters) {
  for (const kind of FILTER_KINDS) {
    const name = filters[kind];
    if (name && Object.hasOwn(dataset.filters[kind], name)) return { kind, name, data: dataset.filters[kind][name] };
  }
  return null;
}

/* Measures that depend on the filter: the test data does not have them for a filtered list. */
const EMPTY_MEASURES = { products: null, low: null, fwci: null, classified: null, strong: null };

function axisRow(dataset, id, rank, extra = {}) {
  const a = dataset.axes[id];
  return { key: id, id, rank, ...a, themeName: a.theme ? dataset.themes[a.theme] : "Sin tema", ...extra };
}

function ranked(dataset, ids, extraOf = () => ({})) {
  return ids.map((id, i) => axisRow(dataset, id, i + 1, extraOf(id)));
}

/* The complete list only has the items that meet the criteria (D-315). */
const meets = (r) => r.passes !== false;

function list(dataset, source, extraOf = () => ({}), criteria = meets) {
  const byId = new Map(source.full.map((r) => [r.id, r]));
  const extra = (id) => ({ ...byId.get(id), ...extraOf(id) });
  return {
    top: ranked(dataset, source.top, extra),
    full: ranked(dataset, source.full.filter(criteria).map((r) => r.id), extra),
  };
}

/** Groups the axes by theme (the section of 0–19 products has no order of importance, D-312 1). Axes without theme go last. */
export function groupByTheme(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = r.theme || "";
    if (!groups.has(key)) groups.set(key, { theme: key, name: r.themeName, rows: [] });
    groups.get(key).rows.push(r);
  }
  const out = [...groups.values()].sort((a, b) => (!a.theme) - (!b.theme) || a.name.localeCompare(b.name, "es"));
  out.forEach((g) => g.rows.sort((a, b) => a.id.localeCompare(b.id, "es", { numeric: true })));
  return out;
}

function baseView(dataset) {
  const { tabs } = dataset;
  const sub = tabs.p4.full;
  const p4Row = (id) => ({ key: id, ...sub.find((r) => r.id === id) });
  return {
    filtered: false,
    selection: null,
    p1: list(dataset, tabs.p1),
    p2: list(dataset, tabs.p2, (id) => ({ subregions: tabs.p2.subregions[id] })),
    p3: {
      gaps: list(dataset, tabs.p3.gaps),
      gapNotice: null,
      demandsMid: list(dataset, tabs.p3.demandsMid),
      demandsLow: groupByTheme(ranked(dataset, tabs.p3.demandsLow)),
    },
    p4: {
      top: tabs.p4.top.map((id, i) => ({ ...p4Row(id), rank: i + 1 })),
      full: sub.filter(meets).map((r, i) => ({ key: r.id, ...r, rank: i + 1 })),
    },
    p5: tabs.p5.map((r, i) => ({ key: r.id, ...r, rank: i + 1 })),
    /* In tab 6 an axis meets the criteria with `min_productos_sector` products with the sector (D-318). */
    p6: Object.fromEntries(SECTOR_KEYS.map((k) => [k, list(dataset, tabs.p6[k], undefined, (r) => r.withSector >= dataset.rules.min_productos_sector)])),
    graphs: dataset.graphs,
  };
}

/**
 * [mock] With a filter, B187 only has the order of the tabs 1, 2, 3 (gaps) and 4 and the notice of the gaps: no measures, no demands,
 * no tabs 5 and 6 and no graphs.
 */
function filteredView(dataset, selection) {
  const { data } = selection;
  const only = (ids, extraOf = () => ({})) => {
    const all = ranked(dataset, ids, (id) => ({ ...EMPTY_MEASURES, passes: true, reason: "", cappedOut: false, ...extraOf(id) }));
    return { top: all.slice(0, 10), full: all };
  };
  const subfields = data.p4.map((id, i) => {
    const row = dataset.tabs.p4.full.find((r) => r.id === id);
    return { key: id, id, field: row?.field ?? "", category: null, products: null, fwci: null, passes: true, rank: i + 1 };
  });
  return {
    filtered: true,
    selection: { kind: selection.kind, name: selection.name, products: data.products },
    p1: only(data.p1),
    p2: only(data.p2, () => ({ mentions: null, subregions: null })),
    p3: { gaps: only(data.p3), gapNotice: data.gapNotice, demandsMid: null, demandsLow: null },
    p4: { top: subfields.slice(0, 10), full: subfields },
    p5: null,
    p6: null,
    graphs: null,
  };
}

export function buildMockView(dataset, filters = NO_FILTERS) {
  const selection = activeSelection(dataset, filters);
  return selection ? filteredView(dataset, selection) : baseView(dataset);
}
