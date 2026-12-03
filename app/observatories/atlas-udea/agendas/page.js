/* React */
import { Suspense } from "react";

/* Components */
import Loading from "@/app/loading";
import PageContainer from "../../components/PageContainer";
import AtlasHeading from "../components/AtlasHeading";
import BoardTabs from "../components/BoardTabs";
import AgendasBoard from "./components/AgendasBoard";

export const metadata = { title: "Agendas y capacidades | Atlas UdeA | ImpactU" };

/**
 * Board «Agendas y capacidades» of the Atlas UdeA observatory (F139). The Suspense boundary is required by the filters, which read
 * the URL (useSearchParams).
 */
export default function AgendasPage() {
  return (
    <PageContainer
      compact
      trail={[
        { title: "Observatorios", href: "/observatories" },
        { title: "Atlas UdeA", href: "/observatories/atlas-udea" },
        { title: "Agendas y capacidades" },
      ]}
    >
      <AtlasHeading />
      <BoardTabs active="agendas" />
      <Suspense fallback={<Loading height="60vh" />}>
        <AgendasBoard />
      </Suspense>
    </PageContainer>
  );
}
