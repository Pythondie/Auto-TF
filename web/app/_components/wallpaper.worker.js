/* Worker ve anh nen (OffscreenCanvas): tai + giai ma + ve anh hoan toan ngoai luong chinh.
 * Luong chinh chi chuyen canvas sang day 1 lan -> khong con task dai ~50-150 ms luc anh nen hien (TBT / giat cuon).
 * Tin nhan vao:  { canvas, url, w, h }  (lan dau)  ·  { w, h }  (doi kich thuoc cua so)
 * Tin nhan ra:   { ok: true } khi da ve  ·  { ok: false } khi loi (luong chinh chuyen sang Trai Dat). */
let canvas = null;
let bitmap = null;

function paint(w, h) {
  if (!canvas || !bitmap) return;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("no 2d");
  const s = Math.max(w / bitmap.width, h / bitmap.height);
  const dw = bitmap.width * s;
  const dh = bitmap.height * s;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (w - dw) / 2, (h - dh) / 2, dw, dh);
  // Lop toi rat nhe (dam hon o day - noi co Dock) -> chu / icon trang van doc ro tren anh sang (giong ban luong chinh)
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "rgba(0,0,0,0.18)");
  g.addColorStop(0.55, "rgba(0,0,0,0.12)");
  g.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

self.onmessage = async (e) => {
  const { canvas: c, url, w, h } = e.data || {};
  try {
    if (c) {
      canvas = c;
      // Accept ro rang: bo toi uu anh tra AVIF / WebP (fetch mac dinh gui */* -> nhan file goc nang gap nhieu lan)
      const res = await fetch(url, { headers: { Accept: "image/avif,image/webp,image/*;q=0.8" }, credentials: "same-origin" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      bitmap = await createImageBitmap(await res.blob());
      paint(w, h);
      self.postMessage({ ok: true });
    } else if (w && h) {
      paint(w, h);
    }
  } catch {
    self.postMessage({ ok: false });
  }
};
