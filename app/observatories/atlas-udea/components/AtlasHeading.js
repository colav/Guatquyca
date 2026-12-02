"use client";

/* UI Library Components */
import { Typography } from "antd";

/**
 * Title and presentation of the Atlas UdeA, the ones of the old cover (F27, D-263), recovered as the entry page of the observatory (F146, D-329).
 */
export default function AtlasHeading() {
  return (
    <>
      <Typography.Title level={2}>Atlas de las ciencias, las tecnologías, las humanidades y las artes de la Universidad de Antioquia</Typography.Title>
      <Typography.Paragraph>Universidad de Antioquia · Atlas de Capacidades 2026.</Typography.Paragraph>
    </>
  );
}
