// /anh-pdf - trang cum cong cu anh & PDF (Phase 2 §2.3). Chua co cong cu -> noindex + ngoai sitemap (tu dong theo registry).
import ClusterPage from "../_components/tools/ClusterPage";
import { clusterMeta } from "@/lib/tools/meta";

export const metadata = clusterMeta("anh-pdf");
export const dynamic = "force-dynamic";

export default function AnhPdfPage() {
  return <ClusterPage id="anh-pdf" />;
}
