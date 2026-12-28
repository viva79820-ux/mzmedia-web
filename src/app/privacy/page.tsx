import type { Metadata } from "next";
import { LEGAL_EFFECTIVE_DATE, LegalDraft } from "@/components/LegalDraft";

export const metadata: Metadata = {
  title: "개인정보 처리방침",
  description: "엠지미디어 홈페이지 회원가입과 1:1 문의의 개인정보 처리방침입니다.",
};

export default function PrivacyPage() {
  return (
    <LegalDraft title="개인정보 처리방침">
      <p>
        엠지미디어(대표 김영우, 사업자등록번호 587-09-02186, 이하 “회사”)는 홈페이지(mzmedia.co.kr) 회원가입 및 1:1 문의 서비스 제공을 위하여 아래와 같이 개인정보를 처리합니다.
      </p>
      <section>
        <h2 className="text-base font-bold text-ink">1. 개인정보의 처리 목적</h2>
        <p className="mt-2">
          회사는 회원 식별 및 계정 관리, 1:1 문의 접수 및 답변, 마이페이지 문의 현황 제공을 위하여 개인정보를 처리합니다. 회사는 해당 정보로 동의 없는 광고성 문자·이메일을 자동 발송하지 않으며, 다른 고객의 답변에 회원의 개인정보나 매출 정보를 포함하지 않습니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">2. 수집하는 개인정보 항목</h2>
        <ul className="mt-2 list-disc pl-5">
          <li>회원가입: 아이디, 비밀번호(단방향 암호화 저장), 성함, 전화번호, 이메일</li>
          <li>1:1 문의: 상호, 문의 내용, 접수 시각, 답변 및 답변 시각</li>
        </ul>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">3. 개인정보의 보유 및 이용 기간</h2>
        <p className="mt-2">
          회원 정보는 회원 탈퇴 또는 삭제 요청 시까지 보유·이용합니다. 1:1 문의 및 답변 기록은 상담 종료 후 3년간 보관 후 파기합니다(관계 법령에 따른 별도 보관 의무가 있는 경우 해당 기간 준수).
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">4. 개인정보의 제3자 제공</h2>
        <p className="mt-2">
          회사는 회원의 개인정보를 판매하지 않으며, 법령에 따른 요청이 없는 한 이용자의 동의 없이 제3자에게 제공하지 않습니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">5. 개인정보 처리의 위탁</h2>
        <p className="mt-2">
          회사는 안정적인 홈페이지 운영 및 문의 기록 보관을 위하여 서버·데이터베이스 인프라를 외부에 위탁할 수 있으며, 수탁사 및 위탁 업무 내용은 아래와 같습니다.
        </p>
        <ul className="mt-2 list-disc pl-5">
          <li>Vercel Inc.: 홈페이지 서버 호스팅 및 운영</li>
          <li>Prisma Data, Inc.: 데이터베이스(Prisma Postgres) 운영, 회원 정보 및 문의 기록 보관</li>
        </ul>
        <p className="mt-2">위 수탁사는 해외 사업자이며, 개인정보는 아래와 같이 국외에서 처리·보관됩니다.</p>
        <ul className="mt-2 list-disc pl-5">
          <li>이전 근거: 개인정보 보호법 제28조의8 제1항 제3호(계약의 체결 및 이행을 위한 처리위탁·보관)</li>
          <li>이전 항목: 위 2항의 개인정보 항목</li>
          <li>이전 국가: 일본(도쿄 리전), 수탁사 소재 국가는 미국</li>
          <li>이전 시기 및 방법: 회원가입 및 서비스 이용 시 정보통신망을 통한 전송</li>
          <li>이전받는 자 및 연락처: Vercel Inc.(privacy@vercel.com), Prisma Data, Inc.(dpo@prisma.io)</li>
          <li>이용 목적 및 보유 기간: 위 위탁 업무 수행, 위 3항의 보유 기간 또는 위탁계약 종료 시까지</li>
          <li>이전 거부 방법 및 효과: 아래 7항의 연락처로 거부를 요청할 수 있으며, 거부할 경우 회원가입 및 1:1 문의 이용이 제한될 수 있습니다.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">6. 이용자의 권리와 행사 방법</h2>
        <p className="mt-2">
          이용자는 언제든지 자신의 개인정보에 대한 열람·정정·삭제·처리정지를 요청할 수 있으며, 개인정보 수집·이용 동의를 거부할 수 있습니다. 다만 동의를 거부할 경우 회원가입 및 1:1 문의 이용이 제한될 수 있습니다. 위 요청은 아래 개인정보 보호책임자 연락처로 접수합니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">7. 개인정보 보호책임자 및 문의처</h2>
        <ul className="mt-2 list-disc pl-5">
          <li>개인정보 보호책임자: 김영우(대표)</li>
          <li>전화: 010-4788-2336</li>
          <li>이메일: mzm79820@gmail.com</li>
          <li>팩스: 053-657-2337</li>
          <li>주소: 대구광역시 중구 달구벌대로 1992-16, 2층</li>
        </ul>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">부칙</h2>
        <p className="mt-2">본 개인정보 처리방침은 {LEGAL_EFFECTIVE_DATE}부터 시행합니다.</p>
      </section>
    </LegalDraft>
  );
}
