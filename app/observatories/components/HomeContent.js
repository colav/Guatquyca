"use client";

/* Components */
import PageContainer from "./PageContainer";
import { ObservatoryList } from "./ObservatoryCards";

/* UI Library Components */
import { Typography } from "antd";

/* Texts approved by Luis (D-263, F121); the description of the Atlas and the link to the agendas are the ones of 23 v12 §1 bis (D-329, provisional). No figure is written by hand: the dates and sources are at the foot of each board. */
const INTRO = "Espacios de consulta construidos con datos de ImpactU, en coordinación con dependencias e instituciones. Cada observatorio reúne tableros para explorar, filtrar y comparar.";

const OBSERVATORIES = [
  {
    key: "atlas-udea",
    title: "Atlas de las ciencias, las tecnologías, las humanidades y las artes de la Universidad de Antioquia",
    tag: "Atlas UdeA",
    description: "Qué piden las agendas públicas a la investigación y dónde tiene la Universidad de Antioquia capacidades para responder: masa crítica, colaboración y bases de su investigación. Producción 2010–2026 de ImpactU, con citas y referentes de OpenAlex.",
    href: "/observatories/atlas-udea",
    boards: [
      { key: "agendas", title: "Agendas y capacidades", href: "/observatories/atlas-udea/agendas", description: "Coincidencias y brechas entre las agendas de política pública y las capacidades de investigación de la UdeA, con los grupos que las sostienen." },
      { key: "board-1", title: "Masa crítica temática", href: "/observatories/atlas-udea/masa-critica", description: "Capacidad de la UdeA en cada tópico frente a una institución de referencia, y su relación con ODS, territorios y actores no académicos." },
      { key: "board-2", title: "Colaboración, redes y hélices", href: "/observatories/atlas-udea/colaboracion", description: "Con quién colabora: grupos, organizaciones no académicas, hélices, territorios y países." },
      { key: "board-3", title: "Capacidades de base UdeA", href: "/observatories/atlas-udea/capacidades-de-base", description: "Talento, producción e infraestructura abierta." },
    ],
    footnote: "Las fuentes y las fechas de corte están al pie de cada tablero.",
  },
];

/**
 * Content of the observatories home: list of the available ones (for now only Atlas UdeA).
 */
export default function HomeContent() {
  return (
    <PageContainer trail={[{ title: "Observatorios" }]}>
      <Typography.Title level={2}>Observatorios</Typography.Title>
      <Typography.Paragraph>{INTRO}</Typography.Paragraph>
      <ObservatoryList observatories={OBSERVATORIES} />
    </PageContainer>
  );
}
