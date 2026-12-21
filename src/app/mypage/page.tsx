import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CustomerFrame } from "@/components/customer/CustomerFrame";
import { MyInquiries } from "@/components/home/MyInquiries";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "마이페이지",
  description: "내가 남긴 1:1 문의와 답변을 확인합니다.",
};

export default async function MyPage() {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login?next=/mypage");

  return (
    <CustomerFrame
      title="마이페이지"
      description="내가 남긴 1:1 문의와 답변을 확인합니다."
      action={{ href: "tel:01047882336", label: "전화 상담" }}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)]">
        <section className="rounded-[11px] border border-line bg-white p-6">
          <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink md:text-[1.7rem]">내 문의</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{user.name}님의 문의입니다. 답변은 이 화면에서 확인합니다.</p>
          <MyInquiries />
        </section>
        <aside className="rounded-[11px] border border-line bg-paper p-6">
          <h2 className="text-[1.35rem] font-semibold tracking-[-0.03em] text-ink">문의 확인 안내</h2>
          <p className="mt-3 text-sm leading-6 text-ink-soft">접수한 문의의 제목을 선택하면 본문과 답변을 확인할 수 있습니다.</p>
        </aside>
      </div>
    </CustomerFrame>
  );
}
