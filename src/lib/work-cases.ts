import { portfolioHost, webPortfolio } from "@/lib/portfolio";

const presentation: Record<string, { slug: string; note: string; image: string }> = {
  "https://ksers.kr/2027": {
    slug: "ksers",
    note: "학회 정보를 안내하는 홈페이지와 마이페이지를 제작했습니다.",
    image: "/work/ksers.webp",
  },
  "https://daiso.or.kr/": {
    slug: "daiso",
    note: "학회 정보를 담는 공개 홈페이지 제작 사례입니다.",
    image: "/work/daiso.png",
  },
  "https://www.saigyul.com/": {
    slug: "saigyul",
    note: "사이결의 홈페이지와 앱을 제작한 사례입니다.",
    image: "/work/saigyul.webp",
  },
  "https://jjokjipge-webapp.vercel.app/": {
    slug: "jjokjipge",
    note: "쪽집게천사의 공개 홈페이지 제작 사례입니다.",
    image: "/work/jjokjipge.webp",
  },
  "https://allvocalstudio.com/": {
    slug: "allvocal",
    note: "올보컬스튜디오의 수업과 브랜드를 소개하는 랜딩페이지입니다.",
    image: "/work/allvocal.webp",
  },
  "https://www.mzmedia.co.kr/": {
    slug: "mzmedia",
    note: "엠지미디어의 서비스와 상담 창구를 소개하는 홈페이지입니다.",
    image: "/work/mzmedia.webp",
  },
};

export const workCases = webPortfolio.map((item) => {
  const extra = presentation[item.href];
  if (!extra) {
    throw new Error(`missing work presentation for ${item.href}`);
  }
  return {
    ...item,
    ...extra,
    host: portfolioHost(item.href),
  };
});

export type WorkCase = (typeof workCases)[number];

const featured = new Set(["ksers", "saigyul", "allvocal"]);

export function featuredWorkCases() {
  return workCases.filter((item) => featured.has(item.slug));
}

export function workCaseBySlug(slug: string) {
  return workCases.find((item) => item.slug === slug) ?? null;
}
