import type { Metadata } from "next";
import { AskRoom } from "@/components/customer/AskRoom";
import { CustomerFrame } from "@/components/customer/CustomerFrame";

export const metadata: Metadata = {
  title: "AI에게 물어보기",
  description: "엠지미디어의 서비스나 견적 절차가 궁금할 때 질문해 보세요.",
};

export default function AskPage() {
  return (
    <CustomerFrame
      title="AI에게 물어보기"
      description="엠지미디어의 서비스나 견적 절차가 궁금할 때 질문해 보세요."
      action={{ href: "/estimate", label: "견적 문의" }}
    >
      <AskRoom />
    </CustomerFrame>
  );
}
