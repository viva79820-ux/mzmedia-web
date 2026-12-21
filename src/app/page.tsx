import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "마케팅부터 제작까지 한 팀으로",
  description:
    "온라인 마케팅, 영상, 디자인, 웹·앱 개발까지. 기획부터 제작과 운영까지 엠지미디어가 함께합니다.",
};

const jumps = [
  { href: "/services/online-marketing", label: "온라인 마케팅" },
  { href: "/services/video", label: "영상·중계" },
  { href: "/services/design-print", label: "디자인·인쇄" },
  { href: "/services/web-it", label: "웹·앱·AI 개발" },
  { href: "/rental", label: "장비 렌탈" },
] as const;

const cases = [
  {
    href: "/work/ksers",
    title: "KSERS 학회",
    text: "학회 홈페이지·마이페이지",
    image: "/images/work/ksers.webp",
    alt: "KSERS 학회 홈페이지의 메인 화면",
    tone: "project-sky",
  },
  {
    href: "/work/saigyul",
    title: "사이결",
    text: "홈페이지·앱",
    image: "/images/work/saigyul.webp",
    alt: "사이결 서비스의 메인 화면",
    tone: "project-indigo",
  },
  {
    href: "/work/allvocal",
    title: "올보컬스튜디오",
    text: "랜딩페이지",
    image: "/images/work/allvocal.webp",
    alt: "올보컬스튜디오 랜딩페이지의 메인 화면",
    tone: "project-sand",
  },
] as const;

const services = [
  {
    href: "/services/online-marketing",
    title: "온라인 마케팅",
    text: "블로그·SNS 운영, 광고, 콘텐츠 제작",
  },
  {
    href: "/services/video",
    title: "영상 촬영·편집",
    text: "기업 홍보, 행사 기록, 숏폼 제작",
  },
  {
    href: "/services/design-print",
    title: "디자인·인쇄",
    text: "브랜드, 상세페이지, 발표자료, 인쇄물",
  },
  {
    href: "/services/web-it",
    title: "웹·앱·AI 개발",
    text: "홈페이지, 랜딩페이지, 앱, 업무 자동화",
  },
  {
    href: "/services/youtube-live",
    title: "유튜브 실시간 중계",
    text: "행사, 학회, 강연 라이브 방송",
  },
  {
    href: "/rental",
    title: "장비 렌탈",
    text: "노트북, 모니터, 행사·방송 장비",
  },
] as const;

export default function HomePage() {
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="site-shell hero-inner">
          <div className="hero-copy">
            <h1 id="hero-title">
              마케팅부터 제작까지
              <span className="hero-accent">한 팀으로.</span>
            </h1>
            <p>
              온라인 마케팅, 영상, 디자인, 웹·앱 개발까지.
              <br />
              기획부터 제작과 운영까지 함께합니다.
            </p>
            <div className="hero-actions">
              <a href="tel:01047882336" className="button button-ask">
                전화 상담
                <span className="hero-call-phone">010-4788-2336</span>
                <span aria-hidden="true">↗</span>
              </a>
              <Link href="#work" className="text-link">
                작업 사례 보기 <span aria-hidden="true">↓</span>
              </Link>
            </div>
          </div>
          <figure className="hero-image">
            <Image
              src="/images/studio-hero-v2.webp"
              alt="자연광이 들어오는 밝은 작업실의 카메라, 모니터, 인쇄 시안"
              width={1536}
              height={1024}
              priority
            />
          </figure>
        </div>
        <nav className="site-shell service-jumps" aria-label="서비스 바로가기">
          {jumps.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label} <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
      </section>

      <section className="site-shell work" id="work" aria-labelledby="work-title">
        <div className="section-heading">
          <h2 id="work-title">대표 작업 사례</h2>
          <Link href="/work" className="text-link">
            전체 사례 보기 <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="work-grid">
          {cases.map((item) => (
            <Link key={item.href} href={item.href} className="project">
              <div className={`project-art ${item.tone}`}>
                <Image src={item.image} alt={item.alt} width={930} height={561} />
              </div>
              <div className="project-info">
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
                <span className="project-arrow" aria-hidden="true">
                  ↗
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="service-section" id="services" aria-labelledby="service-title">
        <div className="site-shell services">
          <div className="section-heading">
            <h2 id="service-title">서비스</h2>
            <Link href="/services" className="text-link">
              서비스 전체 보기 <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className="service-grid">
            {services.map((item) => (
              <Link key={item.href} href={item.href} className="service-card">
                <span className="service-arrow" aria-hidden="true">
                  ↗
                </span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
