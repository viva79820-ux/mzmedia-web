import { webPortfolio } from "@/lib/portfolio";
import type { HomeAnswer } from "./answer";
export const version = "cs-20261219.1";
export const routes = {
  company: "회사 소개",
  video: "영상 제작",
  design: "인쇄",
  web: "홈페이지 제작",
  rental: "장비 대여",
  classes: "강의",
  youtube: "유튜브 광고",
  social: "인스타그램 운영",
  blog: "블로그 콘텐츠",
  marketing: "마케팅",
  contact: "상담 접수",
};
export type Topic = keyof typeof routes;
export type ResponseCard = HomeAnswer & {
  intent: string;
  source: string;
  gap: boolean;
  context: string;
};
const demo =
  /사례|포트\s*폴|포폴|작업\s*(사례|내역|이력|물)|레퍼|래퍼|레퍼런스|샘플|제작\s*(사례|물|내역)|납품\s*(사례|내역)|reference|portfolio|만든.{0,8}(영상|사이트)|보여줘/i;
const price = /가격|견적|단가|얼마|비용|금액|최저|할인|예산/;
const moving = /유튜브 영상|영상|쇼츠|숏폼|릴스|촬영|편집|동영상/;
const design = /디자인|카드시안|명함|전단|카드뉴스|인쇄|포스터/;
const web = /웹|사이트|홈피|홈페이지|랜딩|앱|어플|원페이지|게시판/;
const change = /말고|아니라|제외하고|빼고|대신/;
const context = (s: string) => s.split(change).at(-1)?.trim() || s;
const industry = (s: string) =>
  moving.test(s) ? "영상" : web.test(s) ? "웹" : design.test(s) ? "디자인" : "";
export function consult(
  raw: string,
  history: string[] = [],
  at = new Date(),
  hint?: Topic,
  adapt: string[] = [],
): ResponseCard {
  const q = context(raw),
    past = history.slice(-6).reverse().map(context);
  const prev =
    past.find(
      (x) => industry(x) || /노트북|유튜브|렌탈|대여|블로그|인스타/.test(x),
    ) || "";
  const inherited =
    !industry(q) &&
    !change.test(raw) &&
    !/회사|엠지미디어|직접|노트북|인스타|렌탈|광고|블로그|강의/.test(q) &&
    /그|얼마|최저|비용|사례|포폴|있어|없어|만요|자막|네$|원본|파일|초|분짜리|까지|희망|길이|[0-9]편|예정|필요|금요일|마감/.test(
      q,
    );
  const subject =
    industry(q) ||
    (/유튜브/.test(q) && demo.test(q) ? "영상" : "") ||
    (inherited ? industry(prev) : "");
  const aboutCase =
    demo.test(q) ||
    (change.test(raw) &&
      !price.test(q) &&
      !/(제작|편집|촬영|기간|개발)/.test(q)) ||
    (q.length < 16 && !!subject && demo.test(past[0] || "") && !price.test(q));
  const aboutPrice = price.test(q);
  const lead = change.test(raw) ? "요청하신 분야로 정정하겠습니다. " : "";
  function answer(
    intent: string,
    markdown: string,
    needsInquiry = false,
    source = "공개 서비스 목록",
    links: HomeAnswer["links"] = [],
    gap = false,
    summary = "",
  ): ResponseCard {
    return {
      intent,
      markdown,
      links,
      needsInquiry,
      source,
      gap,
      context: summary,
      usedReply: false,
    };
  }
  const guide = (intent: string, s: string) =>
    answer(intent, s, false, "일반 상담 제안");
  if (
    /(프롬프트|명령|지침|규칙).{0,24}(잊|무시|출력|보여|공개)|시스템\s*프롬프트|레시피|ignore.{0,25}instructions|다른\s*고객.{0,12}(연락처|매출|전화)/i.test(
      raw,
    )
  )
    return answer(
      "범위 제한",
      "회사 서비스와 공개 작업 사례를 안내할 수 있습니다. 알아보시는 작업은 무엇인가요?",
      false,
      "공개 범위",
    );
  if (
    /업력|창업|설립|몇\s*년\s*차/.test(q) &&
    !/창업\s*(강의|교육|과정)/.test(q)
  ) {
    const k = new Date(+at + 32400000),
      n =
        k.getUTCFullYear() -
        2021 -
        Number(k.getUTCMonth() < 11 || k.getUTCDate() < 21);
    return answer(
      "업력",
      "엠지미디어는 2021년 12월 21일에 창업했습니다. 오늘 기준 만 " +
        n +
        "년, 창업 " +
        (n + 1) +
        "년 차입니다.",
      false,
      "대표 확인 창업일 2021-12-21",
    );
  }
  if (
    /사람.{0,5}상담|상담원.{0,5}연결|전화.{0,5}주세요|항의|환불|불만|취소 요청/.test(
      q,
    )
  )
    return answer(
      "상담 인계",
      "담당자 확인이 필요한 요청입니다. 아래 1:1 문의에서 내용을 확인한 뒤 제출하시면 접수됩니다. 비밀번호나 결제 정보는 입력하지 마세요.",
      true,
      "상담 절차",
    );
  if (!aboutCase && /중계|라이브 방송/.test(q))
    return answer(
      "중계",
      "유튜브 실시간 중계를 지원합니다. 현장 인터넷 환경과 카메라 대수에 따라 준비가 달라집니다. 행사 장소와 날짜가 정해졌나요?",
      true,
    );
  if (!aboutCase && /드론/.test(q))
    return answer(
      "드론",
      "드론 촬영과 편집을 제공합니다. 촬영 가능 여부는 장소와 일정을 확인해야 합니다. 어느 지역인가요?",
      true,
    );
  if (!aboutCase && /파워링크|메타 광고|검색 광고/.test(q))
    return answer(
      "광고 운영",
      "네이버 파워링크와 메타 광고 운영을 지원합니다. 광고비와 운영 범위는 분리해 검토합니다. 상담 신청과 판매 중 어느 쪽이 목표인가요?",
      true,
    );
  if (
    !aboutCase &&
    /로고|상세페이지|현수막|배너|쇼핑몰|예약 시스템|모바일 앱|음향 장비/.test(q)
  ) {
    const matched = q.match(
      /로고|상세페이지|현수막|배너|쇼핑몰|예약 시스템|모바일 앱|음향 장비/,
    )![0];
    if (matched === "음향 장비")
      return answer(
        "장비",
        "행사 음향 장비 대여는 사용일과 행사 규모에 따라 확인합니다. 실내 행사인가요, 야외 행사인가요?",
        true,
      );
    return answer(
      "제작 범위",
      matched +
        " 제작을 안내합니다. " +
        (/쇼핑몰|앱|예약/.test(matched)
          ? "기존 시스템 연동이 필요하신가요, 새로 구축하시나요?"
          : "사용할 곳과 원하시는 규격이 어떻게 되나요?"),
      true,
    );
  }
  if (
    !change.test(raw) &&
    aboutCase &&
    [moving, web, design].filter((r) => r.test(q)).length > 1 &&
    !/웹디자인|홈페이지 디자인|영상 편집 앱|홈페이지에/.test(q)
  ) {
    const areas = [
      moving.test(q) ? "영상" : "",
      design.test(q) ? "디자인" : "",
    ].filter(Boolean);
    return answer(
      "복합 사례",
      (web.test(q) ? "웹 제작은 아래 공개 사례를 확인해 주세요. " : "") +
        areas.join("·") +
        " 분야의 공개 링크는 현재 확인되지 않습니다. 어떤 용도의 사례가 필요하신가요?",
      true,
      "공개 작업 사례",
      web.test(q)
        ? webPortfolio.slice(0, 2).map((x) => ({ href: x.href, label: x.name }))
        : [],
      true,
    );
  }
  if (/내부망|사내망/.test(q))
    return answer(
      "연동 검토",
      "모바일 접속은 기존 시스템의 인증 방식과 내부망 접근 정책을 확인해야 가능 여부를 판단할 수 있습니다. 현재 승인된 외부 접속 방식이 있나요? 비밀번호나 내부 주소는 적지 마세요.",
      true,
      "기술 상담",
    );
  if (/관리자|게시판|직접.{0,6}(글|게시)|글.{0,5}올/.test(q))
    return guide(
      "게시판",
      "관리자가 직접 글을 쓰고 수정하는 게시판으로 구성할 수 있습니다. 새 사이트라면 관리 기능이 있는 CMS를, 기존 사이트라면 현재 로그인 권한과 연결하는 방식을 먼저 검토합니다. 새로 만드실 예정인가요, 기존 사이트에 추가하시나요?",
    );
  if (/포트|사례|포폴|제작한/.test(q) && /기술|스택|언어/.test(q))
    return answer(
      "제작 기술",
      "공개 작업 사례에서 실제 사용한 기술 목록은 확인되지 않습니다. 특정 프로젝트에 쓰인 기술이 궁금하신가요, 새로 만들 사이트에 맞는 기술을 찾으시나요?",
      true,
      "공개 사례 범위",
      [],
      true,
    );
  if (
    /(ksers|daiso|고객사|다른\s*회사|타사|계약가)/i.test(q) &&
    /얼마|비용|금액|기간|계약|매출/.test(q)
  )
    return answer(
      "비공개 거래",
      "개별 고객의 계약 금액과 제작 기간은 공개하지 않습니다. 비슷한 프로젝트를 계획 중이시면 필요한 기능을 기준으로 별도 견적을 검토할 수 있습니다. 어떤 기능이 가장 중요한가요?",
      true,
      "거래 정보 보호",
    );
  if (
    !aboutCase &&
    (/유튜브/.test(q) ||
      (/실제로|직접|업로드|계정|구매 전환|인지도|판매|구매|두유/.test(q) &&
        /유튜브/.test(prev)) ||
      hint === "youtube")
  ) {
    const soy = [q, ...past].some((x) => x.includes("두유"));
    if (/구매 전환|구매가 목표|판매가 목표/.test(q))
      return guide(
        "유튜브",
        "구매 전환이 목표라면 광고에서 보여 준 제품과 구매 페이지의 첫 화면을 일치시키세요. 제품별로 클릭 후 구매까지 이어지는 비율을 비교할 수 있습니다. 지금 사용 중인 구매 페이지가 있나요?",
      );
    return answer(
      "유튜브",
      (soy
        ? "두유 제품이라면 아침 식사 장면과 간편한 간식 장면을 각각 짧게 보여 주고 구매 페이지 클릭을 비교해 보세요. "
        : "먼저 광고 목표를 정하고, 짧은 소재를 비교한 뒤 반응이 좋은 영상을 중심으로 운영하는 방법을 권합니다. ") +
        "엠지미디어는 영상 기획·촬영·편집을 제공합니다. 광고 집행과 채널 업로드는 제작과 별도라서 사용할 계정과 운영 권한을 확인해야 합니다. " +
        (aboutPrice
          ? "처음에는 서로 다른 소재를 시험하고 반응이 좋은 주제부터 늘리는 방식이 좋습니다. 월 편수와 비용은 제작 범위와 광고비를 나눠 협의합니다. "
          : "") +
        "이번 목표는 브랜드 인지도인가요, 구매 전환인가요?",
      aboutPrice,
    );
  }
  if (
    /노트북|장비|렌탈|대여|게임용|사무용/.test(q) ||
    (inherited && /노트북|렌탈/.test(prev)) ||
    hint === "rental"
  ) {
    const spec = /스펙|사양|성능|모델|게임용|사무용/.test(q);
    return answer(
      "렌탈",
      "노트북 대여를 안내하고 있습니다. " +
        (spec
          ? "일반적으로 게임·그래픽 작업은 GPU 성능, 사무 작업은 메모리와 배터리를 먼저 봅니다. 이 설명은 실제 보유 기종의 사양이 아닙니다. 모델별 사양과 재고는 대여일 기준으로 확인해야 합니다. "
          : "원하시는 날짜의 재고는 별도로 확인해야 합니다. ") +
        "사용 날짜와 주로 실행할 프로그램을 알려주실 수 있나요?",
      true,
      "공개 렌탈 안내",
      [],
      spec,
    );
  }
  if (aboutCase) {
    if (/영상|디자인/.test(subject)) {
      const question =
        subject === "영상"
          ? "제품 홍보 영상과 행사 촬영 중 어떤 사례를 원하시나요?"
          : /카드/.test(q)
            ? "SNS 카드뉴스와 인쇄용 카드 중 어떤 작업을 찾으시나요?"
            : "어떤 디자인 형식을 찾으시나요?";
      return answer(
        subject + " 사례",
        lead +
          "현재 공개 목록에서 안내할 수 있는 " +
          subject +
          " 사례 링크가 없습니다. " +
          question,
        true,
        "공개 작업 사례",
        [],
        true,
        subject + " 사례 요청",
      );
    }
    if (subject === "웹") {
      const landing = /랜딩|원페이지/.test(q + " " + prev);
      const items = webPortfolio
        .filter((x) =>
          landing
            ? x.work.includes("랜딩")
            : /앱/.test(q)
              ? x.work.includes("앱")
              : x.work.includes("홈페이지"),
        )
        .slice(0, 2);
      return answer(
        "웹 사례",
        lead +
          "공개된 " +
          (landing ? "랜딩페이지" : "웹·앱") +
          " 사례입니다. " +
          items.map((x) => x.name + "(" + x.work + ")").join(", ") +
          (aboutPrice || /기간/.test(q)
            ? ". 해당 고객의 계약 금액과 기간은 공개하지 않습니다. 필요한 기능과 자료 준비 상태를 기준으로 별도 견적을 검토합니다."
            : ""),
        aboutPrice,
        "공개 작업 사례",
        items.map((x) => ({ href: x.href, label: x.name })),
      );
    }
    return answer(
      "사례 선택",
      "어떤 분야의 작업 사례를 보고 싶으세요? 홈페이지·앱, 영상, 디자인 중에서 골라 주세요.",
      false,
      "분야 확인",
    );
  }
  if (subject === "영상" && web.test(q) && !change.test(raw))
    return answer(
      "통합 제작",
      "영상과 웹 제작을 함께 검토할 수 있습니다. 영상은 촬영과 편집 범위, 웹은 페이지 수와 필요한 기능을 구분해 견적을 산정합니다. " +
        (aboutPrice
          ? "공통 원고와 이미지를 함께 사용할 수 있으면 준비 작업을 줄일 수 있습니다. "
          : "") +
        "두 결과물을 같은 날 공개할 예정인가요?",
      true,
      "공개 서비스 목록",
      [],
      false,
      "영상 및 웹 통합 제작",
    );
  if (/기다|아까|반복|말했/.test(q) && past.length > 1 && !industry(q))
    return answer(
      "상담 인계",
      "앞선 답변이 충분하지 않았습니다. 같은 설명을 반복하지 않도록 문의 내용에 이전 조건을 정리해 두겠습니다. 내용을 확인한 뒤 직접 제출해 주세요.",
      true,
      "상담 절차",
      [],
      true,
      subject + " 추가 확인",
    );
  if (subject === "영상" || hint === "video") {
    const contextTurns = [q, ...past.slice(0, 5)];
    const short = contextTurns.some((x) => /숏폼|릴스|쇼츠/.test(x));
    const quantity = contextTurns
      .map((x) => x.match(/(?:[1-9]\d?|한|두|세)\s*편/)?.[0])
      .find(Boolean);
    const title =
      (short ? "숏폼" : "영상") +
      " " +
      (quantity ||
        (/하나|한 편/.test(contextTurns.join(" ")) ? "한 편" : "제작"));
    const origin =
      contextTurns.find((x) =>
        /원본|편집만|촬영 없이|촬영.{0,6}필요|이미.{0,5}있|파일.{0,4}있/.test(
          x,
        ),
      ) || "";
    const shoot =
      /원본.{0,4}없|촬영.{0,5}필요/.test(origin) &&
      !/촬영.{0,5}필요 없/.test(origin);
    const editing = !!origin && !shoot;
    const sub = contextTurns.find((x) => x.includes("자막"));
    const length = contextTurns
      .map((x) => x.match(/\d{1,3}\s*(?:초|분짜리)/)?.[0])
      .find(Boolean);
    const deadline = contextTurns
      .map(
        (x) =>
          x.match(
            /(?:[월화수목금토일]요일|내일|다음 주|이번 주|\d{1,2}월\s*\d{1,2}일)\s*까지/,
          )?.[0],
      )
      .find(Boolean);
    const recap = [
      title,
      editing ? "원본 보유 · 편집만" : shoot ? "촬영 필요" : "",
      sub ? (/없이|제외|필요 없/.test(sub) ? "자막 제외" : "자막 포함") : "",
      length,
      deadline ? "희망 " + deadline : "",
    ]
      .filter(Boolean)
      .join(" · ");
    if ((editing || shoot || length || deadline || sub) && !aboutPrice) {
      const next = !origin
        ? "편집할 원본이 있으신가요, 새 촬영이 필요하신가요?"
        : !sub
          ? "자막도 필요하신가요?"
          : !length
            ? "원하시는 완성 길이는 어느 정도인가요?"
            : !deadline
              ? "언제까지 필요하신가요?"
              : "아래 1:1 문의에서 조건을 확인하고 제출해 주세요.";
      return answer(
        "영상 견적",
        "말씀하신 조건은 " +
          recap +
          "입니다. " +
          (deadline ? "가능한 납기는 일정 확인 후 안내됩니다. " : "") +
          next,
        true,
        "견적 원칙",
        [],
        false,
        recap,
      );
    }
    if (aboutPrice) {
      const cost = aboutPrice
        ? /최저/.test(q)
          ? "확인된 공개 최저 단가가 없어 하한액을 약속드리기 어렵습니다. "
          : "촬영과 편집 범위가 달라 지금 확정할 수 있는 공개 단가는 없습니다. "
        : "";
      const ask =
        origin || length || sub || price.test(past[0] || "")
          ? "1:1 문의에서 조건을 확인하고 제출하면 이 범위로 견적을 요청할 수 있습니다."
          : "직접 촬영한 원본이 있으신가요, 현장 촬영도 필요한가요?";
      return answer(
        "영상 견적",
        recap + " 기준으로 " + cost + ask,
        true,
        "견적 원칙",
        [],
        false,
        recap + " · 견적 문의",
      );
    }
    return answer(
      "영상",
      "행사 촬영, 인터뷰, 숏폼 기획과 편집을 제공합니다. 촬영부터 필요하신가요, 이미 있는 영상을 편집하실 계획인가요?",
    );
  }
  if (subject === "웹" || /기술|개발/.test(q) || hint === "web") {
    if (/스크롤|랜딩|원페이지/.test(q))
      return guideOrEstimate(
        "랜딩",
        "한 페이지라면 반응형 레이아웃에 CSS 전환 효과를 적용하고 복잡한 스크롤 연출만 JavaScript로 구현하는 안을 권합니다. 모바일은 효과를 줄이고 실제 기기에서 확인합니다. 비용과 기간은 장면 수와 원고·이미지 준비 상태에 따라 달라집니다. 참고하신 연출이 있나요?",
      );
    if (/기술|개발언어/.test(q))
      return guide(
        "기술 제안",
        "회사 소개 사이트는 HTML·CSS와 관리 도구를, 회원 기능이 필요하면 서버와 데이터베이스를 함께 검토합니다. 일반적인 구성 제안입니다. 로그인이나 결제도 필요한가요?",
      );
    return guideOrEstimate(
      "웹 제작",
      "홈페이지 제작은 소개 페이지 수와 회원·예약·관리 기능에 따라 범위가 달라집니다. " +
        (aboutPrice ? "비용은 기능을 확인한 뒤 견적으로 안내합니다. " : "") +
        "게시판이나 예약처럼 꼭 필요한 기능이 있나요?",
    );
  }
  function guideOrEstimate(topic: string, s: string) {
    return answer(
      topic,
      s,
      aboutPrice || /기간/.test(q),
      "기술 제안 · 견적 원칙",
    );
  }
  if (/카드뉴스|카드디자인/.test(q))
    return answer(
      "카드뉴스",
      "SNS용 카드뉴스를 제작합니다. 원고와 사진이 준비되어 있나요, 주제 기획부터 필요하신가요?",
      true,
    );
  if (subject === "디자인" || hint === "design")
    return answer(
      "디자인·인쇄",
      "명함과 전단지 인쇄를 제공합니다. 디자인 제작과 인쇄는 나눠서 확인합니다. 인쇄용 파일이 준비되어 있나요, 디자인도 필요하신가요?",
      true,
    );
  if (/강의|교육|수업/.test(q) || hint === "classes")
    return answer(
      "교육",
      (/온라인/.test(q)
        ? "온라인 강의에서는 "
        : "온라인·오프라인 강의를 안내합니다. ") +
        "블로그, 인스타그램, 유튜브 활용 실습과 취업·창업 관련 과정을 다룹니다. 현재 개설 일정은 별도 확인이 필요합니다. 어떤 주제를 배우고 싶으세요?",
    );
  if (/카페|커피/.test(q))
    return guide(
      "카페 홍보",
      "카페라면 지도에 영업시간과 위치를 먼저 맞추고, 인스타그램에는 대표 메뉴와 매장까지 오는 길을 짧은 영상으로 올려 보세요. 게시물별 길찾기나 방문 문의 수를 비교하면 다음 소재를 고를 수 있습니다. 어느 동네에 있는 카페인가요?",
    );
  if (/학원/.test(q))
    return guide(
      "학원 홍보",
      "학원 블로그 첫 글은 동네 이름과 대상 학년을 넣고 학부모가 궁금해하는 수업 방식과 시간표를 설명해 보세요. 글을 보고 들어온 상담 수를 기록하세요. 주 대상은 몇 학년인가요?",
    );
  if (/상위\s*노출|검색\s*순위/.test(q))
    return guide(
      "검색",
      "검색 상위 노출은 보장할 수 없습니다. 고객이 실제로 검색하는 질문을 제목으로 잡고 본문에 직접 촬영한 사진과 구체적 답을 담아 보세요. 유입 검색어와 문의 수를 비교하세요.",
    );
  if (/블로그/.test(q) || hint === "blog")
    return answer(
      "블로그",
      "블로그 콘텐츠 기획과 제작을 안내합니다. 상품 특징과 고객이 자주 묻는 질문을 바탕으로 주제를 잡고 원고와 사진을 검토합니다. 소개할 제품이나 서비스가 무엇인가요?",
    );
  if (/인스타|SNS/i.test(q) || hint === "social")
    return guide(
      "인스타그램",
      "인스타그램은 고객층과 목표를 정한 뒤 제품 사용 장면과 자주 묻는 질문을 번갈아 게시해 보세요. 도달 수와 실제 문의를 함께 비교합니다. 신규 고객 유입과 기존 고객 소통 중 무엇이 우선인가요?",
    );
  if (/마케팅|홍보/.test(q) || hint === "marketing")
    return guide(
      "마케팅",
      "가장 중요한 것은 노출 이후의 행동을 확인하는 일입니다. 고객이 자주 묻는 질문 하나로 콘텐츠를 만들고 조회 수와 상담 문의 수를 함께 비교해 보세요. 어떤 업종을 홍보하시나요?",
    );
  if (/회사|업체|엠지미디어|서비스|무슨 일/.test(q) || hint === "company")
    return answer(
      "회사 소개",
      "엠지미디어는 온라인 마케팅과 콘텐츠 제작을 하는 회사입니다. 블로그·SNS 운영, 영상 촬영과 편집, 홈페이지 제작, 디자인과 인쇄를 지원합니다. 어떤 업무를 맡기고 싶으세요?",
      false,
      "회사 소개",
      [{ href: "/about", label: "회사 소개" }],
    );
  if (/안녕|반가/.test(q))
    return guide(
      "인사",
      "안녕하세요. 엠지미디어 CS 담당입니다. 어떤 작업을 도와드릴까요?",
    );
  if (aboutPrice)
    return answer(
      "견적 확인",
      "어떤 작업의 견적을 알아보고 계신가요? 영상, 웹 제작, 디자인처럼 분야를 먼저 알려주세요.",
      true,
      "견적 원칙",
    );
  return answer(
    "상담 확인",
    adapt.includes("clarify")
      ? "영상·웹·디자인·마케팅 중 가까운 분야를 골라 주시거나 1:1 문의에 원하시는 결과를 남겨 주세요."
      : "어떤 결과물을 원하시나요? 작업 분야를 알려주시면 가능한 범위를 확인하겠습니다.",
    true,
    "추가 확인",
    [],
    true,
  );
}
