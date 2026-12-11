/* Next */
import Link from "next/link";
import { notFound } from "next/navigation";

/* Components */
import DownloadsList from "./DownloadsList";
import FileChoice from "./FileChoice";
import Preparing from "./Preparing";

/* Hooks */
import { Suspense } from "react";

/* lib */
import { getTheme, relatedTables } from "@/lib/catalog/catalog";
import { loadCatalog } from "@/lib/catalog/loadCatalog";
import URLBuilder from "@/lib/utils/URLBuilder";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Col, Row } from "antd";

export const dynamic = "force-dynamic";

export function generateMetadata({ params }) {
  const theme = getTheme(params.tema);
  return { title: `${theme ? `${theme.etiqueta} - ` : ""}Conectar por API - Datos abiertos - ImpactU` };
}

/**
 * DownloadsPage is the page of `/datos/{tema}/descargas?<view>` (D-068, F23): the same answer as the API route of the same
 * name, for people. It lists the files of the view, each with its rows, its size and its parts, to copy their URLs into
 * Excel or Power BI.
 *
 * @param {{ tema: string }} params
 * @param {Object} searchParams - The filters, order and columns of the view, as in the theme page.
 * @returns {Promise<JSX.Element>}
 */
export default async function DownloadsPage({ params, searchParams }) {
  if (!getTheme(params.tema)) notFound();
  const theme = (await loadCatalog()).themes.find((t) => t.id === params.tema);
  if (!theme) notFound();

  const viewUrl = URLBuilder(`/datos/${theme.id}`, Object.fromEntries(Object.entries(searchParams).filter(([key]) => key !== "page" && key !== "tablas")));

  // F30: one box per file; `tablas` in the address keeps the ones that stay ticked (none known, or none left: all).
  const files = [{ tabla: theme.tabla, etiqueta: theme.etiqueta }, ...relatedTables(theme)];
  const asked = String(searchParams.tablas ?? "").split(",");
  const chosen = files.filter((f) => asked.includes(f.tabla)).map((f) => f.tabla);
  const selected = chosen.length ? chosen : files.map((f) => f.tabla);
  const tablas = selected.length < files.length ? selected : undefined;

  return (
    <Row>
      <Col span={24}>
        <h1 className={styles.title}>Conectar por API</h1>
        <p>
          <Link href="/datos">Datos abiertos</Link> · <Link href={viewUrl}>← Volver a la vista</Link> · Los archivos de {theme.etiqueta} con los filtros que elegiste.
        </p>
        <FileChoice files={files} selected={selected} />
        <Suspense fallback={<Preparing />} key={selected.join(",")}>
          <DownloadsList theme={theme} searchParams={searchParams} viewUrl={viewUrl} tablas={tablas} />
        </Suspense>
      </Col>
    </Row>
  );
}
