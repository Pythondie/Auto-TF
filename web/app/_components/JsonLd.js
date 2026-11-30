// Du lieu cau truc schema.org (JSON-LD). Server component.
// <script type="application/ld+json"> la khoi du lieu (trinh duyet khong thuc thi) nhung van gan nonce CSP
// tu middleware (x-nonce) -> moi <script> trong trang deu co nonce (kiem tra "Script nonce" cua deploy).
// Escape "<" de khong the dong the </script> som.
import { headers } from "next/headers";

export default async function JsonLd({ data }) {
  const nonce = (await headers()).get("x-nonce") || undefined;
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: json }} />;
}
