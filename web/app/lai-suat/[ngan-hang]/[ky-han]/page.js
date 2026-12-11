// /lai-suat/[ngan-hang]/[ky-han] - trang programmatic Phase 3 (lib/registry/programmatic + lib/seo/programmatic). Khong co du lieu that -> 404.
// Render theo request (layout doc nonce CSP); do tuoi du lieu = Data Cache TTL (lib/data/ttl.ts), khong goi nguon moi luot.
import { notFound } from "next/navigation";
import ProgPage from "../../../_components/prog/ProgPage";
import { loadPage, progMetadata } from "@/lib/seo/programmatic/server";

export const dynamic = "force-dynamic";

const pathOf = async (params) => {
  const p = await params;
  return `/lai-suat/${String(p["ngan-hang"]).toLowerCase()}/${String(p["ky-han"]).toLowerCase()}`;
};

export async function generateMetadata({ params }) {
  return progMetadata(await loadPage(await pathOf(params)));
}

export default async function Page({ params }) {
  const model = await loadPage(await pathOf(params));
  if (!model) notFound();
  return <ProgPage model={model} />;
}
