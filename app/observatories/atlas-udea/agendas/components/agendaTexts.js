/**
 * Texts of the board «Agendas y capacidades». Source: `contexto\23_textos_tablero_agendas.md`, version v8 (draft of 1 Dec 2026,
 * pending the review of Luis). They are copied as they are; `{key}` is filled with `fill()` and stays visible when there is no value.
 * The block PROVISIONAL has the texts that the file does not give.
 */

const number = (v) => (typeof v === "number" ? v.toLocaleString("es-CO", { maximumFractionDigits: 2 }) : String(v));

/**
 * @param {string} template - Text with `{key}` or `{rules.key}`.
 * @param {Object} values - `{ rules: {...}, key: value }`.
 * @returns {string}
 */
export function fill(template, values = {}) {
  return template.replace(/\{([a-z0-9_.]+)\}/gi, (token, path) => {
    const value = path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), values);
    return value === undefined || value === null || value === "" ? token : number(value);
  });
}

export const TAB_LABEL = "Agendas y capacidades";
export const TITLE = "Agendas públicas y capacidades de investigación de la UdeA";
export const SUBTITLE =
  "Insumo para el Plan de Desarrollo Institucional 2027–2036. Cruza las demandas de investigación de ocho documentos de política pública, de nivel local, departamental, nacional e internacional, con la producción científica de la Universidad.";
export const HEADLINE = "Con los filtros actuales, los ejes donde más coinciden las agendas públicas y las fortalezas de la UdeA son {eje_1}, {eje_2} y {eje_3}.";
export const HEADLINE_EMPTY = "Con los filtros actuales no hay producción suficiente para identificar coincidencias entre agendas y fortalezas.";

export const FILTER_LABELS = { unit: "Unidad académica", subunit: "Subunidad académica", center: "Centro de investigación" };
export const RESET_LABEL = "Quitar filtros";
export const FILTERS_HELP =
  "Los filtros recalculan todas las pestañas con la producción de la unidad, subunidad o centro elegido. Al filtrar, el mínimo para que un eje entre en las listas baja a {rules.min_productos_filtro} productos y los puntajes se comparan solo entre los ejes de esa selección. La pestaña 4 (subcampos) y la convergencia entre documentos se calculan siempre sobre toda la Universidad.";

export const TABS = [
  {
    key: "p1",
    label: "Agendas × fortalezas",
    title: "Diez ejes donde coinciden las agendas y las fortalezas de la UdeA",
    description:
      "Ejes temáticos de los documentos de política en los que la UdeA tiene masa crítica, tópicos en categoría líder o consolidado frente a la institución colombiana de referencia, impacto normalizado y una demanda que se repite en varios documentos. Como máximo {rules.tope_p1} ejes por tema transversal, para que un mismo asunto no ocupe toda la lista.",
  },
  {
    key: "p2",
    label: "Fortaleza en Antioquia",
    title: "Diez ejes del Plan de Desarrollo de Antioquia en los que la UdeA es fuerte",
    description:
      "Ejes del Plan de Desarrollo Departamental de Antioquia con al menos {rules.min_p2} productos de la UdeA, ordenados por volumen, tópicos fuertes e impacto. La columna de subregiones muestra cuántos de esos productos mencionan una subregión del departamento.",
  },
  { key: "p3", label: "Brechas", title: "Brechas entre lo que piden las agendas y la producción de la UdeA", description: "" },
  {
    key: "p4",
    label: "Subcampos reconocidos",
    title: "Diez subcampos en los que la UdeA es más reconocida en Colombia",
    description:
      "Entre los {rules.subcampos_universo} subcampos de OpenAlex con más obras de la UdeA, primero los de categoría líder, luego consolidado y después en consolidación frente a la institución colombiana de referencia. Cada fila muestra su categoría.",
  },
  {
    key: "p5",
    label: "Articulación entre áreas",
    title: "Dónde articular las grandes áreas del conocimiento",
    description:
      "Para cada tema transversal, cuántos grupos de cada gran área del conocimiento (ciencias médicas y de la salud, naturales, ingeniería y tecnología, agrícolas, sociales y humanidades, según la clasificación de la OCDE) producen en él. Un tema con grupos de muchas áreas, repartidos de forma pareja, es candidato a articulación interdisciplinaria; uno con una sola área dominante, a abrirse a otras. Se muestran los {n_temas} temas.",
  },
  {
    key: "p6",
    label: "Gobierno, empresa, ONG y hospitales",
    title: "Diez ejes con más colaboración con cada sector no académico",
    description:
      "Ejes ordenados por el número de productos firmados con al menos una organización del sector elegido. La especialización compara la participación del sector en el eje con su participación en toda la producción con ejes.",
  },
];

export const COLUMNS = {
  axis: { label: "Eje temático", help: "Eje temático de un documento de política. El nivel es el del documento: local, departamental, nacional o internacional." },
  theme: { label: "Tema", help: "Tema transversal al que pertenece el eje. Agrupa ejes de distintos documentos que tratan un mismo asunto." },
  products: { label: "Productos", help: "Artículos, libros y capítulos de la UdeA asociados al eje, {rules.ventana_productos}." },
  fwci: { label: "FWCI", help: "Impacto de citación normalizado por campo, año y tipo de documento. 1 es el promedio mundial; 2 significa el doble de citas de lo esperado." },
  strong: {
    label: "Tópicos fuertes",
    help: "Tópicos del eje en los que la UdeA es líder o está consolidada frente a la institución colombiana con más citas en ese tópico, sobre los tópicos del eje con al menos {rules.min_productos_topico} productos de la UdeA.",
  },
  demand: {
    label: "Lo demandan también",
    help: "Otros documentos de política con un eje que comparte al menos el {rules.x_convergencia} % de los productos de este eje. Cuantos más documentos y niveles, más convergente es la demanda. «—» indica que el eje tiene menos de {rules.min_productos_convergencia} productos y la convergencia no se calcula.",
  },
  mentions: {
    label: "Menciones subregionales",
    help: "Productos del eje cuyo título menciona una subregión o un municipio de Antioquia. Es una estimación: muchos trabajos con impacto territorial no lo nombran en el título.",
  },
  low: {
    label: "Candidatos de confianza baja",
    help: "Productos que el panel de clasificación asoció al eje con confianza baja. No se cuentan en las cifras, pero indican que puede haber más producción relacionada.",
  },
  category: {
    label: "Categoría",
    help: "Líder: la UdeA supera a la institución colombiana de referencia. Consolidado: está cerca de ella. En consolidación: tiene producción sostenida pero aún lejos. La comparación es la misma del Tablero de masa crítica.",
  },
  diversity: { label: "Diversidad", help: "Índice de Shannon de la producción del tema repartida por la gran área de sus grupos. Es 0 si todo viene de una sola área y crece cuanto más áreas participan y más pareja es su participación." },
  topShare: { label: "Peso del área mayor", help: "Porcentaje de la producción del tema que aporta el área con más participación." },
  specialization: { label: "Especialización", help: "Mayor que 1: el sector participa en este eje más de lo habitual. Menor que 1: menos de lo habitual." },
};

export const SINGLE_THEME_ROW = "Tema de un solo eje: no se calcula articulación entre ejes.";

export const GAPS_TITLE = "Brechas: producción débil frente a la demanda";
export const GAPS_DESCRIPTION =
  "Ejes que varios documentos o un documento nacional o internacional piden, en los que la UdeA ya produce pero con pocos tópicos fuertes y un impacto bajo. Para entrar, el eje necesita al menos {rules.min_productos_brecha} productos y {rules.min_topicos_brecha} tópicos clasificados: así la brecha está medida y no es falta de datos. Como máximo {rules.tope_p3} ejes por tema.";
export const DEMANDS_TITLE = "Demandas sin producción visible en la UdeA";
export const DEMANDS_NOTE =
  "Estos ejes casi no tienen producción asociada en la UdeA. Puede ser una ausencia real de investigación o un tema que nuestra clasificación no capta. Requieren revisión experta antes de tomar decisiones.";
export const DEMANDS_MID_TITLE = "Entre {rules.demanda_min} y {rules.demanda_max} productos";
export const DEMANDS_MID_RULE = "Ordenada por convergencia (número de documentos que piden el tema), como máximo {rules.tope_p3} por tema.";
export const DEMANDS_LOW_TITLE = "Menos de {rules.demanda_min} productos";
export const DEMANDS_LOW_NOTE = "Con tan poca producción no es posible medir la convergencia; se muestran agrupados por tema.";

export const SECTOR_TABS = [
  { key: "government", label: "Gobierno" },
  { key: "company", label: "Empresa" },
  { key: "nonprofit", label: "ONG y sin ánimo de lucro" },
  { key: "healthcare", label: "Hospitales y clínicas" },
];

export const GRAPH_TITLE = "Grupos que producen en cada ítem";
export const GRAPH_HELP =
  "Cada cuadro es un ítem del ránking, con su número. Cada círculo es un grupo de investigación de la UdeA con al menos {rules.min_productos_vinculo} productos en ese ítem; su color indica la gran área del grupo. Una línea une un grupo con cada ítem en el que produce. Se dibujan como máximo {rules.max_grupos_item} grupos por ítem, los de más productos; \"+N grupos más\" indica cuántos grupos del ítem no se dibujan.";
export const LEGEND_ITEM = "Cuadro: ítem del ránking";
export const LEGEND_BRIDGE = "Borde grueso: grupo puente (produce en dos o más ítems del ránking)";
export const LEGEND_AREAS = "Colores (grandes áreas OCDE)";
export const LEGEND_INTERNATIONAL = "Línea destacada: colaboración internacional del grupo en ese ítem (al menos el {rules.umbral_internacional} % de sus productos en el ítem tiene coautoría con instituciones de otros países)";
export const GRAPH_FOCUS_HELP = "Haga clic en un ítem o en una fila para ver solo sus grupos. Clic de nuevo, o en el fondo, para volver a la vista completa.";

/* Broad OECD areas, in the order of 23: [name in the data, label]. */
export const AREAS = [
  ["Ciencias Médicas y de la Salud", "Ciencias médicas y de la salud"],
  ["Ciencias Naturales", "Ciencias naturales"],
  ["Ingeniería y Tecnología", "Ingeniería y tecnología"],
  ["Ciencias Agrícolas", "Ciencias agrícolas"],
  ["Ciencias Sociales", "Ciencias sociales"],
  ["Humanidades", "Humanidades (incluye artes)"],
];
export const areaLabel = (area) => AREAS.find(([key]) => key === area)?.[1] ?? area;

/* Labels of the card of an axis (23, §2 ter); its title is the whole name of the axis. */
export const AXIS_CARD = { document: "Documento · nivel", code: "Código", location: "Ubicación en el documento", theme: "Tema transversal" };

/* Buttons and label of the complete list (23, §2 bis). */
export const SHOW_ALL = "Ver todos los ejes que cumplen los criterios ({n_cumplen})";
export const SHOW_ALL_SUBFIELDS = "Ver todos los subcampos reconocidos ({n})";
export const SHOW_ALL_SUBFIELDS_HELP = "La lista muestra todos los subcampos en categoría líder, consolidado o en consolidación, en el mismo orden del top 10.";
export const TOP_COLUMN = "Top 10";
export const SHOW_TOP = "Ver los diez primeros";
export const SHOW_ALL_HELP = "Cada fila es un eje temático de un documento de política. La lista muestra todos los ejes que cumplen los criterios, ordenados con las mismas reglas del top 10.";
export const CAPPED_OUT = "Fuera del top por el tope de {rules.tope} ejes por tema";

/* Additional texts of the interface (23, §2 quáter). */
export const AREA_PRODUCTS = "Productos por gran área del conocimiento";
export const SHOW_ALL_HELP_LABEL = "Ayuda de la lista completa";

/* Names of the documents as they are shown (23, §2 ter), by the label of the data. */
const DOCUMENT_NAMES = {
  "PDD mpal Medellín": "PDD Medellín",
  "Plan Decenal CTI Medellín 2024-2033": "Plan Decenal CTI Medellín",
  "PDD dptal Antioquia": "PDD Antioquia",
  "CONPES 4069": "CONPES 4069",
  "CONPES 4144": "CONPES 4144",
  "Misión de sabios 2019": "Misión de Sabios",
  "OECD STI Outlook 2025": "OCDE STI Outlook 2025",
  "Marco UNESCO de Educación Cultural y Artística 2025": "Marco UNESCO ECA 2025",
};
export const documentName = (doc) => DOCUMENT_NAMES[doc] ?? doc;
export const MORE_GROUPS = "+{n} grupos más";

export const NOTICES = {
  noEvidence: "Con este filtro no hay datos suficientes para evaluar brechas: ningún eje tiene al menos {rules.min_productos_brecha} productos y {rules.min_topicos_brecha} tópicos clasificados.",
  noGaps: "Con este filtro hay datos, pero ningún eje cumple los criterios de brecha.",
  empty: "Con este filtro ningún eje alcanza el mínimo de {rules.min_productos_filtro} productos.",
};

export const HOW_TITLE = "¿Cómo usar este tablero?";
export const HOW_TO = [
  "Elija una pestaña según la pregunta: dónde coinciden agendas y fortalezas (1), dónde es fuerte la UdeA en Antioquia (2), qué piden las agendas que la UdeA aún no investiga con fuerza (3), en qué subcampos es reconocida (4), dónde articular áreas (5) o con qué sectores colabora (6).",
  "Use los filtros para ver una unidad académica, una subunidad o un centro. Las listas se recalculan con su producción.",
  "Lea el ránking junto con el grafo: muestra qué grupos producen en cada ítem y cuáles conectan varios ítems.",
  "Pulse «Ver todos los ejes que cumplen los criterios» para ver, además de los diez primeros, todos los ejes que cumplen las reglas de la pestaña, en el mismo orden.",
  "Pase el cursor sobre los botones (i) para saber cómo se calcula cada columna, y consulte las notas metodológicas al final.",
];

export const METHOD_NOTES = [
  "Fuente y corte. Producción de la UdeA en ImpactU (artículos, libros y capítulos), {rules.ventana_productos}, con corte al {fecha_corte}. Las categorías de capacidad usan la ventana {rules.ventana_categorias}. Los datos de los años más recientes pueden estar incompletos.",
  "Ejes temáticos. {n_ejes} ejes de ocho documentos de política: PDD de Medellín y Plan Decenal de CTI de Medellín (local), PDD de Antioquia (departamental), CONPES 4069, CONPES 4144 y Misión de Sabios (nacional), OCDE STI Outlook 2025 y Marco UNESCO de Educación Cultural y Artística 2025 (internacional).",
  "Producción de cada eje. Las obras se asociaron a cada eje con un procedimiento automático (búsqueda semántica sobre los tópicos de OpenAlex y un panel de modelos de lenguaje) y se cuentan solo las asociaciones de confianza alta y media. No hay validación humana completa de estas asociaciones.",
  "Temas transversales. Los temas fueron propuestos en el boceto inicial del tablero y ajustados por el proyecto: se añadió el tema «Sistema de CTI (metaciencia y política científica)», que agrupa los ejes cuyo objeto es el funcionamiento del sistema de ciencia, tecnología e innovación. La mayoría de los ejes se asignó a un tema de forma automática (por su texto y por la producción que comparten con otros ejes); los casos que afectan a los rankings se revisaron. Algunos asuntos no tienen tema propio y sus ejes quedan en el tema más cercano o sin tema: movilidad e infraestructura vial, vivienda, turismo y gobernanza territorial.",
  "Convergencia de la demanda. Para cada eje, número de otros documentos con un eje que comparte al menos el {rules.x_convergencia} % de sus productos. Se calcula para los ejes con al menos {rules.min_productos_convergencia} productos y siempre sobre toda la Universidad.",
  "Tópicos fuertes. Proporción de los tópicos del eje (con al menos {rules.min_productos_topico} productos de la UdeA) en categoría líder o consolidado frente a la institución colombiana con más citas en cada tópico. Se suaviza hacia el promedio cuando el eje tiene pocos tópicos.",
  "Puntajes. Capacidad = {rules.w_volumen} × volumen (logaritmo de productos) + {rules.w_fortaleza} × tópicos fuertes + {rules.w_impacto} × impacto (FWCI suavizado hacia 1), en puntajes estandarizados. Agendas × fortalezas = {rules.w_cap_p1} × capacidad + {rules.w_conv_p1} × convergencia. Fortaleza en Antioquia = {rules.w_vol_p2} × volumen + {rules.w_fort_p2} × tópicos fuertes + {rules.w_imp_p2} × impacto. Brecha = {rules.w_conv_p3} × convergencia + {rules.w_nivel_p3} × nivel nacional o internacional − {rules.w_cap_p3} × capacidad.",
  "Brechas y demandas. Una brecha exige al menos {rules.min_productos_brecha} productos, {rules.min_topicos_brecha} tópicos clasificados, como máximo {rules.max_fuertes_brecha} % de tópicos fuertes y un FWCI menor que {rules.max_fwci_brecha} o menos de {rules.max_productos_brecha} productos. Las demandas sin producción visible son ejes de nivel nacional o internacional con menos de {rules.demanda_max} productos. Hay {n_fuera_listas} ejes con producción pero con menos de {rules.min_topicos_brecha} tópicos clasificados que no aparecen en ninguna de las dos listas por falta de evidencia.",
  "Subregiones. Estimadas por la mención de una subregión o un municipio de Antioquia en el título; cubren una parte pequeña de la producción.",
  "Sectores. Tipo de organización de las instituciones coautoras según el clasificador del observatorio.",
  "Grupos. Grupos de investigación de la UdeA con su gran área OCDE. Solo una parte de los productos con eje tiene un grupo UdeA identificado, por lo que los grafos no muestran toda la producción.",
  "Límite de la clasificación. Las obras se evaluaron para un eje solo si alguno de sus tres tópicos de OpenAlex estaba en la lista de tópicos del eje. Una prueba en 30 ejes, juzgada por el mismo panel de IA, halló obras pertinentes sin evaluar en ejes de distintos tamaños. Por eso el número de productos puede estar por debajo y la lista de demandas sin producción visible es provisional. {texto_limite_candidatura_extra}",
  "Reglas configurables. Los umbrales y pesos de estas notas pueden revisarse; los valores vigentes se muestran aquí tal como los usa el tablero.",
];

/* Provisional texts: they are not in 23 (Luis approves them). */
export const PROVISIONAL = {
  eyebrow: "Atlas UdeA · Tablero de agendas",
  mockTag: "Datos simulados (maqueta)",
  documents: (n) => (n === 1 ? "1 documento" : `${n} documentos`),
  strongOf: (strong, classified) => `${strong} de ${classified}`,
  subfield: "Subcampo",
  field: "Campo",
  themeColumn: "Tema transversal",
  axesColumn: "Ejes",
  withSector: "Productos con el sector",
  withActors: "Productos con actores",
  subregion: "Subregión",
  subregionsOf: "Menciones por subregión de",
  noData: "—",
  mockFilters: "Maqueta: los datos simulados se calcularon con un solo filtro a la vez; al elegir uno se quitan los otros dos.",
  mockFiltered: (name, products) =>
    `Maqueta · filtro «${name}» (${products.toLocaleString("es-CO")} productos): los datos simulados solo traen el orden de las pestañas 1, 2, 3 (brechas) y 4, calculado antes de D-312. Las cifras de cada fila aparecen como «—».`,
  mockNoBlock: "Maqueta: los datos simulados no traen este bloque con filtros.",
  mockNoGraph: "Maqueta: los datos simulados no traen el grafo con filtros.",
  mockTab5: "Maqueta: las cifras de esta pestaña y su grafo son de B187, anteriores a los tres cambios de tema de D-312.",
  emptyList: "Sin ejes en esta lista.",
  graphLabel: (title) => `Grafo de grupos: ${title}`,
  graphProducts: (n) => `${n.toLocaleString("es-CO")} productos`,
  graphInternational: (n) => `${n.toLocaleString("es-CO")} con coautoría internacional`,
  columnHelp: (label) => `Ayuda de la columna ${label}`,
};
