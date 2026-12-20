// /ty-gia/ngay/<dd-mm-yyyy> - bang ty gia Vietcombank (+ USD cac ngan hang) chot cuoi ngay tu kho lich su (lib/seo/programmatic/daily). Khong co ban chup -> 404.
import { notFound } from "next/navigation";
import ProgPage from "../../../_components/prog/ProgPage";
import { progMetadata } from "@/lib/seo/programmatic/server";
import { loadDayPage } from "@/lib/seo/programmatic/daily-server";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  return progMetadata(await loadDayPage("fx", String((await params).ngay)));
}

export default async function Page({ params }) {
  const model = await loadDayPage("fx", String((await params).ngay));
  if (!model) notFound();
  return <ProgPage model={model} />;
}
