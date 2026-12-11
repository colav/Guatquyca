"use client";

/* UI Library Components */
import { ConfigProvider } from "antd";
import esES from "antd/locale/es_ES";

/**
 * DataLayout gives the open data section (/datos) the Spanish locale and the small size (F17) of Ant Design, without touching
 * the root provider (same approach as app/theme-curation/layout.js).
 *
 * @param {ReactNode} children - The page of the section.
 * @returns {JSX.Element}
 */
export default function DataLayout({ children }) {
  return (
    <ConfigProvider locale={esES} componentSize="small">
      {children}
    </ConfigProvider>
  );
}
