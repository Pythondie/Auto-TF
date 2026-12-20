// Nap AdSense Auto ads (lib/ads) - server component: chua bat ADSENSE_CLIENT -> khong render gi. Script inline mang nonce
// CSP cua request (middleware) roi tu tao <script src=adsbygoogle.js> ('strict-dynamic'); kenh app cua hang -> bo qua.
import { headers } from "next/headers";
import { adsLoaderScript, adsenseClient } from "@/lib/ads";

export default async function AdLoader() {
  const client = adsenseClient();
  if (!client) return null;
  const nonce = (await headers()).get("x-nonce") || undefined;
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: adsLoaderScript(client) }} />;
}
