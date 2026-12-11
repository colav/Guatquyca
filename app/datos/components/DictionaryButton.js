"use client";

/* Components */
import SeparatorOption, { useSemicolon } from "./SeparatorOption";

/* Icons */
import { DownloadOutlined } from "@ant-design/icons";

/* lib */
import { RELATE_COMMENT, dictionaryCsv } from "@/lib/catalog/dictionaryFile";

/* UI Library Components */
import { Button, Space } from "antd";

/**
 * DictionaryButton downloads the data dictionary: every column of every file, with its type and what it
 * relates to. The file is written here, from the rows that the server built from the catalog. It opens
 * with the license and the way to relate the files.
 *
 * @param {string[][]} rows - Rows of the dictionary.
 * @param {string} license - Line with the license and how to cite the data.
 * @param {string} date - Cut-off date of the data, for the name of the file.
 * @returns {JSX.Element}
 */
export default function DictionaryButton({ rows, license, date }) {
  const [semicolon, setSemicolon] = useSemicolon();

  const download = () => {
    const text = dictionaryCsv(rows, { comments: [license, RELATE_COMMENT], delimiter: semicolon ? ";" : "," });
    const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `impactu_diccionario${date ? `_${date}` : ""}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Space wrap>
      <Button icon={<DownloadOutlined />} onClick={download} data-testid="dictionary">
        Diccionario de datos
      </Button>
      <SeparatorOption semicolon={semicolon} onChange={setSemicolon} />
    </Space>
  );
}
