import { requireErpStaff } from "@/lib/erp-read";
import { editions } from "@/lib/office-research";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
const tracks = ["컨설턴트", "선임마케터", "선임개발자", "선임사무원"];
const audience = ["대표", "콘텐츠 마케터", "개발자", "사무직"];
async function complete(form: FormData) {
  "use server";
  const staff = await requireErpStaff("/erp/research");
  const track = Number(form.get("track")),
    date = String(form.get("date"));
  if (
    staff.role === "FREELANCER" ||
    !Number.isInteger(track) ||
    !tracks[track] ||
    (track === 0 && staff.role !== "SUPER_ADMIN")
  )
    notFound();
  const edition = (await editions()).find((x) => x.date === date);
  if (!edition?.ideas.some((x) => x.name === tracks[track])) notFound();
  await prisma.osSetting.createMany({
    data: [
      {
        key: "lesson:" + staff.id + ":" + track + ":" + date,
        value: new Date().toISOString(),
      },
    ],
    skipDuplicates: true,
  });
  revalidatePath("/erp/research");
}
export default async function Research({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; track?: string }>;
}) {
  const staff = await requireErpStaff("/erp/research");
  if (staff.role === "FREELANCER") notFound();
  const idea = (await searchParams).view === "ideas";
  const issues = await editions();
  const owner = staff.role === "SUPER_ADMIN";
  const requested = Number((await searchParams).track);
  const track =
    Number.isInteger(requested) &&
    tracks[requested] &&
    (requested !== 0 || owner)
      ? requested
      : owner
        ? 0
        : 1;
  const prefix = "lesson:" + staff.id + ":" + track + ":";
  const done = new Set(
    (
      await prisma.osSetting.findMany({
        where: { key: { startsWith: prefix } },
        select: { key: true },
      })
    ).map((x) => x.key.slice(prefix.length)),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-3 text-slate-800">
      <p className="text-sm font-bold text-teal-700">
        MZ MEDIA　/　사내 연구실
      </p>
      <h1 className="text-2xl font-bold">
        {idea
          ? tracks[track] + " · " + audience[track] + " 수업"
          : "뉴스 연구원"}
      </h1>
      <div className="flex gap-3">
        <a
          className="rounded-xl bg-teal-800 px-4 py-3 text-white"
          href="/erp/research"
        >
          뉴스클리핑
        </a>
        <a
          className="rounded-xl bg-slate-800 px-4 py-3 text-white"
          href="/erp/research?view=ideas"
        >
          사내교육
        </a>
      </div>
      {idea ? (
        <>
          <div className="flex flex-wrap gap-2">
            {tracks.map((name, k) =>
              k === 0 && !owner ? null : (
                <a
                  key={name}
                  className={
                    k === track
                      ? "rounded-lg bg-teal-800 p-3 text-white"
                      : "rounded-lg bg-slate-100 p-3"
                  }
                  href={"/erp/research?view=ideas&track=" + k}
                >
                  {name}
                </a>
              ),
            )}
          </div>
          <p>
            최근 {issues.length}회 중{" "}
            {issues.filter((x) => done.has(x.date)).length}회 수강 완료 · 매일
            오전 7시
          </p>
        </>
      ) : (
        <p>
          매일 오전 7시 · 최근 72시간의 Google 뉴스 검색 결과에서 분야별 최대
          3건을 선정합니다. 제목을 누르면 기사로 이동합니다.
        </p>
      )}
      {!issues.length && <p>아직 발행된 호가 없습니다.</p>}
      {issues.map(({ date, sections, analyzed, ideas }, i) => (
        <details
          open={i === 0}
          key={date}
          className="rounded-2xl border border-slate-200 bg-white p-4"
        >
          <summary className="cursor-pointer font-bold">
            {date}　·　
            {idea
              ? analyzed
                ? "오늘의 실습"
                : "기본 실습"
              : sections.reduce((n, x) => n + x.items.length, 0) + "건"}
          </summary>
          {idea
            ? ideas
                .filter((x) => x.name === tracks[track])
                .map((item) => (
                  <section
                    className="my-4 rounded-xl bg-teal-50 p-4"
                    key={item.name}
                  >
                    <h2 className="font-bold text-teal-900">{item.name}</h2>
                    {item.body.split("|").map((line, j) => (
                      <div key={j} className="mt-3">
                        <b className="text-sm text-teal-800">
                          {["오늘의 핵심", "실습", "확인 기준"][j]}
                        </b>
                        <p>{line}</p>
                      </div>
                    ))}
                    {done.has(date) ? (
                      <p className="mt-4 font-bold text-teal-900">
                        ✓ 수강 완료
                      </p>
                    ) : (
                      <form action={complete}>
                        <input type="hidden" name="track" value={track} />
                        <input type="hidden" name="date" value={date} />
                        <button className="mt-4 rounded-lg bg-teal-800 px-4 py-3 text-white">
                          수강 완료 표시
                        </button>
                      </form>
                    )}
                  </section>
                ))
            : sections.map((x) => (
                <section className="my-5" key={x.name}>
                  <h2 className="text-xl font-bold text-teal-800">{x.name}</h2>
                  {x.items.map((a) => (
                    <a
                      key={a.link}
                      className="block border-b border-slate-200 py-3"
                      href={a.link}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {a.title}
                      <small className="block text-slate-600">
                        {a.source} ·{" "}
                        {new Date(a.published).toLocaleString("ko-KR", {
                          timeZone: "Asia/Seoul",
                        })}
                      </small>
                    </a>
                  ))}
                  {!x.items.length && (
                    <p>{x.failed ? "수집 실패" : "선정된 기사 없음"}</p>
                  )}
                </section>
              ))}
        </details>
      ))}
    </div>
  );
}
