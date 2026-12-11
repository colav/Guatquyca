/*
 * [mock] Stand-in of the `/datos/` endpoints of quyca, written from contract 02 v1.5. Everything comes
 * from the catalog, as in quyca. Synthetic data only. Run it and point the site to it:
 *
 *   node tests/datos/mock-quyca.js            (port 5099, or MOCK_PORT)
 *   $env:API_URL="http://127.0.0.1:5099"
 *
 * - `GET /__log` (not part of quyca) lists the requests received, with their X-Forwarded-For.
 * - MOCK_DESCARGAS_DELAY_MS=10000 delays `/descargas` (F27: a cold quyca takes 10–13 s).
 * - MOCK_EXCLUDE=patentes,fuentes leaves those themes out of the published catalog.
 * - To see an error state, filter by an id: mock-limite, mock-pesada or mock-servidor (in products
 *   also by DOI, 10.0000/mock-limite and so on).
 * - The details carry a source that is not allowed and an `id_parts`: quyca never sends them; they are
 *   here to check that the viewer drops them.
 *
 * As quyca since B10, `/conteos` counts each column with every filter except its own.
 * As since B15, a CSV over 10.000 rows is a large download, up to MOCK_CSV_MAX_ROWS (12.000: products
 * pass it, people do not). It lasts about two seconds, and there is one at a time per visitor.
 */
const http = require("http");
const zlib = require("zlib");
const catalog = require("../../lib/catalog/catalogo_visor_v1.json");

const PORT = Number(process.env.MOCK_PORT) || 5099;
const EXCLUDED = (process.env.MOCK_EXCLUDE || "").split(",").filter(Boolean);
const LOAD = { load_id: "mock-2026-11-20", fecha_corte: "2026-11-20", fecha_publicacion: "2026-12-01T00:00:00Z" };
const LOG = [];
const LARGE_FROM = 10000;
const MAX_CSV = Number(process.env.MOCK_CSV_MAX_ROWS) || 12000;
const BUSY = new Set(); // visitors with a large download in course

const THEMES = catalog.temas.filter((t) => !EXCLUDED.includes(t.id));
const PUBLISHED = { ...catalog, temas: THEMES, proximamente: [...catalog.proximamente] };

const SIZES = { productos: 12500, personas: 11000, afiliaciones: 600, fuentes: 400, proyectos: 900, patentes: 120, topicos: 200, eventos: 300 };
const WORDS = ["Antioquia", "Medellín", "física", "salud", "datos", "agua", "energía", "suelo"];
const OA = ["gold", "green", "hybrid", "bronze", "closed"];
const WORK_TYPES = ["Artículo de revista", "Tesis de pregrado", "Tesis de posgrado", "Libro", "Capítulo de libro", null];
const SOURCES = ["openalex", "scienti", "scholar", "orcid"];
const CHOICES = {
  oa_status: OA,
  sex: ["Femenino", "Masculino", null],
  type: ["education", "group", "faculty", "department"],
  country_code: ["CO", "MX", "BR", "ES"],
  publisher_country_code: ["CO", "US", "GB", "NL"],
  status: ["active", "inactive"],
  scimago_best_quartile: ["Q1", "Q2", "Q3", "Q4", null],
  jurisdiction: ["CO", "US", "WO", "EP"],
  languages: ["es", "en", "pt"],
  state: ["Antioquia", "Bogotá, D.C.", "Valle del Cauca"],
  city: ["Medellín", "Bogotá", "Cali"],
  domain_name: ["[mock] Ciencias físicas", "[mock] Ciencias de la salud", "[mock] Ciencias sociales"],
  field_name: ["[mock] Física", "[mock] Medicina", "[mock] Economía", "[mock] Química"],
  subfield_name: ["[mock] Subcampo A", "[mock] Subcampo B", "[mock] Subcampo C"],
};

const idOf = (themeId, i) => {
  if (themeId === "productos") return i % 2 ? `mock-${i}` : `10.0000/mock.${i}`;
  if (themeId === "topicos") return `T${i}`;
  return `${themeId.slice(0, 3)}-${i}`;
};

/** Value of a column of the catalog for the row `i`, by its name and type. */
function valueOf(theme, column, i) {
  const { col, tipo } = column;
  const year = 2019 + (i % 8);
  if (col === theme.clave) return idOf(theme.id, i);
  if (col === theme.titulo.col && theme.titulo.de === "raiz") {
    return `[mock] ${theme.etiqueta.split(" ")[0]} ${i + 1} ${WORDS[i % WORDS.length]}`;
  }
  if (col === "doi") return i % 2 ? null : `10.0000/mock.${i}`;
  if (col === "affiliation_id") return [idOf("afiliaciones", i % 40), idOf("afiliaciones", (i % 40) + 1)];
  if (col === "primary_topic_id") return idOf("topicos", i % 15);
  if (col === "data_sources") return [...new Set([SOURCES[i % 4], ...(i % 3 ? ["openalex"] : [])])];
  if (col === "oa_status") return i % 11 ? OA[i % OA.length] : null;
  if (col === "is_open_access") return OA[i % OA.length] !== "closed";
  if (col === "is_thesis") return i % 23 === 0;
  if (col === "impactu_type") return WORK_TYPES[i % WORK_TYPES.length];
  if (col === "citations_count_openalex") return (i * 37) % 5000;
  if (col === "author_count") return 1 + (i % 7);
  if (col === "keywords" || col === "abbreviations") return ["mock", `clave ${i % 6}`];
  if (col === "oa_url") return `https://example.org/${i}`;
  if (CHOICES[col]) {
    const value = CHOICES[col][i % CHOICES[col].length];
    return column.origen || tipo === "lista" ? [value] : value;
  }
  if (tipo === "entero") return col.includes("year") ? year : (i * 13) % 900;
  if (tipo === "decimal") return i % 5 ? null : 1500.5;
  if (tipo === "booleano") return i % 3 === 0;
  if (tipo === "fecha") return `${year}-0${1 + (i % 9)}-15`;
  return `[mock] ${column.etiqueta} ${i % 40}`;
}

const DATA = new Map();
/** Rows of a theme, built the first time they are asked. */
function rowsOf(theme) {
  if (!DATA.has(theme.id)) {
    const rows = Array.from({ length: SIZES[theme.id] }, (_, i) => {
      const row = Object.fromEntries(theme.columnas.map((c) => [c.col, valueOf(theme, c, i)]));
      // D-056: quyca brings the institution a faculty, department or group belongs to (not a column of the catalog).
      if (theme.id === "afiliaciones") row.pertenece_a = [].concat(row.type).includes("education") ? null : "[mock] Universidad Mock";
      row.title = theme.titulo.de === "raiz" ? row[theme.titulo.col] : `[mock] ${theme.etiqueta} ${i + 1}`;
      return row;
    });
    DATA.set(theme.id, rows);
  }
  return DATA.get(theme.id);
}

class Rejected extends Error {
  constructor(status, tipo, message, extra = {}, headers = {}) {
    super(message);
    Object.assign(this, { status, tipo, extra, headers });
  }
}

const invalid = (message, extra) => new Rejected(400, "validacion", message, extra);

function forcedErrors(theme, query) {
  // The error is asked with a value of any filter: since catalog 1.9.1 the key is not a filter any more.
  const value = [...query.values()].find((v) => /^mock-(limite|pesada|servidor)$/.test(v)) ?? "";
  if (value === "mock-limite") throw new Rejected(429, "limite", "Demasiadas consultas.", {}, { "Retry-After": "30" });
  if (value === "mock-pesada") throw new Rejected(503, "pesada", "La consulta es demasiado pesada.");
  if (value === "mock-servidor") throw new Rejected(500, "servidor", "Error interno.");
}

/** White list of the catalog (contract 02 §3). `reserved` are the parameters of the endpoint. */
function filterRows(theme, query, reserved) {
  forcedErrors(theme, query);
  const columns = new Map(theme.columnas.map((c) => [c.col, c]));
  let rows = rowsOf(theme);
  for (const key of new Set(query.keys())) {
    if (reserved.includes(key)) continue;
    const [name, op] = key.split("__");
    const column = columns.get(name);
    const values = query.getAll(key);
    const ops = { rango: ["gte", "lte"], contiene: ["contiene"], igual: [undefined], lista: [undefined, "no"] };
    if (op === "dependencias") {
      // D-053 (catalog 1.6): the opt out is read below, with the filter of the column.
      if (!column?.incluir_dependencias || !["true", "false"].includes(values[0])) throw invalid(`Filtro no permitido: ${key}`);
      continue;
    }
    if (!column || !ops[column.filtro]?.includes(op)) throw invalid(`Filtro no permitido: ${key}`);
    if (values.length > 100) throw invalid("Máximo 100 valores por filtro.");
    const asValue = (v) => (["entero", "decimal"].includes(column.tipo) ? Number(v) : v);
    if (op === "no") {
      // D-054 (catalog 1.7): NOT IN, the values of the list that the row has none of.
      rows = rows.filter((r) => ![].concat(r[name]).some((v) => values.includes(String(v))));
    } else if (op === "contiene") {
      const text = values[0].toLowerCase();
      if (text.length < 3 || text.length > 100) throw invalid("Escribe entre 3 y 100 caracteres.");
      rows = rows.filter((r) => String(r[name]).toLowerCase().includes(text));
    } else if (op) {
      const limit = asValue(values[0]);
      rows = rows.filter((r) => r[name] !== null && (op === "gte" ? r[name] >= limit : r[name] <= limit));
    } else {
      // The mock takes the second value of `affiliation_id` as a dependency of the first one.
      const direct = column.incluir_dependencias && query.get(`${name}__dependencias`) === "false";
      // D-058: `__null__` is the empty value.
      const matches = (v) => values.includes(String(v)) || (values.includes("__null__") && (v === null || v === ""));
      rows = rows.filter((r) => (direct ? [].concat(r[name]).slice(0, 1) : [].concat(r[name])).some(matches));
    }
  }
  return rows;
}

function sortRows(theme, rows, sort) {
  if (sort && sort.split(",").length > 3) throw invalid("'sort' admite hasta 3 columnas.");
  const names = new Set(theme.columnas.filter((c) => c.tipo !== "lista" && !c.origen).map((c) => c.col));
  const keys = (sort || theme.orden_defecto).split(",").map((s) => ({ name: s.replace(/^-/, ""), dir: s.startsWith("-") ? -1 : 1 }));
  for (const { name } of keys) if (!names.has(name)) throw invalid(`Orden no permitido: ${name}`);
  return [...rows].sort((a, b) => {
    for (const { name, dir } of keys) {
      if (a[name] < b[name]) return -dir;
      if (a[name] > b[name]) return dir;
    }
    return 0;
  });
}

/** `fields` validated against the catalog; the key and the title always come. */
function columnsOf(theme, query) {
  const shown = theme.columnas.filter((c) => !c.origen);
  const names = query.get("fields")?.split(",") ?? shown.filter((c) => c.visible).map((c) => c.col);
  for (const name of names) {
    if (name !== "title" && !(theme.id === "afiliaciones" && name === "pertenece_a") && !shown.some((c) => c.col === name)) throw invalid(`Columna no permitida: ${name}`);
  }
  return [...new Set([theme.clave, "title", ...names])];
}

const pick = (row, names) => Object.fromEntries(names.map((n) => [n, row[n]]));

function list(theme, query) {
  const page = Number(query.get("page") ?? 1);
  const max = Number(query.get("max") ?? 10);
  if (!Number.isInteger(page) || page < 1 || ![10, 20, 50, 100].includes(max)) throw invalid("page o max no válidos.");
  if ((page - 1) * max > 100000) throw invalid("Afina los filtros para ver más resultados.");
  const names = columnsOf(theme, query);
  const rows = sortRows(theme, filterRows(theme, query, ["page", "max", "sort", "fields"]), query.get("sort"));
  const data = rows.slice((page - 1) * max, page * max).map((r) => pick(r, names));
  return { data, meta: { count: rows.length, page, max, load_id: LOAD.load_id } };
}

function counts(theme, query) {
  const by = (query.get("by") ?? "").split(",").filter(Boolean);
  if (!by.length || by.length > 6) throw invalid("'by' admite de 1 a 6 columnas.");
  for (const col of by) {
    if (!theme.columnas.find((c) => c.col === col)?.facetas) throw invalid(`No se puede contar por ${col}.`);
  }
  const facets = Object.fromEntries(
    by.map((col) => {
      const rows = filterRows(theme, query, ["by", col, `${col}__gte`, `${col}__lte`]);
      const groups = new Map();
      for (const row of rows) {
        for (const value of new Set([].concat(row[col]))) groups.set(value, (groups.get(value) ?? 0) + 1);
      }
      const all = [...groups].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
      return [col, { groups: all.slice(0, 1000), truncado: all.length > 1000 }];
    }),
  );
  return by.length === 1 ? { by: by[0], ...facets[by[0]] } : { facetas: facets };
}

let SUGGEST_429 = 0; // the first `mock-429` is answered with 429, the next ones normally
const SUGGEST_LOG = [];

/** `/sugerir` (contract 02 rule 27): the options of a selector by text and variant, or the names of some IDs. */
function suggest(theme, query) {
  const selector = THEMES.flatMap((t) => t.columnas).find((c) => c.selector?.tema === theme.id)?.selector;
  if (!selector) throw invalid("Este tema no es destino de ningún selector.");
  const ids = (query.get("ids") ?? "").split(",").filter(Boolean);
  const text = (query.get("q") ?? "").trim();
  SUGGEST_LOG.push(text || `ids:${ids.length}`);
  let rows;
  if (ids.length) {
    if (ids.length > 100) throw invalid("'ids' admite hasta 100 valores.");
    rows = rowsOf(theme).filter((r) => ids.includes(String(r[theme.clave])));
    // B28: each row tells the variant it belongs to.
    const has = (r, types) => [].concat(r.type).some((v) => types.includes(v));
    const variantOf = (r) => Math.max(0, (selector.variantes ?? []).findIndex((v) => (!v.filtros?.type || has(r, v.filtros.type)) && (!v.filtros_no?.type || !has(r, v.filtros_no.type))));
    return { data: rows.map((r) => ({ id: r[theme.clave], etiqueta: r.title, name: r.title, ...(selector.variantes?.length && { variante: variantOf(r) }), ...(r.pertenece_a !== undefined && { pertenece_a: r.pertenece_a }), products_count: r.products_count })) };
  } else {
    if (text.length < 3 || text.length > 100) throw invalid("'q' debe tener de 3 a 100 caracteres.");
    if (text === "mock-429" && SUGGEST_429++ === 0) throw new Rejected(429, "limite", "Demasiadas consultas.", {}, { "Retry-After": "1" });
    if (text === "mock-400") throw invalid("El texto tiene caracteres que no se pueden buscar.");
    if (text === "mock-500") throw new Rejected(500, "servidor", "Error interno.");
    // As quyca: `variante` only where the selector has variants.
    if (query.has("variante") && !selector.variantes?.length) throw invalid("'variante' no es válida.");
    const variant = (selector.variantes ?? [{}])[Number(query.get("variante") ?? 0)];
    if (!variant) throw invalid("'variante' no es válida.");
    const has = (r, types) => [].concat(r.type).some((v) => types.includes(v));
    rows = rowsOf(theme)
      .filter((r) => String(r.title).toLowerCase().includes(text.toLowerCase()))
      .filter((r) => !variant.filtros?.type || has(r, variant.filtros.type))
      .filter((r) => !variant.filtros_no?.type || !has(r, variant.filtros_no.type))
      .slice(0, 20);
  }
  return { data: rows.map((r) => ({ id: r[theme.clave], etiqueta: r.title, name: r.title, ...(r.pertenece_a !== undefined && { pertenece_a: r.pertenece_a }), products_count: r.products_count })) };
}

const MAX_CSV_CHILD = Number(process.env.MOCK_CSV_MAX_ROWS_CHILD) || 30000; // as DATOS_CSV_MAX_ROWS_HIJAS
const MAX_BYTES = 300e6;
const CHILDREN = { work_author_affiliations: 3 }; // rows per record, 2 in the others
const RESERVED_CSV = ["sort", "fields", "tabla", "sep"];

/** Table of the detail to download, if `tabla` is asked; it must be `descargable`. */
function relatedSection(theme, query) {
  const name = query.get("tabla");
  if (!name) return null;
  const section = theme.detalle.find((s) => s.tabla === name && s.descargable);
  if (!section) throw invalid("Esa tabla no se puede descargar.");
  return section;
}

/** Rows of the file asked: the ones of the theme, or the children of the records that pass the filters. */
function fileRows(theme, query) {
  const section = relatedSection(theme, query);
  const parents = filterRows(theme, query, RESERVED_CSV);
  if (!section) {
    const names = columnsOf(theme, query);
    return { names, rows: sortRows(theme, parents, query.get("sort")), max: MAX_CSV, section };
  }
  const columns = [...section.columnas, ...(section.enlazar?.columnas ?? [])];
  const names = [section.por, ...columns.map((c) => c.col)];
  const per = CHILDREN[section.tabla] ?? 2;
  const rows = parents.flatMap((parent, n) =>
    Array.from({ length: per }, (_, i) => ({
      [section.por]: parent[theme.clave],
      ...Object.fromEntries(columns.map((c) => [c.col, childValue(theme, section, c, n, i)])),
    })),
  );
  return { names, rows, max: MAX_CSV_CHILD, section };
}

function csv(theme, query) {
  const { names, rows, max, section } = fileRows(theme, query);
  if (rows.length > max) throw invalid(`La descarga admite hasta ${max} filas y estos filtros dan ${rows.length}.`, { total: rows.length, max });
  const delimiter = query.get("sep") === "punto_y_coma" ? ";" : ",";
  const cell = (v) => (v === null || v === undefined ? "" : `"${[].concat(v).join("; ").replace(/"/g, '""')}"`);
  const text = [names.join(delimiter), ...rows.map((r) => names.map((n) => cell(r[n])).join(delimiter))].join("\r\n");
  const parts = [...query].filter(([k]) => !RESERVED_CSV.includes(k)).map(([k, v]) => `${k.replace("__", "-")}-${v}`);
  const summary = parts.join("_").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 80) || "sin-filtros";
  const table = section ? `${section.tabla}_` : "";
  // As quyca since B16: the file starts with the BOM, so that Excel reads the accents.
  return { text: `\uFEFF${text}`, rows: rows.length, filename: `impactu_${theme.id}_${table}${summary}_${LOAD.fecha_corte}.csv` };
}

function estimate(theme, query) {
  const { rows, max } = fileRows(theme, query);
  const total = rows.length;
  return { total, max, grande: total > LARGE_FROM, bytes_estimados: total * (query.get("tabla") ? 100 : 160), max_bytes: MAX_BYTES };
}
/** `/descargas` (contract 02 rule 32): the files of a view with their URLs. The mock does not split in parts by year. */
function downloads(theme, query) {
  const base = `http://127.0.0.1:${PORT}/datos/${theme.id}/csv`;
  const withQuery = (extra) => {
    const q = new URLSearchParams(query);
    q.delete("sort");
    q.delete("tablas");
    for (const [k, v] of Object.entries(extra)) q.set(k, v);
    const text = q.toString();
    return text ? `${base}?${text}` : base;
  };
  const files = [{ tabla: theme.tabla, etiqueta: theme.etiqueta, clave_padre: null }].concat(
    theme.detalle.filter((section) => section.descargable).map(({ tabla, etiqueta }) => ({ tabla, etiqueta, clave_padre: theme.clave })),
  );
  const chosen = (query.get("tablas") ?? "").split(",").filter(Boolean);
  const archivos = files.filter((file) => !chosen.length || chosen.includes(file.tabla)).map((file) => {
    const own = file.tabla === theme.tabla;
    const q = new URLSearchParams(query);
    q.delete("tablas");
    if (!own) q.set("tabla", file.tabla);
    const { total } = estimate(theme, q);
    const extra = own ? {} : { tabla: file.tabla };
    const bytes = total * (own ? 160 : 100);
    return {
      ...file,
      columnas: [],
      filas: total,
      bytes_estimados: bytes,
      partes: [{ desde: null, hasta: null, filas: total, bytes_estimados: bytes, url_csv: withQuery(extra), url_csv_excel: withQuery({ ...extra, sep: "punto_y_coma" }) }],
    };
  });
  const relaciones = files.slice(1).map((file) => ({ desde: `${file.tabla}.${theme.clave}`, hacia: `${theme.id}.${theme.clave}`, cardinalidad: "muchos-a-uno" }));
  return {
    tema: theme.id,
    ...LOAD,
    licencia: "CC BY 4.0",
    filtros: Object.fromEntries([...query.keys()].filter((k) => !["fields", "sort", "page", "max", "tablas"].includes(k)).map((k) => [k, query.getAll(k)])),
    archivos,
    relaciones,
    power_query: `// [mock] script de Power Query de ${theme.id}`,
    python: `# [mock] script de Python de ${theme.id}`,
  };
}

function sendCsv(request, response, theme, query) {
  const { text, rows, filename } = csv(theme, query);
  const visitor = request.headers["x-forwarded-for"] ?? "";
  const large = rows > LARGE_FROM;
  // Files of related tables ask to retry soon, so that the tests do not wait a minute.
  if (large && BUSY.has(visitor)) throw new Rejected(429, "limite", "Descargas en curso.", {}, { "Retry-After": query.get("tabla") ? "2" : "60" });
  const gzip = /\bgzip\b/.test(request.headers["accept-encoding"] ?? "");
  const body = gzip ? zlib.gzipSync(text) : Buffer.from(text);
  response.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    ...(gzip && { "Content-Encoding": "gzip" }),
  });
  if (!large) return response.end(body);
  BUSY.add(visitor);
  const size = Math.ceil(body.length / 20);
  let sent = 0;
  const timer = setInterval(() => {
    response.write(body.subarray(sent, (sent += size)));
    if (sent >= body.length) response.end();
  }, query.get("tabla") ? 300 : 100); // a large related file lasts six seconds: long enough to overlap the next one
  response.on("close", () => {
    clearInterval(timer);
    BUSY.delete(visitor);
  });
}

/** Value of a column of a detail section, for the element `n` and the row `i`. */
function childValue(theme, section, column, n, i) {
  const { col, tipo } = column;
  if (col === "position" && tipo === "entero") return i + 1;
  if (col === "abstract") return `[mock] Resumen ${n + 1}. `.repeat(8).trim();
  if (col === "lang") return i ? "en" : "es";
  if (col === "source") return section.fuentes_permitidas?.[i % section.fuentes_permitidas.length] ?? SOURCES[i % 4];
  if (col === "person_id") return idOf("personas", (n + i) % 50);
  if (col === "affiliation_id" || col === "group_id" || col === "related_id") return idOf("afiliaciones", (n + i) % 40);
  if (col === "topic_id") return idOf("topicos", (n + i) % 15);
  if (col === "url") return `https://example.org/${theme.id}/${n}/${i}`;
  if (col === "score") return 0.9321;
  if (col === "is_primary") return i === 0;
  if (tipo === "fecha") return `202${i % 6}-03-01`;
  if (tipo === "entero") return null;
  return `[mock] ${column.etiqueta} ${i + 1}`;
}

function detail(theme, id) {
  const rows = rowsOf(theme);
  const n = rows.findIndex((r) => r[theme.clave] === id);
  if (n === -1) throw new Rejected(404, "validacion", "No existe un elemento con ese id.");
  const detalle = Object.fromEntries(
    theme.detalle.map((section) => {
      const columns = [...section.columnas, ...(section.enlazar?.columnas ?? [])];
      const abstract = section.columnas.some((c) => c.col === "abstract");
      let size = abstract ? 1 : section.max_filas ? section.max_filas + 5 : 2;
      if (abstract && n % 7 === 3) size = 0;
      const children = Array.from({ length: size }, (_, i) =>
        Object.fromEntries(columns.map((c) => [c.col, childValue(theme, section, c, n, i)])),
      );
      if (section.max_filas) children.length = section.max_filas;
      if (section.fuentes_permitidas) {
        children.push({ source: "fuente-no-permitida", id: "0000000000", id_parts: { x: "y" } });
      }
      return [section.tabla, children];
    }),
  );
  const names = theme.columnas.filter((c) => !c.origen).map((c) => c.col);
  return { data: pick(rows[n], [...names, "title"]), detalle, meta: { load_id: LOAD.load_id } };
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  const send = (status, body, headers = {}) => {
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
    response.end(JSON.stringify(body));
  };

  if (url.pathname === "/__log") return send(200, LOG);
  LOG.push({ path: url.pathname, query: url.search, forwardedFor: request.headers["x-forwarded-for"] ?? null });

  try {
    const [root, head, tail, ...rest] = url.pathname.replace(/\/csv\/estimar$/, "/estimar").split("/").slice(1);
    const missing = () => send(404, { error: "No existe.", tipo: "validacion" });
    if (request.method !== "GET" || root !== "datos" || rest.length) return missing();
    if (head === "version" && !tail) return send(200, LOAD);
    if (head === "catalogo" && !tail) return send(200, PUBLISHED);
    if (head === "_sugerencias" && !tail) return send(200, { log: SUGGEST_LOG }); // for the tests: what was asked
    const theme = THEMES.find((t) => t.id === head);
    if (!theme) throw invalid("Tema no permitido.");
    if (!tail) return send(200, list(theme, url.searchParams));
    if (tail === "detalle") return send(200, detail(theme, url.searchParams.get("id")));
    if (tail === "sugerir") return send(200, suggest(theme, url.searchParams));
    if (tail === "conteos") return send(200, counts(theme, url.searchParams));
    if (tail === "descargas") return setTimeout(() => send(200, downloads(theme, url.searchParams)), Number(process.env.MOCK_DESCARGAS_DELAY_MS) || 0);
    if (tail === "estimar") return send(200, estimate(theme, url.searchParams));
    if (tail === "csv") return sendCsv(request, response, theme, url.searchParams);
    return missing();
  } catch (error) {
    if (error instanceof Rejected) {
      return send(error.status, { error: error.message, tipo: error.tipo, ...error.extra }, error.headers);
    }
    console.error(error);
    return send(500, { error: "Error del simulador.", tipo: "servidor" });
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`[mock] quyca /datos/ on http://127.0.0.1:${PORT}`));
