import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./catalog.module.css";
import type { WorkCase } from "@/lib/work-cases";

export function CatalogShell({
  children,
  hub = false,
}: {
  children: ReactNode;
  hub?: boolean;
}) {
  return <div className={hub ? `${styles.page} ${styles.hub}` : styles.page}>{children}</div>;
}

export function CatalogHero({
  title,
  description,
  crumbs = [],
  actions,
}: {
  title: string;
  description?: string;
  crumbs?: { href: string; label: string }[];
  actions?: ReactNode;
}) {
  const trail = [{ href: "/", label: "홈" }, ...crumbs];
  return (
    <section className={styles.hero}>
      <div className={`${styles.shell} ${styles.heroInner}`}>
        <nav className={styles.trail} aria-label="현재 위치">
          {trail.flatMap((crumb) => [
            <Link key={crumb.href} href={crumb.href}>
              {crumb.label}
            </Link>,
            <span key={`${crumb.href}-slash`} className={styles.slash} aria-hidden="true">
              /
            </span>,
          ])}
          <span className={styles.current} aria-current="page">
            {title}
          </span>
        </nav>
        <div className={styles.heading}>
          <div className={styles.copy}>
            <h1>{title}</h1>
            {description ? <p>{description}</p> : null}
          </div>
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </div>
      </div>
    </section>
  );
}

export function CatalogButton({
  href,
  children,
  tone = "primary",
  external = false,
}: {
  href: string;
  children: ReactNode;
  tone?: "primary" | "outline";
  external?: boolean;
}) {
  const className = `${styles.button} ${tone === "primary" ? styles.primary : styles.outline}`;
  if (external) {
    return (
      <a className={className} href={href} target="_blank" rel="noopener noreferrer">
        {children} <span aria-hidden="true">↗</span>
      </a>
    );
  }
  if (href.startsWith("tel:") || href.startsWith("mailto:")) {
    return (
      <a className={className} href={href}>
        {children} <span aria-hidden="true">↗</span>
      </a>
    );
  }
  return (
    <Link className={className} href={href}>
      {children} <span aria-hidden="true">↗</span>
    </Link>
  );
}

export function CatalogTextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className={styles.textLink} href={href}>
      {children} <span aria-hidden="true">↗</span>
    </Link>
  );
}

export function CatalogContent({ children }: { children: ReactNode }) {
  return <div className={`${styles.shell} ${styles.content} ${styles.stack}`}>{children}</div>;
}

export function CategoryNav({
  categories,
  active = "",
}: {
  categories: { slug: string; name: string }[];
  active?: string;
}) {
  const items = [
    { href: "/services", label: "전체", slug: "" },
    ...categories.map((category) => ({
      href: `/services/${category.slug}`,
      label: category.name,
      slug: category.slug,
    })),
    { href: "/rental", label: "장비 렌탈", slug: "rental" },
  ];
  return (
    <nav className={styles.nav} aria-label="서비스 카테고리">
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.slug === active ? "page" : undefined}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function ServiceCard({
  href,
  title,
  description,
  note,
}: {
  href: string;
  title: string;
  description: string;
  note?: string;
}) {
  return (
    <Link className={styles.card} href={href}>
      <span className={styles.arrow} aria-hidden="true">
        ↗
      </span>
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {note ? <span className={styles.note}>{note}</span> : null}
    </Link>
  );
}

export function SectionTop({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className={styles.sectionTop}>
      <h2>{title}</h2>
      {action}
    </div>
  );
}

const artTone = [styles.art, `${styles.art} ${styles.indigo}`, `${styles.art} ${styles.sand}`];

export function WorkGrid({ items }: { items: WorkCase[] }) {
  return (
    <div className={styles.work}>
      {items.map((item, index) => (
        <Link key={item.slug} className={styles.project} href={`/work/${item.slug}`}>
          <div className={artTone[index % artTone.length]}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.image} alt={`${item.name} 홈페이지 화면`} />
          </div>
          <div className={styles.info}>
            <div>
              <h3>{item.name}</h3>
              <p>{item.work}</p>
            </div>
            <span className={styles.bubble} aria-hidden="true">
              ↗
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className={styles.facts}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export { styles };
