// Card - be mat kinh theo theme (--glass-bg / --glass-border / --radius-panel / shadow-raised).
//   interactive: nang + glow khi hover/focus (dung cho the bam duoc).
//   CardHeader: icon + tieu de (h2/h3 tuy `level`) + mo ta + vung hanh dong ben phai.
// Thuan CSS -> server component duoc.

// Liquid Glass level 1 (app/glass.css): blur 16 + saturate 180% + specular bam con tro + hairline gradient + noise.
export const CARD_SURFACE = "lg rounded-[var(--glass-radius-lg)]";

export default function Card({ as: Tag = "section", interactive = false, padding = "p-4", className = "", children, ...props }) {
  return (
    <Tag
      data-glass-interactive={interactive ? "" : undefined}
      className={[
        CARD_SURFACE,
        padding,
        interactive ? "lg-i cursor-pointer" : "",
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
