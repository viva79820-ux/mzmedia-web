import type { Metadata } from "next";
import { CustomerFrame } from "@/components/customer/CustomerFrame";
import { PhoneConsultNotice } from "@/components/customer/PhoneConsultNotice";

export const metadata: Metadata = {
  title: "전화 상담",
  description: "고객 문의는 전화 상담 010-4788-2336으로 받습니다.",
};

export default function InquiriesPage() {
  return (
    <CustomerFrame
      title="전화 상담"
      description="고객 문의는 전화 상담으로 받습니다."
    >
      <PhoneConsultNotice />
    </CustomerFrame>
  );
}
