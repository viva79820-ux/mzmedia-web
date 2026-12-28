import type { Metadata } from "next";
import { LEGAL_EFFECTIVE_DATE, LegalDraft } from "@/components/LegalDraft";

export const metadata: Metadata = {
  title: "이용약관",
  description: "엠지미디어 홈페이지 이용약관입니다.",
};

export default function TermsPage() {
  return (
    <LegalDraft title="이용약관">
      <section>
        <h2 className="text-base font-bold text-ink">제1조 (목적)</h2>
        <p className="mt-2">
          본 약관은 엠지미디어(대표 김영우, 사업자등록번호 587-09-02186, 이하 “회사”)가 운영하는 홈페이지(mzmedia.co.kr)에서 회원가입, 1:1 문의 및 서비스 안내를 이용함에 있어 회사와 회원의 권리·의무를 규정함을 목적으로 합니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제2조 (약관의 효력 및 시행)</h2>
        <p className="mt-2">
          본 약관은 홈페이지에 게시함으로써 효력이 발생합니다. 본 약관은 홈페이지 이용에 관한 기본 약관이며, 유료 용역·광고·제작 계약은 별도의 서면 또는 전자계약 체결로 성립합니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제3조 (회원가입)</h2>
        <p className="mt-2">
          회원은 아이디, 비밀번호, 성함, 전화번호, 이메일을 입력하고 본 약관 및 개인정보 처리방침에 동의하여 가입합니다. 타인의 정보를 도용하거나 허위 연락처를 기재한 경우 회사는 가입을 거절하거나 계정 이용을 제한할 수 있습니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제4조 (1:1 문의)</h2>
        <p className="mt-2">
          1:1 문의는 로그인한 회원에 한하여 등록할 수 있으며, 접수 내역과 회사의 답변은 마이페이지에서 확인할 수 있습니다. 문의 및 답변은 상담 참고용이며 법적 계약 효력을 갖지 않습니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제5조 (서비스 범위·금액 및 계약)</h2>
        <p className="mt-2">
          홈페이지에 게시된 서비스 범위와 금액은 참고 기준입니다. 실제 견적, 작업 범위, 일정, 계약 조건은 상담 후 확정되며, 본 홈페이지에서는 결제·환불·광고비 집행·계약 서명을 처리하지 않습니다. 모든 계약은 회사가 별도로 교부하는 계약서에 따릅니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제6조 (회원의 의무)</h2>
        <p className="mt-2">
          회원은 계정과 비밀번호를 직접 관리하여야 합니다. 문의에는 사실에 기반한 사업 내용만 작성해야 하며, 타인의 개인정보, 법령 위반 내용, 보호가 필요한 고객 명단·의료 정보 원본·비공개 매출 자료 등은 등록하지 않아야 합니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제7조 (회사의 의무)</h2>
        <p className="mt-2">
          회사는 회원의 문의에 확인 가능한 범위 내에서 성실히 답변하며, 답변 과정에 타 고객의 상호·연락처·매출 등 비공개 정보를 포함하지 않습니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제8조 (계정 삭제 및 탈퇴)</h2>
        <p className="mt-2">
          회원은 전화(010-4788-2336) 또는 이메일(mzm79820@gmail.com)을 통해 언제든지 계정 삭제를 요청할 수 있습니다. 진행 중인 상담 및 분쟁 확인에 필요한 기록은 개인정보 처리방침이 정한 기준에 따라 보관될 수 있습니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제9조 (면책 및 서비스 중단)</h2>
        <p className="mt-2">
          홈페이지의 안내와 1:1 문의 답변은 일반 정보 및 상담 의견으로서 광고 성과·매출·법적 효과를 보장하지 않습니다. 시스템 점검, 통신 장애 또는 불가항력으로 서비스 제공이 일시 중단될 수 있습니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">제10조 (준거법 및 관할법원)</h2>
        <p className="mt-2">
          본 약관은 대한민국 법령에 따르며, 서비스 이용과 관련한 분쟁은 민사소송법상의 관할법원에 따릅니다.
        </p>
      </section>
      <section>
        <h2 className="text-base font-bold text-ink">부칙</h2>
        <p className="mt-2">본 이용약관은 {LEGAL_EFFECTIVE_DATE}부터 시행합니다.</p>
      </section>
    </LegalDraft>
  );
}
