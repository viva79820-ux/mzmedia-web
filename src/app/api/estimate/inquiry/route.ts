import { NextResponse } from "next/server";

function gone() {
  return NextResponse.json(
    { ok: false, message: "견적 접수는 전화 상담으로 받습니다. 010-4788-2336" },
    { status: 410 },
  );
}

export const GET = gone;
export const POST = gone;
export const PUT = gone;
export const PATCH = gone;
export const DELETE = gone;
