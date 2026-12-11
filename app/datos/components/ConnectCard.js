/* Next */
import Link from "next/link";

/* lib */
import { DATOS_GUIDE_URL } from "@/lib/constants";

/* Styles */
import styles from "../styles.module.css";

/* UI Library Components */
import { Card } from "antd";

/** Example of F28: the products of Medellín from 2016 to 2026. */
const EXAMPLE = "/datos/productos/descargas?city=Medell%C3%ADn&year_published__gte=2016&year_published__lte=2026";

/**
 * ConnectCard presents the way to load the data in Excel or Power BI with a URL that is refreshed, as an entrance of the
 * home of `/datos` (F28).
 *
 * @returns {JSX.Element}
 */
export default function ConnectCard() {
  return (
    <section className={styles.docs} data-testid="connect-card">
      <Card title="Conectar por API">
        <p>
          Arma una consulta en cualquier tabla, copia la URL de sus archivos y cárgala en Excel o Power BI: los datos se
          actualizan cuando ImpactU publica una carga nueva.
        </p>
        <ul>
          <li>
            <Link href={EXAMPLE}>Ejemplo: Productos de Medellín, 2016–2026</Link>
          </li>
          <li>
            <a href={DATOS_GUIDE_URL} target="_blank" rel="noopener noreferrer">
              Guía: conectar Excel y Power BI a la API
            </a>
          </li>
        </ul>
      </Card>
    </section>
  );
}
