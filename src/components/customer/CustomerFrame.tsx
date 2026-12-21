import Link from "next/link";

export function CustomerFrame({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="border-b border-[#e9e7e2] bg-[#faf9f6]">
        <div className="site-shell flex flex-wrap items-end justify-between gap-6 py-8 md:pb-11">
          <div className="max-w-3xl">
            <h1 className="text-[clamp(1.85rem,4.2vw,3.375rem)] font-semibold leading-[1.14] tracking-[-0.045em] text-ink">
              {title}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-ink-soft md:text-lg">{description}</p>
          </div>
          {action ? (
            action.href.startsWith("tel:") ? (
              <a
                href={action.href}
                className="inline-flex min-h-11 items-center rounded-md border border-[#d4dfe8] px-4 text-[15px] font-semibold text-accent hover:border-accent"
              >
                {action.label}
              </a>
            ) : (
              <Link
                href={action.href}
                className="inline-flex min-h-11 items-center rounded-md border border-[#d4dfe8] px-4 text-[15px] font-semibold text-accent hover:border-accent"
              >
                {action.label}
              </Link>
            )
          ) : null}
        </div>
      </div>
      <div className="site-shell py-9 pb-16">{children}</div>
    </div>
  );
}
