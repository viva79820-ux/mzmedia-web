import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerFrame } from "@/components/customer/CustomerFrame";
import { SignupForm } from "@/components/SignupForm";

export const metadata: Metadata = {
  title: "회원가입",
  description: "가입 후 마이페이지에서 문의 답변을 확인할 수 있습니다.",
};

export default function SignupPage() {
  return (
    <CustomerFrame title="회원가입" description="가입 후 마이페이지에서 문의 답변을 확인할 수 있습니다.">
      <div className="mx-auto max-w-[540px]">
        <Suspense fallback={<p className="text-sm text-muted">불러오는 중…</p>}>
          <SignupForm />
        </Suspense>
      </div>
    </CustomerFrame>
  );
}
