/*
 * [mock] Builds the provisional data of the board «Agendas y capacidades» (F139) from the CSV files of the backend runs B187 (all the
 * lists, graphs and filters) and B181 (the table of mentions by subregion). It is NOT the contract: the real bundle is defined by 02.
 * It applies on top of B187 the theme changes of D-312 and applies again the cap per theme to the lists that have one. Each axis also takes its
 * short name (B188, with the two changes of D-317; the axes of «Misión de sabios» carry their code) and its place in the document, from
 * the column «Meta/Reto/programa/estrategia (2)» of the sheet «Tablero 1» of Tableros_thesaurus_6.xlsx (F140c).
 *
 *   node tools/observatories/build-agendas-mock.mjs <folder with the folders b181, b187 and b188> <Tableros_thesaurus_6.xlsx>
 *
 * It writes mock-data/observatories/atlas-udea-agendas.json (git ignores mock-data/).
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { inflateRawSync } from "zlib";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = path.join(ROOT, "mock-data", "observatories", "atlas-udea-agendas.json");

/* D-304, D-309, D-311: provisional rules. In the real bundle they travel in `rules` (D-313). */
const RULES = {
  tope_p1: 2, tope_p3: 3, min_p1: 300, min_p2: 100, min_productos_filtro: 20, min_productos_topico: 5, x_convergencia: 20,
  min_productos_convergencia: 20, subcampos_universo: 50, min_productos_vinculo: 5, min_productos_sector: 5, max_grupos_item: 15, umbral_internacional: 30,
  min_productos_brecha: 20, min_topicos_brecha: 3, max_fuertes_brecha: 10, max_fwci_brecha: 1.2, max_productos_brecha: 150,
  demanda_min: 20, demanda_max: 50, ventana_productos: "2010–2026", ventana_categorias: "2010–2025",
  w_volumen: 0.4, w_fortaleza: 0.35, w_impacto: 0.25, w_cap_p1: 0.75, w_conv_p1: 0.25, w_vol_p2: 0.4, w_fort_p2: 0.3, w_imp_p2: 0.3,
  w_conv_p3: 0.5, w_nivel_p3: 0.5, w_cap_p3: 0.6,
};

/* D-312: the three themes that change after B187. */
const THEME_CHANGES = { "OCDE|STI-37": "CIE", "OCDE|STI-06": "PRO", "ECA|ECA-02": "EDU" };
const SECTORS = { Gobierno: "government", Empresa: "company", ONG: "nonprofit", "Hospitales y salud": "healthcare" };
const SUBREGIONS = ["Bajo Cauca", "Magdalena Medio", "Nordeste", "Norte", "Occidente", "Oriente", "Suroeste", "Urabá", "Valle de Aburrá"];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"') {
        if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i]])));
}

/* Minimal reader of one sheet of an .xlsx (a zip of XML files): rows as { column letter: text }. */
function unzip(buffer) {
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const files = {};
  let at = buffer.readUInt32LE(end + 16);
  for (let i = 0; i < buffer.readUInt16LE(end + 10); i++) {
    const method = buffer.readUInt16LE(at + 10);
    const size = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    files[name] = () => {
      const data = buffer.subarray(start, start + size);
      return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    };
    at += 46 + nameLength + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
  }
  return files;
}

const ENTITIES = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const decode = (t) => t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
  (e[0] === "#" ? String.fromCodePoint(Number(e[1] === "x" ? `0${e.slice(1)}` : e.slice(1))) : ENTITIES[e] ?? m));
const xmlText = (xml) => decode([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

function readSheet(buffer, sheetName) {
  const files = unzip(buffer);
  const shared = [...(files["xl/sharedStrings.xml"]?.() ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1]));
  const sheet = [...files["xl/workbook.xml"]().matchAll(/<sheet\s[^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g)].find((m) => m[1] === sheetName);
  if (!sheet) throw new Error(`The workbook does not have the sheet «${sheetName}».`);
  const relation = [...files["xl/_rels/workbook.xml.rels"]().matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${sheet[2]}"`));
  const target = relation.match(/Target="([^"]+)"/)[1].replace(/^\/?(xl\/)?/, "");
  return [...files[`xl/${target}`]().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
    const cells = {};
    for (const [, column, attributes, body = ""] of row[1].matchAll(/<c\s+r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const value = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      if (/t="s"/.test(attributes)) cells[column] = shared[Number(value)];
      else cells[column] = /t="inlineStr"/.test(attributes) ? xmlText(body) : decode(value ?? "");
    }
    return cells;
  });
}

const [source, workbook] = process.argv.slice(2);
if (!source || !workbook) throw new Error("Usage: node tools/observatories/build-agendas-mock.mjs <folder with b181, b187 and b188> <Tableros_thesaurus_6.xlsx>");
const read = async (folder, name) => parseCsv(await fs.readFile(path.join(source, folder, name), "utf8"));
const b187 = (name) => read("b187", name);
const num = (v) => (v === "" || v === undefined ? null : Number(v));

const axes = {};
const themes = {};
function axis(r) {
  if (!axes[r.eje_id]) {
    axes[r.eje_id] = {
      name: r.eje, doc: r.documento, level: r.nivel, theme: r.tema || null,
      products: num(r.productos), low: num(r.pares_confianza_baja), fwci: num(r.fwci),
      classified: num(r.topicos_clasificados), strong: num(r.topicos_fuertes), convDocs: num(r.documentos_convergentes),
    };
  }
  if (r.tema) themes[r.tema] = r.tema_nombre;
  return r.eje_id;
}

/* Cap per theme over a list already in score order; an axis without theme does not use any place. */
function capped(ids, cap) {
  const used = {};
  return ids.filter((id) => {
    const t = axes[id].theme;
    if (!t) return true;
    used[t] = (used[t] || 0) + 1;
    return used[t] <= cap;
  });
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

const t1 = await b187("tab1_agendas_x_fortalezas_lista_completa.csv");
const t2 = await b187("tab2_fortaleza_antioquia_lista_completa.csv");
const t3 = await b187("tab3_brechas_lista_completa.csv");
const t3d = await b187("tab3_demandas_lista_completa.csv");
const t3o = await b187("tab3_fuera_de_las_listas.csv");
const t4 = await b187("tab4_subcampos_lista_completa.csv");
const t5 = await b187("tab5_temas_lista_completa.csv");
const t6 = await b187("tab6_sectores_lista_completa.csv");
[t1, t2, t3, t3d, t3o, t6].forEach((rows) => rows.forEach(axis));

const full = (rows) => rows.map((r) => ({ id: r.eje_id, passes: r.pasa_regla === "1", reason: r.por_que_no_pasa || "" }));
const top10Csv = (rows) => rows.filter((r) => r.puesto_top10 !== "").sort((a, b) => a.puesto_top10 - b.puesto_top10).map((r) => r.eje_id);
const passing = (list) => list.filter((r) => r.passes).map((r) => r.id);
const mid = t3d.filter((r) => r.seccion.startsWith("20"));
const midIds = mid.map((r) => r.eje_id);

/* Check: with the themes of B187, the cap applied here gives the same top 10 as the CSV. */
const lists = [
  ["p1", passing(full(t1)), RULES.tope_p1, top10Csv(t1)],
  ["gaps", passing(full(t3)), RULES.tope_p3, top10Csv(t3)],
  ["demands 20-49", midIds, RULES.tope_p3, top10Csv(mid)],
];
for (const [name, ids, cap, expected] of lists) {
  if (!same(capped(ids, cap).slice(0, 10), expected)) throw new Error(`The cap does not reproduce the top 10 of B187 (${name}).`);
}
const before = lists.map(([name, ids, cap]) => [name, capped(ids, cap).slice(0, 10)]);

for (const [id, theme] of Object.entries(THEME_CHANGES)) {
  if (!axes[id]) throw new Error(`D-312: axis ${id} is not in the CSV files.`);
  axes[id].theme = theme;
}
for (const [i, [name, ids, cap]] of lists.entries()) {
  const now = capped(ids, cap).slice(0, 10);
  const was = before[i][1];
  console.log(`${name}: in ${now.filter((x) => !was.includes(x)).join(", ") || "-"}; out ${was.filter((x) => !now.includes(x)).join(", ") || "-"}`);
}

const withCap = (rows, cap) => {
  const list = full(rows);
  const kept = capped(passing(list), cap);
  return { top: kept.slice(0, 10), full: list.map((r) => ({ ...r, cappedOut: r.passes && !kept.includes(r.id) })) };
};

const subregionRows = await read("b181", "tab2_antioquia_por_subregion.csv");
const subregions = {};
let subregionMismatches = 0;
for (const r of t2) {
  const row = subregionRows.find((x) => x.eje_id === r.eje_id);
  if (!row) continue;
  if (num(row.con_alguna_subregion) !== num(r.con_mencion_subregional_regla_artefacto)) subregionMismatches++;
  subregions[r.eje_id] = SUBREGIONS.map((name) => [name, num(row[name]) ?? 0]);
}
console.log(`subregions: ${subregionMismatches} axes with a total in B181 different from B187`);

const midKept = capped(midIds, RULES.tope_p3);
const p6 = {};
for (const [label, key] of Object.entries(SECTORS)) {
  const rows = t6.filter((r) => r.sector === label);
  const entry = (r) => ({ id: r.eje_id, withSector: num(r.productos_con_el_sector), withActors: num(r.productos_con_actores), specialization: num(r.especializacion) });
  p6[key] = { top: rows.filter((r) => r.puesto_top10 !== "").map((r) => r.eje_id), full: rows.map(entry) };
}

const AREA_COLUMNS = ["Ciencias Naturales", "Ingeniería y Tecnología", "Ciencias Médicas y de la Salud", "Ciencias Agrícolas", "Ciencias Sociales", "Humanidades"];
for (const r of t5) themes[r.tema] = r.nombre;
const p5 = t5.map((r) => ({
  id: r.tema, name: r.nombre, axes: num(r.ejes), products: num(r.productos), shannon: num(r.shannon), topShare: num(r.peso_area_mayor),
  single: r.tema === "SME", addedByProject: r.tema === "SCT", areas: AREA_COLUMNS.map((a) => [a, num(r[a]) ?? 0]),
}));

const p4Full = t4.map((r) => ({
  id: r.subcampo, field: r.campo, category: r.categoria, products: num(r.productos_2010_2025), fwci: num(r.fwci), passes: r.pasa_regla === "1",
}));
const p4 = { top: t4.filter((r) => r.puesto_top10 !== "").map((r) => r.subcampo), full: p4Full };

/* Graphs: one entry per list that has a graph (the demands have none, D-311 e). */
const links = await b187("grafos_vinculos.csv");
const hidden = await b187("grafos_grupos_no_mostrados.csv");
const GRAPH_KEYS = { 1: "p1", 2: "p2", "3_brechas": "p3", 4: "p4", 5: "p5", "6_government": "p6_government", "6_company": "p6_company", "6_nonprofit": "p6_nonprofit", "6_healthcare": "p6_healthcare" };
const groups = {};
const graphs = {};
for (const [csvKey, key] of Object.entries(GRAPH_KEYS)) {
  const items = hidden.filter((r) => r.pestana === csvKey).map((r) => ({ id: r.item, hidden: num(r.mas_N_todos), total: num(r.grupos_del_item) }));
  const own = links.filter((r) => r.pestana === csvKey);
  own.forEach((r) => { groups[r.group_id] = { name: r.grupo, area: r.area_ocde }; });
  graphs[key] = { items, links: own.map((r) => [r.item, r.group_id, num(r.productos), num(r.con_coautoria_internacional), r.anillo_30pct === "1" ? 1 : 0]) };
}
/* The items of each graph are the ones of its top 10 (the 14 themes in tab 5). */
const expectedItems = {
  p1: withCap(t1, RULES.tope_p1).top, p2: top10Csv(t2), p3: withCap(t3, RULES.tope_p3).top, p4: p4.top, p5: p5.map((r) => r.id),
  ...Object.fromEntries(Object.values(SECTORS).map((s) => [`p6_${s}`, p6[s].top])),
};
for (const [key, ids] of Object.entries(expectedItems)) {
  const have = graphs[key].items.map((i) => i.id);
  if (have.length !== ids.length || ids.some((id) => !have.includes(id))) throw new Error(`The graph ${key} does not have the items of its list.`);
  graphs[key].items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

/*
 * Filters: B187 computed them one option at a time (no combinations) and only the order of the tabs 1, 2, 3 (gaps) and 4, with the
 * themes of before D-312.
 */
const NOTICES = { evidencia_insuficiente: "noEvidence", hay_evidencia_pero_ninguna_brecha: "noGaps" };
const KINDS = { facultad: "unit", subunidad: "subunit", centro: "center" };
const summary = await b187("filtros_resumen.csv");
const filterLists = await b187("filtros_listas_completas.csv");
const TABS = { 1: "p1", 2: "p2", "3_brechas": "p3", 4: "p4" };
const filterResults = { unit: {}, subunit: {}, center: {} };
for (const r of summary) filterResults[KINDS[r.tipo]][r.nombre] = { products: num(r.productos), gapNotice: NOTICES[r.aviso_brechas] || null, p1: [], p2: [], p3: [], p4: [] };
for (const r of [...filterLists].sort((a, b) => a.puesto - b.puesto)) filterResults[KINDS[r.tipo]][r.nombre][TABS[r.pestana]].push(r.item);

const dataset = {
  mock: true,
  source: "[mock] CSV of B187 (30 nov 2026) with the theme changes of D-312; mentions by subregion from B181. Not the contract of the API.",
  rules: RULES,
  meta: { n_ejes: Object.keys(axes).length, n_temas: p5.length, n_fuera_listas: t3o.length },
  themes,
  axes,
  tabs: {
    p1: withCap(t1, RULES.tope_p1),
    p2: { top: top10Csv(t2), full: full(t2).map((r, i) => ({ ...r, mentions: num(t2[i].con_mencion_subregional_regla_artefacto) })), subregions },
    p3: {
      gaps: withCap(t3, RULES.tope_p3),
      demandsMid: { top: midKept.slice(0, 10), full: midIds.map((id) => ({ id, passes: true, reason: "", cappedOut: !midKept.includes(id) })) },
      demandsLow: t3d.filter((r) => r.seccion.startsWith("0")).map((r) => r.eje_id),
    },
    p4,
    p5,
    p6,
  },
  graphs,
  groups,
  filters: filterResults,
};
if (Object.keys(axes).length !== 246) throw new Error(`Expected 246 axes, got ${Object.keys(axes).length}.`);

/* Short name, code and place in the document of each axis. */
const SHORT_NAME_CHANGES = {
  "CON|D-B13": "Inclusión en la CTI de grupos excluidos y con discapacidad",
  "ECA|ECA-02": "Principios y objetivos del Marco UNESCO",
};
const shortNames = new Map((await read("b188", "nombres_cortos_246.csv")).map((r) => [r.eje_id, r.nombre_corto]));
const [header, ...terms] = readSheet(await fs.readFile(workbook), "Tablero 1");
const columnOf = (title) => {
  const found = Object.keys(header).find((k) => header[k].trim() === title);
  if (!found) throw new Error(`The sheet does not have the column «${title}».`);
  return found;
};
const KEY = columnOf("Clave");
const PLACE = columnOf("Meta/Reto/programa/estrategia (2)");
/* The sheet has one row per term: the places of an axis are the same in all of them. */
const places = new Map();
for (const r of terms) {
  if (!r[KEY] || !r[PLACE]) continue;
  if (!places.has(r[KEY])) places.set(r[KEY], new Set());
  places.get(r[KEY]).add(r[PLACE].trim());
}
let withoutPlace = 0;
let severalPlaces = 0;
for (const [id, a] of Object.entries(axes)) {
  const short = SHORT_NAME_CHANGES[id] ?? shortNames.get(id);
  if (!short) throw new Error(`The axis ${id} does not have a short name.`);
  a.code = id.split("|")[1];
  a.shortName = id.startsWith("MIS|") ? `${a.code} · ${short}` : short;
  const own = [...(places.get(id) ?? [])];
  a.location = own.join("; ");
  if (!own.length) withoutPlace++;
  if (own.length > 1) severalPlaces++;
}
console.log(`short names: ${Object.keys(axes).length}; axes without place in the document: ${withoutPlace}; with more than one text: ${severalPlaces}`);

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(dataset), "utf8");
console.log(`written ${path.relative(ROOT, OUT)} (${(await fs.stat(OUT)).size} B); axes ${dataset.meta.n_ejes}; outside the lists ${dataset.meta.n_fuera_listas}`);
