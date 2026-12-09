// /tai-chinh - trang cum cong cu tai chinh (Phase 2 §2.3), sinh tu lib/tools/registry.
import ClusterPage from "../_components/tools/ClusterPage";
import { clusterMeta } from "@/lib/tools/meta";

export const metadata = clusterMeta("tai-chinh");
export const dynamic = "force-dynamic"; // JSON-LD can nonce CSP theo request

export default function TaiChinhPage() {
  return <ClusterPage id="tai-chinh" />;
}
