"use client";

/* Texts */
import { AXIS_CARD, PROVISIONAL, documentName } from "./agendaTexts";

/* UI Library Components */
import { POPUP_Z_INDEX } from "@/app/observatories/components/PanelInfo";
import { Popover } from "antd";

/** Name of an axis as the tables, the graph and the headline write it. */
export const shortName = (axis) => axis.shortName || axis.name;

function CardContent({ axis }) {
  const rows = [
    [AXIS_CARD.document, `${documentName(axis.doc)} · ${axis.level}`],
    [AXIS_CARD.code, axis.code],
    [AXIS_CARD.location, axis.location],
    [AXIS_CARD.theme, axis.themeName],
  ];
  return (
    <div data-testid="axis-card" style={{ width: 340, maxWidth: "80vw", maxHeight: 300, overflowY: "auto", fontSize: 12 }}>
      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>{axis.name}</div>
      <dl style={{ margin: 0 }}>
        {rows.map(([label, value]) => (
          <div key={label} style={{ marginBottom: 4 }}>
            <dt style={{ color: "rgba(0,0,0,.55)" }}>{label}</dt>
            <dd style={{ margin: 0 }}>{value || PROVISIONAL.noData}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Card of an axis (F140c, 23 §2 ter): it opens with the pointer, with the keyboard focus and with a tap. `children` is one element that
 * can take the focus (a button, a span with `tabIndex` or the square of the graph).
 */
export default function AxisCard({ axis, children }) {
  return (
    <Popover trigger={["hover", "focus", "click"]} placement="topLeft" mouseEnterDelay={0.3} zIndex={POPUP_Z_INDEX} content={<CardContent axis={axis} />}>
      {children}
    </Popover>
  );
}
