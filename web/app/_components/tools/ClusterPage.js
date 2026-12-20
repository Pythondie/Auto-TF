// Trang cum cong cu (Phase 2 §2.3): /tai-chinh, /anh-pdf - liet ke cong cu (tu registry) + ~300 chu mo ta + lien ket noi bo.
import JsonLd from "../JsonLd";
import ToolShell from "./ToolShell";
import { LinkCard } from "./ToolPage";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { clusterById, toolsInCluster } from "@/lib/tools/registry";
import { clusterLd } from "@/lib/tools/ld";

const H2 = "font-display text-2xl text-stone-100";

export default function ClusterPage({ id }) {
  const cluster = clusterById(id);
  const tools = toolsInCluster(id);
  const [lead, ...rest] = cluster.body;
  return (
    <ToolShell kicker={`${SITE_NAME} · Cụm công cụ`} title={cluster.h1} crumbs={[{ name: cluster.name }]}>
      <JsonLd data={clusterLd(cluster, tools, SITE_URL)} />
      <p className="max-w-3xl text-lg leading-relaxed text-stone-300">{lead}</p>

      <section aria-labelledby="ds-h" className="mt-10">
        <h2 id="ds-h" className={H2}>Công cụ trong nhóm</h2>
        {tools.length > 0 ? (
          <ul className="lg-stagger mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="cluster-tools">
            {tools.map((t) => <LinkCard key={t.slug} href={`/${t.slug}`} label={t.name} note={t.description} icon={t.icon} />)}
          </ul>
        ) : (
          <p className="mt-4 text-stone-400" data-testid="cluster-empty">Các công cụ của nhóm này đang được xây dựng và sẽ xuất hiện tại đây khi sẵn sàng.</p>
        )}
      </section>

      <section aria-labelledby="gt-h" className="cv-auto mt-12 max-w-3xl">
        <h2 id="gt-h" className={H2}>Về nhóm công cụ này</h2>
        <div className="mt-4 space-y-3 leading-relaxed text-stone-300">
          {rest.map((p) => <p key={p.slice(0, 40)}>{p}</p>)}
        </div>
      </section>

      {cluster.extra.length > 0 && (
        <section aria-labelledby="khac-h" className="mt-12">
          <h2 id="khac-h" className={H2}>Tiện ích khác trên Sảnh</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cluster.extra.map((l) => <LinkCard key={l.href} {...l} />)}
          </ul>
        </section>
      )}
    </ToolShell>
  );
}
