/* Next */
import Link from "next/link";

/* Components */
import ConnectCard from "./components/ConnectCard";
import DataVersion from "./components/DataVersion";
import DocsSection from "./components/DocsSection";
import License, { cutoff } from "./components/License";

/* lib */
import { getVersion } from "@/lib/apis/datos.api";
import { getSectionInfo } from "@/lib/catalog/catalog";
import { dictionaryRows } from "@/lib/catalog/dictionary";
import { attributionText } from "@/lib/catalog/dictionaryFile";
import { loadCatalog } from "@/lib/catalog/loadCatalog";

/* Styles */
import styles from "./styles.module.css";

/* UI Library Components */
import { Card, Col, Row, Tag } from "antd";

export const revalidate = 300;

export const metadata = {
  title: "Datos abiertos - ImpactU",
  description: "Consulta y descarga los datos abiertos de investigación integrados en ImpactU.",
};

/**
 * DataPage is the entrance of the open data section: one card per theme of the catalog.
 *
 * @returns {Promise<JSX.Element>}
 */
export default async function DataPage() {
  const { themes, soon, licencia, documentacion } = await loadCatalog();
  const { procedencia } = getSectionInfo();
  const date = cutoff(await getVersion().catch(() => null));
  const dictionary = {
    rows: dictionaryRows(themes),
    date,
    license: licencia
      ? `Licencia ${licencia.nombre} (${licencia.url}). Cítalos como: ${attributionText(licencia, date)} ${licencia.aviso_sensibles}`
      : "",
  };

  return (
    // The whole width of the browser: wide tables need it. The side margin is the one of the site.
    // The Row and Col of Ant Design also give the text its font.
    <Row>
      <Col span={24}>
        <h1 className={styles.title}>Datos abiertos de ImpactU</h1>
        <p className={styles.lead}>
          Consulta en tablas los datos de investigación que integra ImpactU, fíltralos y descárgalos en CSV. Son datos
          abiertos.
        </p>
        <p className={styles.lead}>{procedencia}</p>
        <DataVersion />
        <Row gutter={[16, 16]}>
          {themes.map((theme) => (
            <Col xs={24} sm={12} lg={8} xl={6} key={theme.id}>
              <Link href={`/datos/${theme.id}`} data-testid={`theme-${theme.id}`}>
                <Card hoverable title={theme.etiqueta} className={styles.card}>
                  {theme.descripcion}
                </Card>
              </Link>
            </Col>
          ))}
          {soon.map((name) => (
            <Col xs={24} sm={12} lg={8} xl={6} key={name}>
              <Card title={name} className={`${styles.card} ${styles.disabled}`} extra={<Tag>Próximamente</Tag>} />
            </Col>
          ))}
        </Row>
        <ConnectCard />
        <DocsSection documentacion={documentacion} dictionary={dictionary} />
        <License licencia={licencia} documentacion={documentacion} />
      </Col>
    </Row>
  );
}
