/**
 * Calculation of the board «Agendas y capacidades» in the browser (F142, D-313). Pure functions: it takes the bundle of
 * `GET /observatories/atlas-udea/boards/agendas/bundle` (02 §3.13) and returns the same view that `buildMockView` gave to the components.
 *
 * The bundle carries facts, not rankings: here the categories of the topics (with the `computeCapacity` of the board 1), the metrics of
 * every axis, the z scores inside the selection, the caps per theme, the lists that meet the criteria, the top 10, the graphs of groups,
 * tab 5 (Shannon by theme) and tab 6 (sectors) are computed, always from `rules`. The filters (unit, subunit and centre, which can be
 * combined: F143, D-322) keep the works that meet all of them; tab 4, the convergence between documents and the demands without visible
 * production are always over the whole University (23 §1, §2).
 *
 * @module lib/observatories/agendas/engine
 */
import { computeCapacity, createDataset } from "../capacity/compute";
import { subunitOptions, unitChangePatch } from "../unitHierarchy";
import { groupByTheme } from "./view";

/* Constants */
const STRONG = new Set(["leader", "consolidated"]);
const CLASSIFIED = new Set([...STRONG, "consolidating", "emerging", "atRisk", "lowCapacity"]);
const LEVELS = ["Local", "Departamental", "Nacional", "Internacional"];
/* Key of the document of Antioquia in `docs` (its internal label). */
const ANTIOQUIA_DOC = "PDD dptal Antioquia";
/* Bits of `sector_mask` (02 §3.13). */
const SECTORS = [["government", 1], ["company", 2], ["nonprofit", 4], ["healthcare", 8]];
const ANY_SECTOR = 15;
const ALL_PAIRS_UP_TO = 1; /* high and medium confidence count as products; low is kept apart */
const TOP = 10;
/* Positions of `facts` (02 §3.13). */
const F = { topic: 0, year: 1, cites: 2, record: 3, expected: 4, faculty: 5, department: 6, center: 7, group: 8, pairs: 9, subregion: 10, sector: 11, intl: 12 };
const KINDS = {
  unit: { list: "facs", position: F.faculty, capacity: "facultyIndex" },
  subunit: { list: "deps", position: F.department, capacity: "departmentIndex" },
  center: { list: "cens", position: F.center, capacity: "centerIndex" },
};

const sum = (values) => values.reduce((a, b) => a + b, 0);

/** Standard scores (population deviation); all zero when every value is the same. */
function zScores(values) {
  if (new Set(values).size < 2) return values.map(() => 0);
  const mean = sum(values) / values.length;
  const sd = Math.sqrt(sum(values.map((v) => (v - mean) ** 2)) / values.length);
  return values.map((v) => (v - mean) / sd);
}

/** Positions ordered by descending score; a tie keeps the smaller position. */
const rankBy = (positions, score) => [...positions].sort((a, b) => score(b) - score(a) || a - b);

/**
 * @param {Object} bundle - Package `agendas` (02 §3.13).
 * @returns {{ dataset: Object, options: Object, view: Function, filterSize: Function }}
 */
export function createAgendasEngine(bundle) {
  const { rules, docs, temas, ejes, facts, topics, areas } = bundle;
  const N = ejes.length;

  /* ---- The works and the dataset of the board 1 (for the categories of the topics) ------------------------------------------- */
  const capacity = createDataset({
    meta: {},
    topics,
    ejes: ejes.map((e) => ({ id: e[0], clave: e[1], eje: e[4], agenda: docs[e[3]][0], nivel: LEVELS[docs[e[3]][2]] })),
    groups: bundle.groups.map((g) => [g[0], g[0], "", 1]),
    cens: bundle.cens,
    facs: bundle.facs,
    deps: bundle.deps,
    deps_fac: bundle.deps_fac,
    subregiones: bundle.subregiones,
    ref_1025: bundle.ref_1025,
    inst_lider: bundle.inst_lider,
    ref_nacional: bundle.ref_nacional,
    /* The board 1 reads: [10] subregions, [12] pairs, [14] record in OpenAlex, [15] expected citations. */
    facts: facts.map((f) => [f[0], f[1], f[2], 0, 0, 0, f[5], f[6], f[7], f[8], f[10], [], f[9], [], f[3], f[4]]),
  });
  const categoriesOf = (filters) => computeCapacity(capacity, filters).topicUnits.map((u) => u.category);
  const globalCategories = categoriesOf({});
  const filterCategories = new Map();

  /* ---- Axes ------------------------------------------------------------------------------------------------------------------ */
  const themeCodes = temas.map((t) => t[0]);
  const code = ejes.map((e) => e[1]);
  const natint = ejes.map((e) => docs[e[3]][2] >= 2);
  const theme = ejes.map((e) => (e[7] >= 0 ? themeCodes[e[7]] : null));
  const convergence = ejes.map((e) => e[9]);
  const worksOf = Array.from({ length: N }, () => []);
  const lowOf = Array.from({ length: N }, () => []);
  facts.forEach((f, i) => {
    for (const [e, confidence] of f[F.pairs]) (confidence <= ALL_PAIRS_UP_TO ? worksOf : lowOf)[e].push(i);
  });
  const works = worksOf.map((w) => Int32Array.from(w));
  const lowWorks = lowOf.map((w) => Int32Array.from(w));
  const axisTopics = Array.from({ length: N }, () => new Set());
  topics.forEach((t, ti) => {
    for (const [e, , state] of t.link) if (state === 0) axisTopics[e].add(ti);
  });
  const withPairs = new Uint8Array(facts.length);
  works.forEach((w) => w.forEach((i) => { withPairs[i] = 1; }));
  const axisOf = new Map(code.map((c, e) => [c, e]));
  const shortName = (e) => (docs[ejes[e][3]][0].startsWith("Misión") ? `${ejes[e][2]} · ${ejes[e][5]}` : ejes[e][5]);

  /* Convergence z score: always over the whole University, not changed by the filters. */
  const withConvergence = convergence.filter(Boolean).map((c) => c[0]);
  const convMean = sum(withConvergence) / withConvergence.length;
  const convSd = Math.sqrt(sum(withConvergence.map((v) => (v - convMean) ** 2)) / withConvergence.length) || 1;
  const convZ = convergence.map((c) => ((c ? c[0] : 0) - convMean) / convSd);

  const groups = {};
  bundle.groups.forEach((g, i) => { groups[`g${i}`] = { name: g[0], area: areas[g[1]] }; });

  /* ---- Filters --------------------------------------------------------------------------------------------------------------- */
  const indexByName = Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, new Map(bundle[KINDS[kind].list].map((name, i) => [name, i]))]));
  const options = Object.fromEntries(
    Object.keys(KINDS).map((kind) => [kind, [...indexByName[kind].keys()].sort((a, b) => a.localeCompare(b, "es")).map((name) => ({ value: name, label: name }))]),
  );

  /**
   * The filters that are on, all at once: each one whose name is in the bundle. A subunit that is not of the chosen unit is ignored.
   * @returns {{ index: Object, names: string[], key: string }|null} `index` has the position of each kind chosen.
   */
  function selectionOf(filters) {
    const index = {};
    for (const kind of Object.keys(KINDS)) {
      const name = filters[kind];
      if (name && indexByName[kind].has(name)) index[kind] = indexByName[kind].get(name);
    }
    if (index.unit !== undefined && index.subunit !== undefined && bundle.deps_fac[index.subunit] !== index.unit) delete index.subunit;
    const kinds = Object.keys(index);
    if (!kinds.length) return null;
    return { index, names: kinds.map((k) => bundle[KINDS[k].list][index[k]]), key: kinds.map((k) => `${k}${index[k]}`).join("|") };
  }

  /** Options of the filters for the filters chosen: with a unit, only its subunits; without one, the subunits grouped by unit. */
  function optionsFor(filters) {
    const unit = selectionOf(filters)?.index.unit ?? -1;
    const named = (o) => ({ value: bundle.deps[o.value], label: o.label });
    const byLabel = (a, b) => a.label.localeCompare(b.label, "es");
    const raw = subunitOptions(bundle.deps, bundle.deps_fac, bundle.facs, unit);
    const subunit = raw.map((o) => (o.options ? { label: o.label, options: o.options.map(named).sort(byLabel) } : named(o)));
    return { ...options, subunit: subunit.sort(byLabel) };
  }

  /** Change of one filter; choosing a unit clears a subunit that is not of it, nothing else is touched. */
  function filterPatch(kind, value, current = {}) {
    const patch = { [kind]: value || "" };
    if (kind === "unit" && value && current.subunit) {
      const cleared = unitChangePatch(bundle.deps_fac, indexByName.unit.get(value) ?? -1, indexByName.subunit.get(current.subunit) ?? -1);
      if (cleared.departmentIndex === -1) patch.subunit = "";
    }
    return patch;
  }

  /* ---- Metrics of a set of axes ------------------------------------------------------------------------------------------------ */
  /** `items`: `{ works, low, topics }`; `keep`: mask of the works of the filter, or null. */
  function metrics(items, keep, categories) {
    const m = items.map((it) => {
      let n = 0;
      let records = 0;
      let expected = 0;
      let cites = 0;
      for (const i of it.works) {
        if (keep && !keep[i]) continue;
        n++;
        const f = facts[i];
        if (f[F.record] === 1) {
          records++;
          expected += f[F.expected];
          cites += f[F.cites];
        }
      }
      let low = 0;
      for (const i of it.low) if (!keep || keep[i]) low++;
      let classified = 0;
      let strong = 0;
      for (const t of it.topics) {
        const c = categories[t];
        if (CLASSIFIED.has(c)) {
          classified++;
          if (STRONG.has(c)) strong++;
        }
      }
      const fwci = expected > 0 ? cites / expected : null;
      return { n, low, records, fwci, classified, strong, pct: classified ? strong / classified : 0 };
    });
    /* The share of strong topics is pulled towards the mean of the set when an axis has few topics. */
    const mean = sum(m.map((x) => x.strong)) / Math.max(1, sum(m.map((x) => x.classified)));
    for (const x of m) {
      x.strength = (x.strong + rules.k_contraccion * mean) / (x.classified + rules.k_contraccion);
      x.impact = x.fwci === null ? 1 : (x.records * x.fwci + rules.impacto_ficticios) / (x.records + rules.impacto_ficticios);
    }
    const zv = zScores(m.map((x) => Math.log1p(x.n)));
    const zf = zScores(m.map((x) => x.strength));
    const zi = zScores(m.map((x) => x.impact));
    m.forEach((x, k) => {
      x.capacity = rules.w_volumen * zv[k] + rules.w_fortaleza * zf[k] + rules.w_impacto * zi[k];
      x.antioquia = rules.w_vol_p2 * zv[k] + rules.w_fort_p2 * zf[k] + rules.w_imp_p2 * zi[k];
    });
    return m;
  }

  const allItems = Array.from({ length: N }, (_, e) => ({ works: works[e], low: lowWorks[e], topics: axisTopics[e] }));
  const antioquia = ejes.map((_, e) => e).filter((e) => docs[ejes[e][3]][0] === ANTIOQUIA_DOC);
  const antioquiaItems = antioquia.map((e) => allItems[e]);

  /** Axes that rank in the list, with a cap of `cap` per theme (axes without theme do not use any place). */
  function capped(order, cap) {
    const used = new Map();
    return order.filter((e) => {
      const t = theme[e];
      if (t === null) return true;
      if ((used.get(t) || 0) >= cap) return false;
      used.set(t, (used.get(t) || 0) + 1);
      return true;
    });
  }

  const meetsGap = (x) =>
    x.n >= rules.min_productos_brecha && x.classified >= rules.min_topicos_brecha && x.pct <= rules.max_fuertes_brecha / 100 &&
    (x.fwci === null || x.fwci < rules.max_fwci_brecha || x.n < rules.max_productos_brecha);
  const themeOrder = new Map(themeCodes.map((t, i) => [t, i]));

  /* ---- The rows ---------------------------------------------------------------------------------------------------------------- */
  function axisRow(e, rank, x, extra = {}) {
    const [, , codeOfAxis, doc, name, , location, , themeState] = ejes[e];
    return {
      key: code[e], id: code[e], rank, name, shortName: shortName(e), code: codeOfAxis, location, doc: docs[doc][1], level: LEVELS[docs[doc][2]],
      theme: theme[e], themeName: theme[e] ? temas[ejes[e][7]][1] : "Sin tema", themeState,
      products: x.n, low: x.low, fwci: x.fwci, classified: x.classified, strong: x.strong,
      convDocs: convergence[e] ? convergence[e][0] : null,
      passes: true, reason: "", cappedOut: false, ...extra,
    };
  }

  /**
   * `top` (capped, 10) and `full` (everything that meets the criteria): the ten of the top first, in their order, and then the rest by
   * score; `rank` of the complete list is its place there (23 §2 bis, D-322).
   */
  function listOf(order, m, cap, position = (k) => k, extra = () => ({})) {
    const kept = cap ? capped(order, cap) : order;
    const keptAll = new Set(kept);
    const row = (k, rank) => axisRow(position(k), rank, m[k], { ...extra(k), cappedOut: !keptAll.has(k) });
    const first = kept.slice(0, TOP);
    const inTop = new Set(first);
    return {
      top: first.map((k, i) => ({ ...row(k, i + 1), cappedOut: false })),
      full: [...first, ...order.filter((k) => !inTop.has(k))].map((k, i) => ({ ...row(k, i + 1), cappedOut: i < first.length ? false : !keptAll.has(k) })),
    };
  }

  /* ---- Graph of groups ---------------------------------------------------------------------------------------------------------- */
  /** `named`: `[{ id, works }]`. A link is a group with `min_productos_vinculo` products in the item; at most `max_grupos_item` per item. */
  function buildGraph(named) {
    const items = [];
    const links = [];
    for (const { id, works: ws } of named) {
      const stats = new Map();
      for (const i of ws) {
        const f = facts[i];
        for (const g of f[F.group]) {
          const s = stats.get(g) || [0, 0];
          s[0]++;
          s[1] += f[F.intl];
          stats.set(g, s);
        }
      }
      const eligible = [...stats.entries()].filter(([, s]) => s[0] >= rules.min_productos_vinculo).sort((a, b) => b[1][0] - a[1][0] || a[0] - b[0]);
      const shown = eligible.slice(0, rules.max_grupos_item);
      items.push({ id, hidden: stats.size - shown.length, total: stats.size });
      for (const [g, [products, international]] of shown) links.push([id, `g${g}`, products, international, 100 * international >= rules.umbral_internacional * products ? 1 : 0]);
    }
    return { items, links };
  }

  /* ---- Tab 4: subfields (always over the whole University) -------------------------------------------------------------------- */
  const subfieldRank = { leader: 0, consolidated: 1, consolidating: 2 };
  const subfields = (() => {
    const units = computeCapacity(capacity, { dimension: "subfield" }).units;
    const universe = [...units].sort((a, b) => b.products - a.products || (a.id < b.id ? -1 : 1)).slice(0, rules.subcampos_universo);
    const listed = universe.filter((u) => u.category in subfieldRank).sort((a, b) => subfieldRank[a.category] - subfieldRank[b.category] || b.products - a.products || (a.id < b.id ? -1 : 1));
    const rows = listed.map((u, i) => ({ key: u.id, id: u.id, field: u.field, category: u.category, products: u.products, fwci: Number.isFinite(u.fwci) ? u.fwci : null, passes: true, rank: i + 1 }));
    const worksOfSubfield = (name) => {
      const out = [];
      facts.forEach((f, i) => { if (f[F.year] <= 2025 && topics[f[F.topic]].sf === name) out.push(i); });
      return out;
    };
    return { top: rows.slice(0, TOP), full: rows, graph: buildGraph(rows.slice(0, TOP).map((r) => ({ id: r.id, works: worksOfSubfield(r.id) }))) };
  })();

  /* ---- Tab 5: articulation between areas --------------------------------------------------------------------------------------- */
  const areaOf = bundle.groups.map((g) => g[1]);
  function articulation(keep) {
    const byTheme = themeCodes.map((t) => {
      const ejesOf = ejes.map((_, e) => e).filter((e) => theme[e] === t);
      const set = new Set();
      for (const e of ejesOf) for (const i of works[e]) if (!keep || keep[i]) set.add(i);
      const count = new Array(areas.length).fill(0);
      for (const i of set) for (const a of new Set(facts[i][F.group].map((g) => areaOf[g]))) count[a]++;
      const total = sum(count);
      const shannon = total ? -sum(count.filter(Boolean).map((v) => (v / total) * Math.log(v / total))) : 0;
      return { id: t, ejes: ejesOf, works: set, count, shannon, topShare: total ? Math.max(...count) / total : 0 };
    });
    const multi = byTheme.filter((x) => x.ejes.length >= 2).sort((a, b) => b.shannon - a.shannon || b.works.size - a.works.size);
    const single = byTheme.filter((x) => x.ejes.length < 2);
    return [...multi, ...single].map((x, i) => ({
      key: x.id, id: x.id, rank: i + 1, name: temas[themeOrder.get(x.id)][1], axes: x.ejes.length, products: x.works.size, shannon: x.shannon, topShare: x.topShare,
      single: x.ejes.length < 2, addedByProject: temas[themeOrder.get(x.id)][2] === 1, areas: areas.map((a, j) => [a, x.count[j]]), works: x.works,
    }));
  }

  /* ---- Demands without visible production (over the whole University) ------------------------------------------------------------ */
  let globalDemands = null;
  function demandsOf(m, all) {
    const demand = all.filter((e) => natint[e] && m[e].n < rules.demanda_max);
    const tie = (a, b) => (convergence[b]?.[0] ?? 0) - (convergence[a]?.[0] ?? 0) || (convergence[b]?.[1] ?? 0) - (convergence[a]?.[1] ?? 0) || (code[a] < code[b] ? -1 : 1);
    const mid = demand.filter((e) => m[e].n >= rules.demanda_min).sort(tie);
    const low = demand
      .filter((e) => m[e].n < rules.demanda_min)
      .sort((a, b) =>
        (themeOrder.get(theme[a]) ?? temas.length) - (themeOrder.get(theme[b]) ?? temas.length) ||
        (docs[ejes[a][3]][2] !== 3) - (docs[ejes[b][3]][2] !== 3) || (docs[ejes[a][3]][0] < docs[ejes[b][3]][0] ? -1 : docs[ejes[a][3]][0] > docs[ejes[b][3]][0] ? 1 : 0) || (code[a] < code[b] ? -1 : 1));
    return { demand, demandsMid: listOf(mid, m, rules.tope_p3), demandsLow: groupByTheme(low.map((e, i) => axisRow(e, i + 1, m[e]))) };
  }

  /* ---- The view of a selection --------------------------------------------------------------------------------------------------- */
  function compute(selection) {
    const filtered = !!selection;
    let keep = null;
    let categories = globalCategories;
    if (filtered) {
      const chosen = Object.entries(selection.index);
      keep = new Uint8Array(facts.length);
      facts.forEach((f, i) => { if (chosen.every(([kind, index]) => f[KINDS[kind].position].includes(index))) keep[i] = 1; });
      if (!filterCategories.has(selection.key)) {
        filterCategories.set(selection.key, categoriesOf(Object.fromEntries(chosen.map(([kind, index]) => [KINDS[kind].capacity, index]))));
      }
      categories = filterCategories.get(selection.key);
    }
    const kept = (arr) => (keep ? arr.filter((i) => keep[i]) : arr);
    const minOne = filtered ? rules.min_productos_filtro : rules.min_p1;
    const minTwo = filtered ? rules.min_productos_filtro : rules.min_p2;
    const m = metrics(allItems, keep, categories);
    const all = Array.from({ length: N }, (_, e) => e);

    const scoreOne = (e) => rules.w_cap_p1 * m[e].capacity + rules.w_conv_p1 * convZ[e];
    const scoreGap = (e) => rules.w_conv_p3 * convZ[e] + rules.w_nivel_p3 * natint[e] - rules.w_cap_p3 * m[e].capacity;

    const p1 = listOf(rankBy(all.filter((e) => m[e].n >= minOne), scoreOne), m, rules.tope_p1);
    const gapOrder = rankBy(all.filter((e) => meetsGap(m[e])), scoreGap);
    const gaps = listOf(gapOrder, m, rules.tope_p3);

    /* The demands without visible production are always over the whole University: the filters do not change them (23 §2, D-322). */
    if (!filtered) globalDemands = demandsOf(m, all);
    const { demand, demandsMid, demandsLow } = globalDemands;

    /* Tab 2: the axes of the plan of Antioquia, with their own z scores. */
    const ma = metrics(antioquiaItems, keep, categories);
    const orderTwo = rankBy(ma.map((_, k) => k).filter((k) => ma[k].n >= minTwo), (k) => ma[k].antioquia);
    const mentions = (e) => kept(works[e]).filter((i) => facts[i][F.subregion].length).length;
    const subregions = (e) => bundle.subregiones.map((region, s) => [region.sub, kept(works[e]).filter((i) => facts[i][F.subregion].includes(s)).length]);
    const p2 = listOf(orderTwo, ma, 0, (k) => antioquia[k], (k) => ({ mentions: mentions(antioquia[k]), subregions: subregions(antioquia[k]) }));

    /* Tab 5. */
    const p5 = articulation(keep);

    /* Tab 6: the axes that have at least `min_productos_sector` products with the sector. */
    const base = [];
    for (let i = 0; i < facts.length; i++) if (withPairs[i] && (!keep || keep[i])) base.push(i);
    const baseWithActors = base.filter((i) => facts[i][F.sector] & ANY_SECTOR).length;
    const p6 = {};
    const p6Works = {};
    for (const [key, bit] of SECTORS) {
      const share = baseWithActors ? base.filter((i) => facts[i][F.sector] & bit).length / baseWithActors : 0;
      const own = all.map((e) => kept(works[e]).filter((i) => facts[i][F.sector] & bit));
      const order = rankBy(all, (e) => own[e].length).filter((e) => own[e].length >= rules.min_productos_sector);
      const withActors = (e) => kept(works[e]).filter((i) => facts[i][F.sector] & ANY_SECTOR).length;
      const row = (e, rank) => {
        const actors = withActors(e);
        return axisRow(e, rank, m[e], { withSector: own[e].length, withActors: actors, specialization: actors && share ? own[e].length / actors / share : null });
      };
      p6[key] = { top: order.slice(0, TOP).map((e, i) => row(e, i + 1)), full: order.map((e, i) => row(e, i + 1)) };
      p6Works[key] = order.slice(0, TOP).map((e) => ({ id: code[e], works: own[e] }));
    }

    /* Axes with production but too few classified topics: they are in none of the lists (note 8). */
    const inDemand = new Set(demand);
    const outside = all.filter((e) => m[e].n >= rules.min_productos_brecha && m[e].classified < rules.min_topicos_brecha && !inDemand.has(e));

    /* The graphs: tab 4 does not change with the filters; the others draw the groups of the works of the selection. */
    const named = (rows) => rows.map((r) => ({ id: r.id, works: kept(works[axisOf.get(r.id)]) }));
    const graphs = {
      p1: buildGraph(named(p1.top)),
      p2: buildGraph(named(p2.top)),
      p3: buildGraph(named(gaps.top)),
      p4: subfields.graph,
      p5: buildGraph(p5.map((r) => ({ id: r.id, works: [...r.works] }))),
    };
    for (const [key] of SECTORS) graphs[`p6_${key}`] = buildGraph(p6Works[key]);

    /* Brechas notice (23 §4): no axis can be evaluated, or there are data but no gap. */
    const evaluated = all.some((e) => m[e].n >= rules.min_productos_brecha && m[e].classified >= rules.min_topicos_brecha);
    const gapNotice = filtered && !gaps.full.length ? (evaluated ? "noGaps" : "noEvidence") : null;

    const strip = ({ top, full }) => ({ top, full });
    return {
      view: {
        filtered,
        selection: selection ? { name: selection.names.join(" · "), products: keep.reduce((a, b) => a + b, 0) } : null,
        p1: strip(p1),
        p2: strip(p2),
        p3: { gaps: strip(gaps), gapNotice, demandsMid: strip(demandsMid), demandsLow },
        p4: subfields && { top: subfields.top, full: subfields.full },
        p5: p5.map(({ works: _works, ...row }) => row),
        p6,
        graphs,
      },
      outside: outside.length,
    };
  }

  const globalResult = compute(null);
  return {
    dataset: {
      mock: false,
      rules,
      groups,
      meta: {
        n_ejes: N, n_temas: temas.length, n_fuera_listas: globalResult.outside, fecha_corte: bundle.meta.fecha_corte, corte_openalex: bundle.meta.corte_openalex,
        texto_limite_candidatura_extra: bundle.meta.nota_limite_candidatura || "",
      },
    },
    options,
    optionsFor,
    filterPatch,
    view: (filters) => {
      const selection = selectionOf(filters);
      return selection ? compute(selection).view : globalResult.view;
    },
  };
}
