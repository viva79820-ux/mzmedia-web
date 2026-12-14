import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ChatBoard } from "@/components/os/ChatBoard";
import { canUseChat } from "@/lib/chat-access";
import { canUseTeamChat } from "@/lib/os";
import { getSessionStaff } from "@/lib/staff-auth";

export const metadata: Metadata = {
  title: "프로젝트 대화",
  robots: { index: false, follow: false },
};

export default async function ChatPage() {
  const staff = await getSessionStaff();
  if (!staff) redirect("/os/login");
  if (!canUseChat(staff.role) && !canUseTeamChat(staff.role)) redirect("/os/calendar");
  return (
    <Suspense fallback={<p className="text-sm text-muted">대화방을 불러오는 중</p>}>
      <ChatBoard team={canUseTeamChat(staff.role)} customerRooms={canUseChat(staff.role)} />
    </Suspense>
  );
}
