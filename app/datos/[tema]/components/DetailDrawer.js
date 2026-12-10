"use client";

/* Components */
import ErrorNotice from "./ErrorNotice";
import Spinner from "@/app/components/ClientSide/Spinner/Spinner";
import renderValue from "./renderValue";

/* Hooks */
import { useEffect, useState } from "react";

/* Icons */
import { ArrowLeftOutlined } from "@ant-design/icons";

/* UI Library Components */
import { Button, Descriptions, Drawer, Flex, Table } from "antd";

/** Columns that hold the id of a row of another theme. */
const LINKS = {
  person_id: "personas",
  affiliation_id: "afiliaciones",
  group_id: "afiliaciones",
  topic_id: "topicos",
  primary_topic_id: "topicos",
};

const isEmpty = (value) => value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length);

/** The abstract is a text, not a table: one paragraph per language. */
function Abstract({ rows }) {
  const texts = rows.filter((row) => row.abstract);
  if (!texts.length) return <p>Sin resumen disponible.</p>;
  return texts.map((row, i) => (
    <p key={i} lang={row.lang || undefined}>
      {row.abstract}
    </p>
  ));
}

/**
 * DetailDrawer shows the main row and the sections of one element. The ids of people, institutions,
 * groups and topics open their own detail in the same panel. It asks the route handler of this site,
 * never quyca.
 *
 * @param {{ theme: string, id: string, title?: string }|null} target - Element to show; null closes it.
 * @param {string[]} themes - Ids of the published themes.
 * @param {Function} onClose
 * @returns {JSX.Element}
 */
export default function DetailDrawer({ target, themes, onClose }) {
  const [trail, setTrail] = useState([]);
  const [state, setState] = useState({ key: null });
  const current = trail[trail.length - 1] ?? target;
  const key = current ? JSON.stringify([current.theme, current.id]) : null;

  useEffect(() => {
    if (!key) return undefined;
    const [theme, id] = JSON.parse(key);
    const controller = new AbortController();
    fetch(`/datos/${theme}/detalle?id=${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        setState(response.ok ? { key, ...body } : { key, error: body.error });
      })
      .catch((error) => {
        if (error.name !== "AbortError") setState({ key, error: { type: "red" } });
      });
    return () => controller.abort();
  }, [key]);

  const close = () => {
    setTrail([]);
    onClose();
  };

  /** A value, turned into a button when it is the id of another element. */
  const render = (value, column) => {
    const theme = LINKS[column.col];
    if (!theme || isEmpty(value) || !themes.includes(theme) || (theme === current.theme && value === current.id)) {
      return renderValue(value, column);
    }
    return (
      <Button type="link" size="small" onClick={() => setTrail([...trail, { theme, id: String(value) }])}>
        {value}
      </Button>
    );
  };

  let content;
  if (!key || state.key !== key) {
    content = (
      <Flex justify="center">
        <Spinner />
      </Flex>
    );
  } else if (state.error) {
    content = <ErrorNotice error={state.error} />;
  } else {
    const main = state.main.columns.filter((c) => !isEmpty(state.main.row[c.col]));
    content = (
      <>
        {main.length > 0 && (
          <Descriptions
            data-testid="detail-main"
            size="small"
            column={1}
            bordered
            items={main.map((c) => ({ key: c.col, label: c.etiqueta, children: render(state.main.row[c.col], c) }))}
          />
        )}
        {state.sections.map((section) => (
          <section key={section.tabla} data-testid={`detail-${section.tabla}`}>
            <h3>{section.etiqueta}</h3>
            {section.columns.some((c) => c.col === "abstract") ? (
              <Abstract rows={section.rows} />
            ) : (
              <Table
                size="small"
                rowKey={(row) => section.rows.indexOf(row)}
                dataSource={section.rows}
                pagination={section.rows.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
                scroll={{ x: "max-content" }}
                columns={section.columns.map((column) => ({
                  title: column.etiqueta,
                  dataIndex: column.col,
                  key: column.col,
                  render: (value) => render(value, column),
                }))}
              />
            )}
            {section.max && section.rows.length >= section.max && <p>Se muestran como máximo {section.max} filas.</p>}
          </section>
        ))}
      </>
    );
  }

  const title = (state.key === key && state.title) || current?.title || current?.id;

  return (
    <Drawer open={!!target} onClose={close} title={title} width="min(760px, 100vw)" destroyOnClose>
      {trail.length > 0 && (
        <Button size="small" icon={<ArrowLeftOutlined />} onClick={() => setTrail(trail.slice(0, -1))}>
          Volver
        </Button>
      )}
      {content}
    </Drawer>
  );
}
