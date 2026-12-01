"use client";

/* Hooks */
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/* Components */
import AgendaTab from "./AgendaTabs";
import { shortName } from "./AxisCard";
import FiltersBar from "./FiltersBar";
import CutoffNote from "@/app/observatories/components/CutoffNote";
import LoadError from "@/app/observatories/components/LoadError";
import TagRow from "@/app/observatories/components/TagRow";
import { useUrlFilters } from "@/app/observatories/components/useUrlFilters";

/* lib */
import { loadAgendas } from "@/lib/observatories/agendas/source";
import { FILTER_KINDS, NO_FILTERS, SECTOR_KEYS } from "@/lib/observatories/agendas/view";

/* Texts */
import {
  HEADLINE, HEADLINE_EMPTY, HOW_TITLE, HOW_TO, METHOD_NOTES, PROVISIONAL, SUBTITLE, TABS, TITLE, fill,
} from "./agendaTexts";

/* UI Library Components */
import { Alert, Collapse, Tabs, Tag, Typography } from "antd";

/* Loading component of the site (spinner of ImpactU), not the skeleton of Ant Design */
import Loading from "@/app/loading";

/* Constants */
/* Names of the filters in the URL: the same words as their kind. */
const parseFilters = (params) => Object.fromEntries(FILTER_KINDS.map((k) => [k, params.get(k) || ""]));
const serializeFilters = (filters) => new URLSearchParams(FILTER_KINDS.filter((k) => filters[k]).map((k) => [k, filters[k]])).toString();
const sameFilters = (a, b) => FILTER_KINDS.every((k) => a[k] === b[k]);
const URL_CONFIG = { defaults: NO_FILTERS, parse: parseFilters, serialize: serializeFilters, same: sameFilters, debounceMs: 300 };

/**
 * Board «Agendas y capacidades» (F139, D-304, D-313). [mock] mock-up with test data: it only talks to
 * `lib/observatories/agendas`, so the real bundle replaces that module without touching these components.
 */
export default function AgendasBoard() {
  const [state, setState] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    loadAgendas({ signal: controller.signal })
      .then((source) => setState({ status: "ready", source }))
      .catch((error) => {
        if (error.name !== "AbortError") setState({ status: "error", error });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((a) => a + 1);
  };

  if (state.status === "loading") return <Loading height="60vh" />;
  if (state.status === "error") return <LoadError error={state.error} onRetry={retry} />;
  return <AgendasContent source={state.source} />;
}

/** «a», «a y b» or «a, b y c»: with fewer than three axes the sentence names the ones there are. */
function headline(top) {
  const names = top.slice(0, 3).map((r) => `«${shortName(r)}»`);
  if (!names.length) return HEADLINE_EMPTY;
  if (names.length === 3) return fill(HEADLINE, { eje_1: names[0], eje_2: names[1], eje_3: names[2] });
  return HEADLINE.replace("{eje_1}, {eje_2} y {eje_3}", () => names.join(" y "));
}

function AgendasContent({ source }) {
  const { dataset, mock, options } = source;
  const { rules } = dataset;
  const { draft, applied, update, reset } = useUrlFilters(URL_CONFIG);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const wanted = searchParams.get("tab");
  const [tab, setTab] = useState(TABS.some((t) => t.key === wanted) ? wanted : TABS[0].key);
  const [sector, setSector] = useState(SECTOR_KEYS[0]);

  const view = useMemo(() => ({ ...source.view(applied), groups: dataset.groups }), [source, dataset, applied]);
  const selectFilter = useCallback((kind, value) => update(source.filterPatch(kind, value)), [source, update]);
  const changeTab = (key) => {
    setTab(key);
    const params = new URLSearchParams(window.location.search);
    params.set("tab", key);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const noteValues = { rules, ...dataset.meta };

  return (
    <div>
      <header style={{ marginBottom: 16 }}>
        <Typography.Text type="secondary">{PROVISIONAL.eyebrow}</Typography.Text>
        <Typography.Title level={2} style={{ marginTop: 4 }}>{TITLE}</Typography.Title>
        <Typography.Paragraph>{SUBTITLE}</Typography.Paragraph>
        <Typography.Paragraph strong data-testid="agendas-headline">{headline(view.p1.top)}</Typography.Paragraph>
        {mock ? (
          <TagRow>
            <Tag color="gold" data-testid="mock-tag">{PROVISIONAL.mockTag}</Tag>
          </TagRow>
        ) : null}
        <Collapse
          ghost
          items={[{ key: "help", label: HOW_TITLE, children: <ol style={{ margin: 0, paddingLeft: 18 }}>{HOW_TO.map((t) => <li key={t.slice(0, 30)}>{t}</li>)}</ol> }]}
        />
      </header>

      <FiltersBar options={options} filters={draft} onSelect={selectFilter} onReset={reset} rules={rules} mock={mock} />

      {view.selection ? (
        <Alert type="warning" showIcon data-testid="mock-filtered" style={{ marginBottom: 12 }} message={PROVISIONAL.mockFiltered(view.selection.name, view.selection.products)} />
      ) : null}

      <Tabs
        activeKey={tab}
        onChange={changeTab}
        data-testid="agenda-tabs"
        destroyOnHidden
        items={TABS.map((t) => ({
          key: t.key,
          label: t.label,
          children: <AgendaTab tab={t.key} view={view} rules={rules} nThemes={dataset.meta.n_temas} sector={sector} onSector={setSector} />,
        }))}
      />

      {/* The test data has no date of cut: the real one of the other boards is not asked for. */}
      <CutoffNote notes={METHOD_NOTES.map((n) => fill(n, noteValues))} showCut={!mock} />
    </div>
  );
}
