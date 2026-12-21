import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";

const links = [
  { href: "/guide", label: "이용 방법" },
  { href: "/lectures", label: "강의" },
  { href: "/mypage", label: "마이페이지" },
  { href: "/privacy", label: "개인정보 처리방침" },
  { href: "/terms", label: "이용약관" },
  { href: "/os/login", label: "직원 로그인" },
] as const;

export function CustomerFooter() {
  return (
    <footer className="site-shell site-footer">
      <Link href="/" className="brand" aria-label="엠지미디어 홈">
        <Image
          className="brand-mark"
          src="/brand/mz-mark.webp"
          alt=""
          width={47}
          height={19}
        />
        <span>엠지미디어</span>
      </Link>
      <div className="footer-company">
        <p>상호 {site.nameKo}</p>
        <p>사업자등록번호 587-09-02186</p>
        <address>{site.address}</address>
        <a href="tel:01047882336" className="footer-phone">
          {site.phone}
        </a>
        <a href={`mailto:${site.email}`}>{site.email}</a>
        <p>팩스 053-657-2337</p>
      </div>
      <nav aria-label="하단 메뉴">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            {link.label}
          </Link>
        ))}
        <a href="tel:01047882336" className="footer-inquiry">
          전화 상담 <span aria-hidden="true">↗</span>
        </a>
      </nav>
    </footer>
  );
}
