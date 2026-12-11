import { site } from "@/lib/site";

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
              <p>
                {site.nameKo} 회원가입에 넣기 위한 초안입니다. 대표가 확인하고 고치기 전에는 시행
                문서가 아닙니다. 사업자등록번호와 정확한 시행일은 비워 두었습니다.
              </p>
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
