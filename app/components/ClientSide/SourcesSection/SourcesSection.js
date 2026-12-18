/* Icons */
import { ArrowRightOutlined, ReadOutlined } from "@ant-design/icons";

/* Next */
import Link from "next/link";

/* Styles */
import styles from "./styles.module.css";

/* UI Library Components */
import { Button, Col, Row } from "antd";

/* Source types named in the hero of /sources. No figure is written by hand: the numbers live in that page. */
const SOURCE_KINDS = [
  "Revistas",
  "Repositorios",
  "Conferencias",
  "Plataformas de libros electrónicos",
];

/**
 * SourcesSection
 *
 * Call-to-action band after "Boletines ImpactU": it invites users to the sources explorer (/sources).
 * Same structure as the other home bands (full-width, centered, Ant Design button); the warm gradient
 * is the one of the hero of /sources, so the band announces the page it leads to.
 *
 * @returns {JSX.Element}
 */
export default function SourcesSection() {
  return (
    <Row
      justify="center"
      align="middle"
      className={styles.sources_section}
      data-testid="sources-cta"
    >
      <Col xs={24} sm={22} md={20} lg={16} xl={14}>
        <section
          className={styles.content_container}
          aria-labelledby="sources-cta-title"
        >
          <ReadOutlined className={styles.icon} aria-hidden="true" />
          <h2 id="sources-cta-title" className={styles.main_title}>
            Explorador de Fuentes
          </h2>
          <p className={styles.description}>
            Encuentra dónde publicar y en qué fuentes confiar. Explora revistas,
            repositorios y más a nivel mundial, con métricas de impacto, acceso
            abierto y la producción de investigadores colombianos.
          </p>
          <ul className={styles.chips} aria-label="Tipos de fuentes">
            {SOURCE_KINDS.map((kind) => (
              <li key={kind} className={styles.chip}>
                {kind}
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <Link href="/sources">
              <Button type="primary" size="large" className={styles.primary_button}>
                Explorar fuentes <ArrowRightOutlined className={styles.arrow} />
              </Button>
            </Link>
            <Link
              href="/search/sources?max=10&page=1&sort=products_desc"
              className={styles.secondary_link}
            >
              Ver el catálogo con filtros
            </Link>
          </div>
        </section>
      </Col>
    </Row>
  );
}
