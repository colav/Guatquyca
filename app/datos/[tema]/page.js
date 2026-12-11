/* Next */
import Link from "next/link";
import { notFound } from "next/navigation";

/* Components */
import CanonicalUrl from "./components/CanonicalUrl";
import DataVersion from "../components/DataVersion";
import Filters from "./components/Filters";
import License from "../components/License";
import Loading from "@/app/loading";
import Results from "./components/Results";
import ThemeTabs from "./components/ThemeTabs";

/* Hooks */
import { Suspense } from "react";

/* lib */
import { getTheme } from "@/lib/catalog/catalog";
import { loadCatalog } from "@/lib/catalog/loadCatalog";

/* Styles */
import styles from "./styles.module.css";

/* UI Library Components */
import { Alert, Col, Row } from "antd";

export function generateMetadata({ params }) {
  const theme = getTheme(params.tema);
  return theme
    ? { title: `${theme.etiqueta} - Datos abiertos - ImpactU`, description: theme.descripcion }
    : { title: "Datos abiertos - ImpactU" };
}

/**
 * ThemeDataPage shows one theme of the catalog. Filters and page live in the URL. The filters stay on
 * screen while the results change, so that typing in a text filter keeps the focus; a change of columns
 * (`cols`) also keeps the current table until the new one arrives.
 *
 * @param {{ tema: string }} params
 * @param {Object} searchParams
 * @returns {Promise<JSX.Element>}
 */
export default async function ThemeDataPage({ params, searchParams }) {
  const local = getTheme(params.tema);
  if (!local) notFound();

  const { themes, licencia, documentacion } = await loadCatalog();
  const theme = themes.find((t) => t.id === local.id);
  const resultsKey = JSON.stringify([local.id, { ...searchParams, cols: undefined, fields: undefined }]);

  return (
    // The whole width of the browser: wide tables need it. The side margin is the one of the site.
    // The Row and Col of Ant Design also give the text its font.
    <Row>
      <Col span={24}>
        <h1 className={styles.title}>{local.etiqueta}</h1>
        <p>
          <Link href="/datos">Datos abiertos</Link> · {local.descripcion}
        </p>
        <DataVersion />
        <ThemeTabs themes={themes} active={local.id} />

        {theme ? (
          <>
            <CanonicalUrl listKeys={theme.columnas.filter((c) => c.selector || c.filtro === "lista").map((c) => c.col)} />
            <Suspense fallback={<Loading />} key={theme.id}>
              <Filters theme={theme} searchParams={searchParams} />
            </Suspense>
            <Suspense fallback={<Loading />} key={resultsKey}>
              <Results theme={theme} themes={themes.map((t) => t.id)} searchParams={searchParams} />
            </Suspense>
          </>
        ) : (
          <Alert type="info" showIcon message="Esta tabla estará disponible próximamente." />
        )}
        <License licencia={licencia} documentacion={documentacion} />
      </Col>
    </Row>
  );
}
