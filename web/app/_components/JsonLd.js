// Du lieu cau truc schema.org (JSON-LD). Server component: <script type="application/ld+json"> la khoi du lieu,
// trinh duyet khong thuc thi -> khong can nonce CSP. Escape "<" de khong the dong the </script> som.
export default function JsonLd({ data }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
