/*
 * F4: adapter and catalog of the open data viewer. No server and no network: `fetch` is replaced.
 */
import { test, expect } from "@playwright/test";
import http from "node:http";
import { gzipSync } from "node:zlib";

import {
  DataError,
  MAX_OFFSET,
  buildQuery,
  countBy,
  describeError,
  estimateCsv,
  getCatalog,
  getDetail,
  getOptions,
  getVersion,
  listRows,
  openCsv,
  reachableRows,
  toPaging,
  visitorIp,
} from "../../lib/apis/datos.api";
import {
  detailSection,
  facetBatches,
  getTheme,
  getThemes,
  listColumns,
  optionSources,
  parseFilters,
  relatedTables,
  pickFields,
  parseSort,
  pruneTheme,
  publishedThemes,
  requestedFields,
  selectedColumns,
  titleLabel,
} from "../../lib/catalog/catalog";
import catalog from "../../lib/catalog/catalogo_visor_v1.json";
import { dictionaryRows } from "../../lib/catalog/dictionary";
import { RELATE_COMMENT, attributionText, dictionaryCsv } from "../../lib/catalog/dictionaryFile";
import { selectorOption, suggestVariant, variantsOf } from "../../lib/catalog/selector";
import { joinValues, splitValues } from "../../lib/catalog/values";

const works = getTheme("productos");
const people = getTheme("personas");
const affiliations = getTheme("afiliaciones");

const originalFetch = global.fetch;
const originalApi = process.env.API_URL;
test.beforeEach(() => {
  process.env.API_URL = "http://quyca.test";
});
test.afterEach(() => {
  global.fetch = originalFetch;
  process.env.API_URL = originalApi;
});

const answer = (status, body, headers = {}) => async () => new Response(JSON.stringify(body), { status, headers });

/** Replaces `fetch` and keeps the URL that was asked. */
function spy(body) {
  const asked = {};
  global.fetch = async (url, options) => {
    asked.url = new URL(url);
    asked.options = options;
    return new Response(JSON.stringify(body));
  };
  return asked;
}

test("page and max are normalized, and the offset stops at 100.000", () => {
  expect(toPaging("3", "50")).toEqual({ page: 3, max: 50, beyondCap: false });
  expect(toPaging("-2", "37")).toEqual({ page: 1, max: 10, beyondCap: false });
  expect(MAX_OFFSET).toBe(100000);
  expect(toPaging(1001, 100).beyondCap).toBe(false);
  expect(toPaging(1002, 100).beyondCap).toBe(true);
  expect(reachableRows(3184119, 100)).toBe(100100);
  expect(reachableRows(25, 10)).toBe(25);
});

test("a list repeats the parameter and empty values are left out", () => {
  expect(buildQuery({ oa_status: ["gold", "green"], sort: undefined, page: 1 })).toBe("oa_status=gold&oa_status=green&page=1");
});

test("listRows asks /datos/<theme> with page, max, fields and filters", async () => {
  const body = { data: [], meta: { count: 7, page: 2, max: 20, load_id: "x" } };
  const asked = spy(body);
  const result = await listRows("personas", { filtros: { full_name__contiene: "ana" }, fields: ["person_id"], page: 2, max: 20 });
  expect(result).toEqual(body);
  expect(asked.url.origin + asked.url.pathname).toBe("http://quyca.test/datos/personas");
  expect(Object.fromEntries(asked.url.searchParams)).toEqual({
    full_name__contiene: "ana",
    fields: "person_id",
    page: "2",
    max: "20",
  });
});

test("countBy asks several columns in one call and reads both shapes", async () => {
  const facet = { groups: [{ value: "openalex", count: 3 }], truncado: false };
  const asked = spy({ facetas: { sex: facet, data_sources: facet } });
  expect(await countBy("personas", ["sex", "data_sources"])).toEqual({ sex: facet, data_sources: facet });
  expect(asked.url.pathname).toBe("/datos/personas/conteos");
  expect(asked.url.searchParams.get("by")).toBe("sex,data_sources");

  spy({ by: "sex", ...facet });
  expect(await countBy("personas", ["sex"])).toEqual({ sex: facet });
});

test("the id of a detail travels as a parameter", async () => {
  const asked = spy({ data: {}, detalle: {} });
  await getDetail("productos", "10.5281/zenodo.1?x#y&z=1");
  expect(asked.url.pathname).toBe("/datos/productos/detalle");
  expect([...asked.url.searchParams]).toEqual([["id", "10.5281/zenodo.1?x#y&z=1"]]);
});

test("every request for data carries the IP of the visitor and is not cached", async () => {
  const asked = spy({});
  const visitor = "203.0.113.7";
  for (const call of [
    () => listRows("productos", { visitor }),
    () => countBy("productos", ["oa_status"], {}, { visitor }),
    () => getDetail("productos", "a", { visitor }),
    () => estimateCsv("productos", { visitor }),
  ]) {
    await call();
    expect(asked.options.headers).toEqual({ "X-Forwarded-For": visitor });
    expect(asked.options.cache).toBe("no-store");
    expect(asked.options.next).toBeUndefined();
  }
});

test("version and catalog are cached 5 minutes and shared: no IP", async () => {
  const asked = spy({});
  for (const call of [getVersion, getCatalog]) {
    await call();
    expect(asked.url.pathname).toMatch(/^\/datos\/(version|catalogo)$/);
    expect(asked.options.next).toEqual({ revalidate: 300 });
    expect(asked.options.headers).toBeUndefined();
  }
});

test("the IP of the visitor is the chain of X-Forwarded-For, or X-Real-IP", () => {
  expect(visitorIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.2" }))).toBe("203.0.113.7, 10.0.0.2");
  expect(visitorIp(new Headers({ "x-real-ip": "203.0.113.8" }))).toBe("203.0.113.8");
  expect(visitorIp(new Headers())).toBeUndefined();
});

for (const [status, tipo] of [[400, "validacion"], [429, "limite"], [503, "pesada"], [500, "servidor"]]) {
  test(`an answer with tipo ${tipo} is an error of that type`, async () => {
    global.fetch = answer(status, { error: "detalle", tipo, total: 12500 }, { "retry-after": "30" });
    const error = await listRows("productos").catch((e) => e);
    expect(error).toBeInstanceOf(DataError);
    expect(describeError(error)).toEqual({ type: tipo, status, message: "detalle", retryAfter: 30, total: 12500, max: null });
  });
}

test("an answer without tipo is a server error, except a 429; no answer is a network error", async () => {
  global.fetch = async () => new Response("<html>Not found</html>", { status: 404 });
  expect(await listRows("productos").catch((e) => e)).toMatchObject({ type: "servidor", status: 404 });
  global.fetch = async () => new Response("", { status: 429 });
  expect(await listRows("productos").catch((e) => e)).toMatchObject({ type: "limite" });
  global.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  expect(await listRows("productos").catch((e) => e)).toMatchObject({ type: "red" });
});

/** A quyca of one handler, for the CSV, which does not go through `fetch`. */
async function withServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.API_URL = `http://127.0.0.1:${server.address().port}`;
  try {
    await run();
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("the CSV passes compressed and untouched, with the IP of the visitor", async () => {
  const packed = gzipSync("a,b\n1,ñandú\n");
  let asked;
  await withServer(
    (request, response) => {
      asked = request;
      response.writeHead(200, { "Content-Encoding": "gzip", "Content-Disposition": 'attachment; filename="x.csv"' });
      response.end(packed);
    },
    async () => {
      const file = await openCsv("productos", { filtros: { state: ["Bogotá, D.C."] }, visitor: "203.0.113.7", gzip: true });
      expect(Buffer.from(await file.arrayBuffer()).equals(packed)).toBe(true);
      expect(file.headers.get("content-encoding")).toBe("gzip");
      expect(file.headers.get("content-disposition")).toContain("x.csv");
      expect(asked.headers["x-forwarded-for"]).toBe("203.0.113.7");
      expect(asked.headers["accept-encoding"]).toBe("gzip");
      expect(new URL(asked.url, "http://x").searchParams.getAll("state")).toEqual(["Bogotá, D.C."]);
      await (await openCsv("productos")).arrayBuffer();
      expect(asked.headers["accept-encoding"]).toBe("identity");
    },
  );
});

test("the CSV is relayed as it arrives, and leaving it closes the one of quyca", async () => {
  let closed;
  const left = new Promise((resolve) => (closed = resolve));
  await withServer(
    (request, response) => {
      response.on("close", closed);
      response.writeHead(200);
      response.write("first part\n"); // and never ends
    },
    async () => {
      const reader = (await openCsv("productos")).body.getReader();
      expect(Buffer.from((await reader.read()).value).toString()).toBe("first part\n");
      await reader.cancel();
      await left;
    },
  );
});

test("a cut in the middle of the CSV is an error, not a shorter file", async () => {
  await withServer(
    (request, response) => {
      response.writeHead(200);
      response.write("a,b\n", () => setTimeout(() => response.destroy(), 50));
    },
    async () => {
      const file = await openCsv("productos");
      await expect(file.text()).rejects.toThrow();
    },
  );
});

test("a rejected CSV is a typed error, and no answer a network error", async () => {
  await withServer(
    (request, response) => {
      response.writeHead(429, { "Retry-After": "60" });
      response.end(JSON.stringify({ error: "ocupado", tipo: "limite" }));
    },
    async () => {
      expect(await openCsv("productos").catch((e) => e)).toMatchObject({ type: "limite", status: 429, retryAfter: 60 });
    },
  );
  process.env.API_URL = "http://127.0.0.1:1";
  expect(await openCsv("productos").catch((e) => e)).toMatchObject({ type: "red" });
});

test("the catalog 1.12.2 has eight themes, each with its title", () => {
  expect(catalog.version).toBe("1.12.2");
  expect(getThemes().map((t) => t.id)).toEqual(["productos", "personas", "afiliaciones", "fuentes", "proyectos", "patentes", "topicos", "eventos"]);
  expect(getThemes().map(titleLabel)).toEqual(["Título", "Nombre", "Nombre", "Nombre", "Título", "Título", "Tópico", "Título"]);
});

test("the title column and the columns of a child table are not table columns", () => {
  const shown = listColumns(affiliations).map((c) => c.col);
  expect(shown).not.toContain("name");
  expect(shown).not.toContain("type");
  expect(shown).not.toContain("country_code");
  expect(requestedFields(affiliations, selectedColumns(affiliations, "name,type,status"))).toEqual(["affiliation_id", "status"]);
});

test("the related tables are the ones of the detail that the catalog lets download, if quyca agrees", () => {
  expect(relatedTables(works).map((t) => t.tabla)).toEqual(["work_titles", "work_authors", "work_author_affiliations", "work_types", "work_topics", "work_external_ids"]);
  const served = { ...works, detalle: works.detalle.map((s) => ({ ...s, descargable: s.tabla === "work_authors" })) };
  expect(relatedTables(pruneTheme(works, served).theme).map((t) => t.tabla)).toEqual(["work_authors"]);
});

test("a table or a separator reaches quyca only as the contract names them", async () => {
  const asked = spy({ total: 1, max: 2, grande: false, bytes_estimados: 3, max_bytes: 4 });
  await estimateCsv("productos", { filtros: { year_published__gte: "2023" }, tabla: "work_authors", sep: "punto_y_coma" });
  expect(Object.fromEntries(asked.url.searchParams)).toEqual({ year_published__gte: "2023", tabla: "work_authors", sep: "punto_y_coma" });
  await estimateCsv("productos", {});
  expect([...asked.url.searchParams]).toEqual([]);
});

test("the dictionary names every file, relates the keys and starts with the license", () => {
  const rows = dictionaryRows(getThemes());
  const find = (file, col) => rows.find((r) => r[0] === file && r[1] === col);
  expect(find("productos", "work_id")[5]).toBe("productos.work_id");
  expect(find("productos", "title")).toBeTruthy();
  expect(find("work_authors", "work_id")[5]).toBe("productos.work_id");
  expect(find("work_authors", "person_id")[5]).toBe("personas.person_id");
  expect(find("work_topics", "topic_id")[5]).toBe("topicos.topic_id");
  expect(find("work_topics", "name")).toBeTruthy(); // brought from the linked table
  expect(find("productos", "primary_topic_id")[5]).toBe("topicos.topic_id");
  // Nothing of a child table as a column of the theme, and each row has the six fields.
  expect(find("productos", "state")).toBeUndefined();
  expect(rows.every((r) => r.length === 6)).toBe(true);
  const files = new Set(rows.map((r) => r[0]));
  for (const theme of getThemes()) {
    expect(files.has(theme.id)).toBe(true);
    for (const t of relatedTables(theme)) expect(files.has(t.tabla)).toBe(true);
  }

  const text = dictionaryCsv([["a,b", "x", "Y", "texto", "dice \"hola\"", ""]], { comments: ["Licencia, CC BY", RELATE_COMMENT], delimiter: ";" });
  const lines = text.split("\r\n");
  expect(lines[0]).toBe("\"# Licencia, CC BY\"");
  expect(lines[1].startsWith("\"# Cómo relacionar")).toBe(true);
  expect(lines[2]).toBe("archivo;columna;etiqueta;tipo;descripcion;relacion");
  expect(lines[3]).toBe("a,b;x;Y;texto;\"dice \"\"hola\"\"\";");
  expect(attributionText({ atribucion: "Datos, versión de los datos {fecha_corte}" }, "2026-11-20")).toBe("Datos, versión de los datos 2026-11-20.");
});

test("a value with a comma travels whole in a list of the URL", () => {
  const values = ["Bogotá, D.C.", "Antioquia"];
  expect(splitValues(joinValues(values))).toEqual(values);
  expect(splitValues("gold, green")).toEqual(["gold", "green"]);
  expect(parseFilters({ state: joinValues(values) }, works).filtros).toEqual({ state: values });
});

test("the places take their values from affiliations: one shared call, for Colombia", async () => {
  expect(optionSources(works)).toEqual([
    { tema: "afiliaciones", columns: [{ col: "state", from: "state" }, { col: "city", from: "city" }] },
  ]);
  expect(optionSources(affiliations)).toEqual([]);
  const facet = { groups: [], truncado: false };
  const asked = spy({ facetas: { state: facet, city: facet } });
  expect(await getOptions("afiliaciones", ["state", "city"])).toEqual({ state: facet, city: facet });
  expect(asked.url.pathname).toBe("/datos/afiliaciones/conteos");
  expect(Object.fromEntries(asked.url.searchParams)).toEqual({ country_code: "CO", by: "state,city" });
  expect(asked.options.next).toEqual({ revalidate: 300 });
  expect(asked.options.headers).toBeUndefined();
});

test("with every column chosen, or only the key, `fields` are columns of the catalog", () => {
  for (const theme of getThemes()) {
    const every = listColumns(theme).map((c) => c.col);
    const all = selectedColumns(theme, every.join(","));
    expect(all.map((c) => c.col)).toEqual(every);
    expect(requestedFields(theme, all).every((name) => theme.columnas.some((c) => c.col === name))).toBe(true);
    const key = selectedColumns(theme, theme.clave);
    expect(key.map((c) => c.col)).toEqual([theme.clave]);
    expect(requestedFields(theme, key)).toEqual([theme.clave]);
  }
});

test("only the filters of the catalog reach quyca", () => {
  const { filtros, invalid } = parseFilters(
    { year_published__gte: "2024", oa_status: "gold,green", doi: "https://doi.org/10.1/x", source_name: "x", apc_list_value: "1", page: "2" },
    works,
  );
  // D-057: the DOI is no longer a filter, so it does not travel.
  expect(filtros).toEqual({ year_published__gte: "2024", oa_status: ["gold", "green"] });
  expect(invalid).toEqual([]);
  expect(parseFilters({ type: "group", abbreviations: "x" }, affiliations).filtros).toEqual({ type: ["group"] });
  expect(parseFilters({ affiliation_id: "x" }, people).filtros).toEqual({ affiliation_id: ["x"] });
});

test("«contiene» needs between 3 and 100 characters", () => {
  expect(parseFilters({ full_name__contiene: " Ana " }, people).filtros).toEqual({ full_name__contiene: "Ana" });
  for (const text of ["an", "a".repeat(101)]) {
    const { filtros, invalid } = parseFilters({ full_name__contiene: text }, people);
    expect(filtros).toEqual({});
    expect(invalid).toHaveLength(1);
  }
  expect(parseFilters({ full_name: "Ana" }, people).filtros).toEqual({});
});

test("an invalid value or too many values are reported and not sent", () => {
  const { filtros, invalid } = parseFilters(
    { year_published__gte: "abc", oa_status: Array.from({ length: 101 }, (_, i) => `v${i}`) },
    works,
  );
  expect(filtros).toEqual({});
  expect(invalid).toHaveLength(2);
});

test("the facets of a theme go in one call, filtered or not", () => {
  expect(facetBatches(works)).toEqual([["year_published", "impactu_type", "oa_status", "data_sources"]]);
  for (const theme of getThemes()) expect(facetBatches(theme).length).toBeLessThanOrEqual(1);
});

test("the columns and fields are always a subset of the catalog", () => {
  expect(selectedColumns(works, "doi,no_esta_en_el_catalogo").map((c) => c.col)).toEqual(["doi"]);
  expect(selectedColumns(works, "nada").every((c) => c.visible)).toBe(true);
  expect(pickFields({ doi: "a", secreto: "b" }, ["doi", "title"])).toEqual({ doi: "a" });
});

test("a detail section keeps allowed sources, catalog columns and max_filas", () => {
  const ids = people.detalle.find((d) => d.tabla === "person_external_ids");
  const section = detailSection(ids, [
    { source: "orcid", id: "1", id_parts: {} },
    { source: "cedula", id: "2" },
  ]);
  expect(section.rows).toEqual([{ source: "orcid", id: "1" }]);

  const rankings = getTheme("fuentes").detalle.find((d) => d.tabla === "source_rankings");
  const rows = Array.from({ length: 60 }, () => ({ source: "scimago", rank: "Q1" }));
  expect(detailSection(rankings, rows).rows).toHaveLength(50);

  const groups = getTheme("proyectos").detalle.find((d) => d.tabla === "project_groups");
  expect(detailSection(groups, [{ group_id: "g", name: "G" }]).columns.map((c) => c.col)).toEqual(["name", "group_id"]);
});

test("what the catalog of quyca does not have is hidden, and nothing is added", () => {
  const served = {
    columnas: [{ col: "person_id" }, { col: "full_name" }, { col: "nueva" }],
    detalle: [
      { tabla: "person_external_ids", columnas: [{ col: "source" }], fuentes_permitidas: ["orcid", "cedula"] },
    ],
  };
  const { theme, warnings } = pruneTheme(people, served);
  expect(theme.columnas.map((c) => c.col)).toEqual(["person_id", "full_name"]);
  expect(theme.detalle).toHaveLength(1);
  expect(theme.detalle[0].columnas.map((c) => c.col)).toEqual(["source"]);
  expect(theme.detalle[0].fuentes_permitidas).toEqual(["orcid"]);
  expect(warnings.length).toBeGreaterThan(0);
});

test("a theme that quyca leaves out is shown as coming soon", () => {
  const served = { temas: catalog.temas.filter((t) => t.id !== "patentes") };
  const { themes, soon } = publishedThemes(served);
  expect(themes.map((t) => t.id)).not.toContain("patentes");
  expect(soon).toEqual(["Patentes"]);
  expect(publishedThemes(catalog).soon).toEqual([]);
  expect(publishedThemes(null).themes).toHaveLength(8);
});

test("D-053: only the opt out of the dependencies travels, and only for a column that has the switch", () => {
  const theme = catalog.temas.find((t) => t.id === "productos");
  expect(theme.columnas.find((c) => c.col === "affiliation_id").incluir_dependencias.por_defecto).toBe(true);
  const parse = (params) => parseFilters(params, theme).filtros;
  expect(parse({ affiliation_id: "afi-3" })).toEqual({ affiliation_id: ["afi-3"] });
  expect(parse({ affiliation_id: "afi-3", affiliation_id__dependencias: "false" })).toEqual({ affiliation_id: ["afi-3"], affiliation_id__dependencias: "false" });
  expect(parse({ affiliation_id: "afi-3", affiliation_id__dependencias: "true" })).toEqual({ affiliation_id: ["afi-3"] });
  expect(parse({ doi__dependencias: "false" })).toEqual({});
});

test("D-054, D-060: selectors keep several IDs, and the variant is numbered as /sugerir does", () => {
  const theme = catalog.temas.find((t) => t.id === "productos");
  const { selector } = theme.columnas.find((c) => c.col === "affiliation_id");
  expect(parseFilters({ affiliation_id: ["a", "b"] }, theme).filtros.affiliation_id).toEqual(["a", "b"]);
  expect(variantsOf(selector).map((v) => v.etiqueta)).toEqual(["Instituciones", "Facultades (unidades académicas)", "Departamentos (subunidades académicas)", "Grupos de investigación"]);
  const themes = catalog.temas;
  expect([0, 1, 2, 3].map((i) => suggestVariant(themes, selector, i))).toEqual([0, 1, 2, 3]);
  // The groups of Events have a selector of one variant, which is the 3 of Affiliations.
  const events = catalog.temas.find((t) => t.id === "eventos").columnas.find((c) => c.col === "group_id").selector;
  expect(variantsOf(events)).toHaveLength(1);
  expect(suggestVariant(themes, events, 0)).toBe(3);
  const topic = theme.columnas.find((c) => c.col === "primary_topic_id").selector;
  expect(variantsOf(topic)).toHaveLength(1);
  // Topics and sources have no variants: `/sugerir` answers 400 to a `variante` there.
  expect(suggestVariant(themes, topic, 0)).toBeUndefined();
  expect(selectorOption(selector, { affiliation_id: "03bp5hc83", name: "Universidad de Antioquia", products_count: 140310 })).toEqual({
    value: "03bp5hc83",
    label: "Universidad de Antioquia · 140.310 productos",
    name: "Universidad de Antioquia",
  });
});

test("F24: a list is read as one parameter per value (the API) or as one with commas (the old links)", () => {
  const repeated = parseFilters({ oa_status: ["gold", "green"] }, works).filtros;
  const commas = parseFilters({ oa_status: "gold,green" }, works).filtros;
  expect(repeated).toEqual({ oa_status: ["gold", "green"] });
  expect(commas).toEqual(repeated);
  // A single value with a comma written as the viewer does (\\,) stays one value.
  expect(parseFilters({ state: "Bogotá\\, D.C." }, works).filtros.state).toEqual(["Bogotá, D.C."]);
});

test("F20: the option keeps the variant that /sugerir?ids= tells", () => {
  const selector = works.columnas.find((c) => c.col === "affiliation_id").selector;
  expect(selectorOption(selector, { affiliation_id: "a1", name: "Facultad X", variante: 1 }).variant).toBe(1);
  expect(selectorOption(selector, { affiliation_id: "a1", name: "Facultad X" }).variant).toBeUndefined();
});

test("F17 6d: the catalog of quyca decides the facets and filters; a column that it left without them is not asked", () => {
  const theme = catalog.temas.find((t) => t.id === "productos");
  const served = { ...theme, columnas: theme.columnas.map((c) => (c.col === "year_published" ? { ...c, facetas: false } : c.col === "doi" ? { ...c, filtro: "ninguno" } : c)) };
  const { theme: pruned } = pruneTheme(theme, served);
  const by = facetBatches(pruned).flat();
  expect(facetBatches(theme).flat()).toContain("year_published");
  expect(by).not.toContain("year_published");
  expect(pruned.columnas.find((c) => c.col === "doi").filtro).toBe("ninguno");
  // What it still offers is kept.
  expect(by.length).toBe(facetBatches(theme).flat().length - 1);
});

test("D-057 and D-058: the empty value is a filter, the code of the base is kept and the label is read", () => {
  const filtros = parseFilters({ oa_status: "__null__", impactu_type: "__null__", year_published__gte: "2024" }, works).filtros;
  expect(filtros).toEqual({ oa_status: ["__null__"], impactu_type: ["__null__"], year_published__gte: "2024" });
  const oa = works.columnas.find((c) => c.col === "oa_status");
  expect(oa.valores.gold).toBe("Dorado");
  expect(oa.valores.__null__).toBe("Sin información");
  // D-061 (catalog 1.10): «Desconocido» is a label, «Tipo de producto» is a filter with facets and «Es tesis» is not.
  expect(oa.valores.unknown).toBe("Desconocido");
  const type = works.columnas.find((c) => c.col === "impactu_type");
  expect(type).toMatchObject({ etiqueta: "Tipo de producto", filtro: "lista", facetas: true }); // D-065 (1.11): its own column, with facets
  expect(type.opciones_fijas).toBeUndefined(); // D-065: the fixed list is gone, quyca counts them
  expect(type.valores.__null__).toBe("Sin información");
  expect(works.columnas.find((c) => c.col === "is_thesis")).toMatchObject({ filtro: "ninguno", facetas: false });
  const dictionary = dictionaryRows([works]).find((r) => r[1] === "oa_status");
  expect(dictionary[4]).toContain("gold = Dorado");
  expect(dictionary[4]).toContain("vacío = Sin información");
  // No theme filters by the key of the record any more.
  for (const theme of getThemes()) expect(theme.columnas.find((c) => c.col === theme.clave).filtro).toBe("ninguno");
});

test("D-056: an option of affiliation tells the institution it belongs to", () => {
  const { selector } = works.columnas.find((c) => c.col === "affiliation_id");
  expect(selector.mostrar).toContain("pertenece_a");
  const option = selectorOption(selector, { affiliation_id: "03bp5hc83_30", name: "Facultad de Medicina", pertenece_a: "Universidad de Antioquia", products_count: 14913 });
  expect(option.label).toBe("Facultad de Medicina · Universidad de Antioquia · 14.913 productos");
  expect(option.name).toBe("Facultad de Medicina (Universidad de Antioquia)");
  // An institution does not repeat itself.
  expect(selectorOption(selector, { affiliation_id: "a", name: "Universidad de Antioquia", pertenece_a: "Universidad de Antioquia", products_count: 1 }).name).toBe("Universidad de Antioquia");
});

test("D-059: the order of the URL is one column that the catalog marks as ordenable", () => {
  expect(works.columnas.filter((c) => c.ordenable).map((c) => c.col)).toEqual(
    expect.arrayContaining(["year_published", "citations_count_openalex", "oa_status"]),
  );
  expect(parseSort("year_published", works)).toBe("year_published");
  expect(parseSort("-citations_count_openalex", works)).toBe("-citations_count_openalex");
  expect(parseSort("-abstract", works)).toBeUndefined(); // not ordenable
  expect(parseSort("year_published,work_id", works)).toBeUndefined(); // one column
  expect(parseSort("1; drop", works)).toBeUndefined();
  expect(parseSort(undefined, works)).toBeUndefined();
  // Quyca decides: what it does not mark ordenable is not ordered.
  const served = { ...works, columnas: works.columnas.map((c) => (c.col === "year_published" ? { ...c, ordenable: false } : c)) };
  expect(parseSort("year_published", pruneTheme(works, served).theme)).toBeUndefined();
});
