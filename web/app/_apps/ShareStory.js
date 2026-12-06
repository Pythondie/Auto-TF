"use client";

// Nut "Ảnh story": dung anh 9:16 (lib shareCard tai khi bam - khong nang bundle) -> xem truoc -> chia se / tai ve.
//   <ShareStory spec={() => ({ kind, kicker, title, blocks, ... })} filename="tarot" />
import { useEffect, useState } from "react";
import { Download, ImageDown, Share2 } from "lucide-react";
import Button from "../_ui/Button";
import Modal from "../_ui/Modal";
import { toast } from "../_ui/toast";

export default function ShareStory({ spec, filename = "ket-qua", label = "Ảnh story", size = "sm", variant = "ghost" }) {
  const [busy, setBusy] = useState(false);
  const [shot, setShot] = useState(null); // { blob, url }

  useEffect(() => () => { if (shot?.url) URL.revokeObjectURL(shot.url); }, [shot]);

  const build = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { renderShareCard } = await import("../_lib/shareCard");
      const blob = await renderShareCard(typeof spec === "function" ? spec() : spec);
      setShot({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      toast.error("Chưa tạo được ảnh", { description: err?.message || "" });
    } finally {
      setBusy(false);
    }
  };
  const name = `${filename}-${new Date().toISOString().slice(0, 10)}.png`;
  const share = async () => {
    const { shareImage } = await import("../_lib/shareCard");
    const r = await shareImage(shot.blob, name, "Xem tại " + location.host);
    if (r === "downloaded") toast.success("Đã tải ảnh về máy");
  };
  const download = async () => {
    const { downloadBlob } = await import("../_lib/shareCard");
    downloadBlob(shot.blob, name);
  };

  return (
    <>
      <Button size={size} variant={variant} icon={ImageDown} busy={busy} onClick={build} data-testid="share-story">{label}</Button>
      <Modal
        open={Boolean(shot)}
        onClose={() => setShot(null)}
        title="Ảnh story 9:16"
        icon={ImageDown}
        size="sm"
        footer={(
          <>
            <Button size="sm" variant="ghost" icon={Download} onClick={download}>Tải ảnh</Button>
            <Button size="sm" variant="primary" icon={Share2} onClick={share}>Chia sẻ</Button>
          </>
        )}
      >
        {shot && (
          // eslint-disable-next-line @next/next/no-img-element -- anh blob vua ve tren trinh duyet
          <img src={shot.url} alt="Ảnh story kết quả" className="mx-auto max-h-[62vh] w-auto rounded-2xl border border-white/10" />
        )}
      </Modal>
    </>
  );
}
