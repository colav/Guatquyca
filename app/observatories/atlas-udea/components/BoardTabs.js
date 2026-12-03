"use client";

/* Next */
import { useRouter } from "next/navigation";

/* UI Library Components */
import { Tabs } from "antd";

/* Constants (names of the boards as titled in each board; provisional texts, D-106 Q4) */
export const BOARD_TABS = [
  /* F139 (D-304, D-313): first tab; its identifier is not a number, so the boards 1 to 3 keep theirs. */
  { key: "agendas", label: "Agendas y capacidades", href: "/observatories/atlas-udea/agendas" },
  { key: "board-1", label: "Masa crítica temática", href: "/observatories/atlas-udea/masa-critica" },
  { key: "board-2", label: "Colaboración, redes y hélices", href: "/observatories/atlas-udea/colaboracion" },
  { key: "board-3", label: "Capacidades de base UdeA", href: "/observatories/atlas-udea/capacidades-de-base" },
];

/**
 * Tabs of the Atlas UdeA observatory (F27). Each tab goes to the route of its board, so only the
 * board of the active tab loads and each one keeps its own filters in its own URL: switching
 * tabs never carries the query string of the previous board.
 *
 * @param {{ active: "agendas"|"board-1"|"board-2"|"board-3" }} props
 */
export default function BoardTabs({ active }) {
  const router = useRouter();
  return (
    <Tabs
      type="card"
      activeKey={active}
      onChange={(key) => router.push(BOARD_TABS.find((t) => t.key === key).href)}
      items={BOARD_TABS.map(({ key, label }) => ({ key, label }))}
      style={{ marginBottom: 8 }}
    />
  );
}
