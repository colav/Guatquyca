"use client";

/* Next */
import Link from "next/link";

/* UI Library Components */
import { Tabs } from "antd";

/**
 * ThemeTabs moves between the published themes of the catalog.
 *
 * @param {Object[]} themes
 * @param {string} active - Id of the theme on screen.
 * @returns {JSX.Element}
 */
export default function ThemeTabs({ themes, active }) {
  return (
    <Tabs
      activeKey={active}
      size="small"
      items={themes.map((theme) => ({
        key: theme.id,
        // No prefetch: the tab of the theme on screen would ask quyca for its table again.
        label: (
          <Link href={`/datos/${theme.id}`} prefetch={false}>
            {theme.etiqueta}
          </Link>
        ),
      }))}
    />
  );
}
