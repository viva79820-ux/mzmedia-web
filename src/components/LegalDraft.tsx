import { site } from "@/lib/site";

export const LEGAL_EFFECTIVE_DATE = "2026년 12월 24일";

export function LegalDraft({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="page-hero">
        <div className="site-shell page-hero-inner">
          <div className="page-heading">
            <div className="page-heading-copy">
              <h1>{title}</h1>
              <p>시행일 {LEGAL_EFFECTIVE_DATE}</p>
            </div>
          </div>
        </div>
      </header>
      <div className="site-shell page-content">
        <article className="article-content">{children}</article>
        <p className="legal-contact">
          {site.nameKo} · 대표 {site.representative}
          <br />
          {site.address}
          <br />
          {site.phone} · {site.email}
        </p>
      </div>
    </>
  );
}
