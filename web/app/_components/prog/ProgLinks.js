// Lien ket tu trang cong cu (/gia-vang, /ty-gia) toi trang programmatic cung nhom - doc registry (lib/registry/programmatic),
// chi liet ke trang dang co du lieu that. Server component, khong JS client.
import { LinkCard } from "../tools/ToolPage";
import { programmaticRefs } from "@/lib/registry/programmatic";
import { CURRENCIES, GOLD_TYPES } from "@/lib/registry/dimensions";
import { loadInputs } from "@/lib/seo/programmatic/server";

const H2 = "font-display text-2xl text-stone-100";

function itemsOf(group, refs) {
  if (group === "gia-vang") {
    return refs.filter((r) => r.pattern === "/gia-vang/[loai-vang]").map((r) => {
      const g = GOLD_TYPES.find((t) => r.path.endsWith(`/${t.slug}`));
      return { href: r.path, label: `Giá ${g?.short ?? r.path}`, note: g?.kind === "thegioi" ? "USD/ounce và quy đổi ra đồng." : `Mua vào, bán ra ${g?.name ?? ""} hôm nay.` };
    });
  }
  return refs.filter((r) => r.pattern === "/ty-gia/[ngoai-te]").map((r) => {
    const c = CURRENCIES.find((x) => r.path.endsWith(`/${x.slug}`));
    return { href: r.path, label: `Tỷ giá ${c?.code ?? ""}`, note: `${c?.name ?? ""} tại các ngân hàng.` };
  });
}

export default async function ProgLinks({ group, title }) {
  const items = itemsOf(group, programmaticRefs(await loadInputs()));
  if (!items.length) return null;
  return (
    <section aria-labelledby={`prog-${group}-h`} className="mt-12">
      <h2 id={`prog-${group}-h`} className={H2}>{title}</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="prog-hub-links">
        {items.map((l) => <LinkCard key={l.href} {...l} />)}
      </ul>
    </section>
  );
}
