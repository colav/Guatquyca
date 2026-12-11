/* UI Library Components */
import { Alert, Spin } from "antd";

/** Notice shown while quyca prepares the list of files (F27). */
export default function Preparing() {
  return (
    <Alert
      data-testid="downloads-preparing"
      type="info"
      showIcon
      icon={<Spin size="small" />}
      message="Preparando la lista de archivos…"
      description="Puede tardar hasta un minuto la primera vez; después es inmediato."
    />
  );
}
