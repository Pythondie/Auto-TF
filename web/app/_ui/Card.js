// Card - be mat kinh theo theme (--glass-bg / --glass-border / --radius-panel / shadow-raised).
//   interactive: nang + glow khi hover/focus (dung cho the bam duoc).
//   CardHeader: icon + tieu de (h2/h3 tuy `level`) + mo ta + vung hanh dong ben phai.
// Thuan CSS -> server component duoc.

// Liquid Glass: lop bong mep tren (--lg-sheen) + bong trong (--lg-inset) + bao hoa mau phia sau 180%
export const CARD_SURFACE = "relative isolate rounded-panel border border-[var(--glass-border)] bg-[var(--glass-bg)] bg-[linear-gradient(180deg,rgb(var(--lg-spec)/var(--lg-sheen)),transparent_45%)] shadow-[var(--lg-inset),var(--shadow-raised)] backdrop-blur-xl backdrop-saturate-[1.8]";

export default function Card({ as: Tag = "section", interactive = false, padding = "p-4", className = "", children, ...props }) {
  return (
    <Tag
      className={[
        CARD_SURFACE,
        padding,
        interactive ? "lift-glow cursor-pointer motion-safe:hover:scale-[1.01]" : "",
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({ icon: Icon, title, description, actions, level = 3, id, className = "" }) {
  const H = `h${level}`;
  return (
    <div className={`mb-3 flex items-start gap-3 ${className}`}>
      {Icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
          <Icon className="size-4 text-accent-300" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <H id={id} className="truncate text-base font-semibold leading-snug text-stone-100">{title}</H>
        {description && <p className="mt-0.5 text-sm leading-normal text-stone-400">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
