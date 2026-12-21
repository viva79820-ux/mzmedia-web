import { NextResponse } from "next/server";

function gone() {
  return NextResponse.json(
    { ok: false, error: "이 기능은 더 이상 제공하지 않습니다." },
    { status: 410 },
  );
}

export const GET = gone;
export const POST = gone;
export const PUT = gone;
export const PATCH = gone;
export const DELETE = gone;
