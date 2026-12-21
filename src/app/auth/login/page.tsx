import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerFrame } from "@/components/customer/CustomerFrame";
import { LoginForm } from "@/components/LoginForm";

export const metadata: Metadata = {
  title: "로그인",
  description: "로그인하면 마이페이지에서 문의 답변을 확인할 수 있습니다.",
};

export default function LoginPage() {
  return (
    <CustomerFrame title="로그인" description="로그인하면 마이페이지에서 문의 답변을 확인할 수 있습니다.">
      <div className="mx-auto max-w-[540px]">
        <Suspense fallback={<p className="text-sm text-muted">불러오는 중…</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </CustomerFrame>
  );
}
