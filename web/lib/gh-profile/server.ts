// Doc so lieu GitHub that cho the profile (server-only). Cache 6 gio (unstable_cache); loi -> nem de KHONG cache ket qua
// hong, noi goi tra sampleData (the hien nhan "Sample data"). Token: GH_PROFILE_TOKEN (tuy chon) hoac GH_PAT san co -
// chi doc du lieu CONG KHAI cua user (lich dong gop, PR, issue, sao, ngon ngu).
import "server-only";
import { unstable_cache } from "next/cache";
import cfgJson from "./config.json";
import assetsJson from "./assets.generated.json";
import { fetchGh, sampleData, type GhData } from "./data";
import type { Assets, Config } from "./render";

export const ghConfig = cfgJson as Config;
export const ghAssets = assetsJson as Assets;

const load = unstable_cache(async () => {
  const data = await fetchGh(ghConfig.username, process.env.GH_PROFILE_TOKEN || process.env.GH_PAT || "");
  if (!data) throw new Error("gh-profile: khong lay duoc so lieu GitHub");
  return data;
}, ["gh-profile-v1"], { revalidate: 21600 });

export async function ghData(): Promise<GhData> {
  try {
    return await load();
  } catch {
    return sampleData();
  }
}
