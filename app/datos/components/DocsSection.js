/* Components */
import DictionaryButton from "./DictionaryButton";

/* Styles */
import styles from "../styles.module.css";

/**
 * Documentation of the data for the users: the documents that the catalog lists (they open in
 * another tab) and the data dictionary, which is built from the catalog.
 *
 * @param {{ titulo: string, url: string }[]} documentacion - `catalogo.documentacion`.
 * @param {Object} dictionary - Props of `DictionaryButton`.
 * @returns {JSX.Element|null}
 */
export default function DocsSection({ documentacion, dictionary }) {
  if (!documentacion?.length) return null;

  return (
    <section className={styles.docs} data-testid="docs">
      <h2>Documentación</h2>
      <ul>
        {documentacion.map((doc) => (
          <li key={doc.url}>
            <a href={doc.url} target="_blank" rel="noopener noreferrer">
              {doc.titulo}
            </a>
          </li>
        ))}
      </ul>
      <DictionaryButton {...dictionary} />
    </section>
  );
}
