// Nap AdSense Auto ads (lib/ads) - server component: chua bat ADSENSE_CLIENT -> khong render gi. Script inline CO DINH mang
// nonce CSP cua request, doc ma ca-pub tu data-client roi tu tao <script src=adsbygoogle.js>; kenh app cua hang -> bo qua.
import { headers } from "next/headers";
import { ADS_LOADER, adsenseClient } from "@/lib/ads";

export default async function AdLoader() {
  const client = adsenseClient();
  if (!client) return null;
  const nonce = (await headers()).get("x-nonce") || undefined;
  return <script nonce={nonce} data-client={client} dangerouslySetInnerHTML={{ __html: ADS_LOADER }} />;
}
