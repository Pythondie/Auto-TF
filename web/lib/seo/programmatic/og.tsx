// Anh OG cho trang programmatic: H1 + cau tra loi + 3 o so lieu dau bang + nguon/gio (font mac dinh cua next/og = Geist,
// co du dau tieng Viet). Khong co du lieu -> the chung ten site (khong ve so 0 / rong).
import { ImageResponse } from "next/og";
import { SITE_NAME } from "@/lib/seo";
import { hhmm, ddmmyyyy, type PageModel } from "./common";

export const OG_SIZE = { width: 1200, height: 630 };

export function ogImage(m: PageModel | null): ImageResponse {
  const row = m?.table.rows[0] ?? [];
  const cells = m ? m.table.head.slice(1, 4).map((h, i) => ({ h, v: row[i + 1] ?? "–" })) : [];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, background: "linear-gradient(135deg, #0c0a09 0%, #1c1917 60%, #292524 100%)", color: "#f5f5f4" }}>
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 6, textTransform: "uppercase", color: "#a8a29e" }}>{m ? m.kicker : SITE_NAME}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 64, lineHeight: 1.1 }}>{m ? m.h1 : "Mọi tiện ích trong một trang web"}</div>
          {m && <div style={{ display: "flex", marginTop: 28, fontSize: 26, color: "#d6d3d1" }}>{`${m.table.head[0]}: ${row[0] ?? ""}`}</div>}
          {m && (
            <div style={{ display: "flex", marginTop: 16, gap: 24 }}>
              {cells.map((c) => (
                <div key={c.h} style={{ display: "flex", flexDirection: "column", padding: "18px 26px", borderRadius: 20, border: "1px solid rgba(255,255,255,0.14)", background: "rgba(255,255,255,0.05)" }}>
                  <div style={{ display: "flex", fontSize: 22, color: "#a8a29e" }}>{c.h}</div>
                  <div style={{ display: "flex", fontSize: 44, marginTop: 6 }}>{c.v}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#a8a29e" }}>
          <div style={{ display: "flex" }}>{m ? SITE_NAME : ""}</div>
          <div style={{ display: "flex" }}>{m ? `Nguồn: ${m.source.names.join(", ")} · ${hhmm(m.source.fetchedAt)} ${ddmmyyyy(m.source.fetchedAt)}` : SITE_NAME}</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
