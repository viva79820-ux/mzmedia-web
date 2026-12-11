import Link from "next/link";

export function CustomerHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: { href: string; label: string };
}) {
  return (
    <header className="page-hero">
      <div className="site-shell page-hero-inner">
        <div className="page-heading">
          <div className="page-heading-copy">
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
          {action ? (
            <div className="page-heading-actions">
              <Link href={action.href} className="button button-outline">
                {action.label}
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
