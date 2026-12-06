"use client";

// Anh story 9:16 (1080x1920) cho ket qua Tarot / Kinh Dich / Giai mong / Hop tuoi: ve bang canvas tren trinh duyet
// (khong gui gi len may chu), co logo + ten mien. Tong mau den - trang (dong bo giao dien kinh long).
//   const blob = await renderShareCard({ kind: "tarot", ... }); await shareImage(blob, "tarot.png", "…")
const W = 1080;
const H = 1920;
const PAD = 84;
const SITE = "Website của Trọng Đại";

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.decoding = "async";
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

function fontFamily() {
  try {
    return getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  } catch {
    return "system-ui, sans-serif";
  }
}

/** Ngat dong theo chieu rong (giu tu nguyen ven), toi da maxLines (dong cuoi them "…"). */
export function wrapText(ctx, text, maxWidth, maxLines = 99) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth || !line) line = test;
    else {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  const used = lines.join(" ").split(" ").length;
  if (used < words.length && lines.length) {
    let last = lines[lines.length - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

function background(ctx, seed) {
  const g = ctx.createRadialGradient(W / 2, H * 0.32, 60, W / 2, H * 0.45, H * 0.85);
  g.addColorStop(0, "#1d1d1f");
  g.addColorStop(0.55, "#0b0b0c");
  g.addColorStop(1, "#000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // sao li ti (xac dinh theo seed -> cung ket qua cung anh)
  let s = seed >>> 0 || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 220; i += 1) {
    const r = rnd() ** 3 * 2.2 + 0.4;
    ctx.globalAlpha = 0.15 + rnd() * 0.55;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // khung kinh mo
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 2;
  roundRect(ctx, 36, 36, W - 72, H - 72, 48);
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function header(ctx, font, kicker) {
  const logo = await loadImage("/icons/icon-192.png");
  if (logo) {
    ctx.save();
    roundRect(ctx, PAD, 92, 96, 96, 26);
    ctx.clip();
    ctx.drawImage(logo, PAD, 92, 96, 96);
    ctx.restore();
  }
  ctx.fillStyle = "#fff";
  ctx.font = `600 44px ${font}`;
  ctx.textBaseline = "middle";
  ctx.fillText(SITE, PAD + 122, 124);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `400 28px ${font}`;
  ctx.fillText(location.host, PAD + 122, 166);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `500 26px ${font}`;
  ctx.fillText(kicker.toUpperCase(), W - PAD, 124);
  ctx.textAlign = "left";
}

function centered(ctx, text, y, font, color = "#fff") {
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.fillText(text, W / 2, y);
  ctx.textAlign = "left";
}

async function drawCards(ctx, font, cards, top) {
  const n = cards.length;
  const cols = n <= 3 ? n : n <= 6 ? 3 : 5;
  const rows = Math.ceil(n / cols);
  const gap = 28;
  const maxW = n <= 3 ? 280 : n <= 6 ? 220 : 160;
  const cw = Math.min(maxW, (W - PAD * 2 - gap * (cols - 1)) / cols);
  const ch = (cw * 12) / 7;
  const label = n <= 6 ? 30 : 0;
  const imgs = await Promise.all(cards.map((c) => loadImage(c.img)));
  for (let i = 0; i < n; i += 1) {
    const r = Math.floor(i / cols);
    const inRow = Math.min(cols, n - r * cols);
    const rowW = inRow * cw + (inRow - 1) * gap;
    const x = (W - rowW) / 2 + (i % cols) * (cw + gap);
    const y = top + r * (ch + gap + label * 2);
    ctx.save();
    ctx.shadowColor = "rgba(255,255,255,0.18)";
    ctx.shadowBlur = 36;
    roundRect(ctx, x, y, cw, ch, 16);
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, x, y, cw, ch, 16);
    ctx.clip();
    if (imgs[i]) {
      if (cards[i].reversed) {
        ctx.translate(x + cw / 2, y + ch / 2);
        ctx.rotate(Math.PI);
        ctx.drawImage(imgs[i], -cw / 2, -ch / 2, cw, ch);
      } else ctx.drawImage(imgs[i], x, y, cw, ch);
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, cw, ch, 16);
    ctx.stroke();
    if (label) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff";
      ctx.font = `500 ${n <= 3 ? 28 : 22}px ${font}`;
      const name = wrapText(ctx, `${cards[i].name}${cards[i].reversed ? " ↓" : ""}`, cw + gap - 4, 1)[0] || "";
      ctx.fillText(name, x + cw / 2, y + ch + 34);
      if (cards[i].position) {
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.font = `400 ${n <= 3 ? 22 : 18}px ${font}`;
        ctx.fillText(wrapText(ctx, cards[i].position, cw + gap - 4, 1)[0] || "", x + cw / 2, y + ch + 66);
      }
      ctx.textAlign = "left";
    }
  }
  return top + rows * (ch + gap + label * 2);
}

/** Ve 6 hao (duoi len): 7/9 lien, 6/8 dut; hao dong (6, 9) co cham sang. */
function drawHexagram(ctx, values, cx, top, w) {
  const lineH = 26;
  const gap = 30;
  for (let i = 0; i < 6; i += 1) {
    const v = values[i];
    const y = top + (5 - i) * (lineH + gap);
    ctx.fillStyle = "#f5f5f5";
    if (v === 7 || v === 9) {
      roundRect(ctx, cx - w / 2, y, w, lineH, 6);
      ctx.fill();
    } else {
      const seg = (w - 56) / 2;
      roundRect(ctx, cx - w / 2, y, seg, lineH, 6);
      ctx.fill();
      roundRect(ctx, cx + w / 2 - seg, y, seg, lineH, 6);
      ctx.fill();
    }
    if (v === 6 || v === 9) {
      ctx.fillStyle = "#fff";
      ctx.shadowColor = "#fff";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(cx + w / 2 + 34, y + lineH / 2, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  return top + 6 * (lineH + gap);
}

function paragraph(ctx, font, { title, text, y, maxLines, size = 34 }) {
  if (!text) return y;
  if (title) {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `600 24px ${font}`;
    ctx.fillText(title.toUpperCase(), PAD, y);
    y += 46;
  }
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = `400 ${size}px ${font}`;
  for (const line of wrapText(ctx, text, W - PAD * 2, maxLines)) {
    ctx.fillText(line, PAD, y);
    y += size * 1.45;
  }
  return y + 22;
}

/**
 * spec: { kind, kicker, title, subtitle?, question?, cards?: [{ img, name, reversed, position }], hexagram?: { values, relating? },
 *         blocks: [{ title?, text }], footer?, seed? } -> Promise<Blob PNG>.
 */
export async function renderShareCard(spec) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  try { await document.fonts?.ready; } catch { /* bo qua */ }
  const font = fontFamily();
  background(ctx, spec.seed || Date.now());
  await header(ctx, font, spec.kicker || "");
  ctx.textBaseline = "alphabetic";

  // khong co la bai / que -> chu to hon, dat thap xuong cho can khung
  const visual = Boolean(spec.cards?.length || spec.hexagram);
  const tSize = visual ? 56 : 84;
  const pSize = visual ? 34 : 40;
  let y = visual ? 300 : 460;
  if (spec.question) {
    ctx.font = `italic 400 38px ${font}`;
    for (const line of wrapText(ctx, `“${spec.question}”`, W - PAD * 2, 2)) {
      centered(ctx, line, y, `italic 400 38px ${font}`, "rgba(255,255,255,0.85)");
      y += 54;
    }
    y += 20;
  }
  if (spec.cards?.length) y = await drawCards(ctx, font, spec.cards.slice(0, 10), y) + 10;
  if (spec.hexagram) {
    const hasRel = Boolean(spec.hexagram.relatingValues);
    if (hasRel) {
      const end = drawHexagram(ctx, spec.hexagram.values, W * 0.3, y, 250);
      drawHexagram(ctx, spec.hexagram.relatingValues, W * 0.7, y, 250);
      centered(ctx, "→", y + 170, `300 64px ${font}`, "rgba(255,255,255,0.6)");
      y = end + 10;
    } else y = drawHexagram(ctx, spec.hexagram.values, W / 2, y, 360) + 10;
  }
  if (spec.title) {
    ctx.font = `600 ${tSize}px ${font}`;
    for (const line of wrapText(ctx, spec.title, W - PAD * 2, 2)) {
      centered(ctx, line, y + tSize * 0.9, `600 ${tSize}px ${font}`);
      y += tSize * 1.25;
    }
    y += 10;
  }
  if (spec.subtitle) {
    ctx.font = `400 30px ${font}`;
    for (const line of wrapText(ctx, spec.subtitle, W - PAD * 2, 2)) {
      centered(ctx, line, y + 40, `400 30px ${font}`, "rgba(255,255,255,0.6)");
      y += 44;
    }
    y += 30;
  }
  y += 30;
  // khoi chu: chia phan con lai cho cac khoi, cat bot neu dai
  const bottom = H - 190;
  for (const b of spec.blocks || []) {
    const room = Math.floor((bottom - y - (b.title ? 46 : 0)) / (pSize * 1.45));
    if (room < 2) break;
    y = paragraph(ctx, font, { title: b.title, text: b.text, y, maxLines: Math.min(b.maxLines || 8, room), size: pSize });
  }
  // chan trang
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(PAD, H - 150);
  ctx.lineTo(W - PAD, H - 150);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `400 26px ${font}`;
  ctx.fillText(spec.footer || new Date().toLocaleDateString("vi-VN"), PAD, H - 98);
  ctx.textAlign = "right";
  ctx.fillStyle = "#fff";
  ctx.font = `600 28px ${font}`;
  ctx.fillText(location.host, W - PAD, H - 98);
  ctx.textAlign = "left";
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Không tạo được ảnh"))), "image/png"));
}

/** Chia se anh (Web Share API Level 2 tren dien thoai) hoac tai ve. -> "shared" | "downloaded" | "cancelled". */
export async function shareImage(blob, filename, text = "") {
  const file = new File([blob], filename, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: SITE, text });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
    }
  }
  downloadBlob(blob, filename);
  return "downloaded";
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
