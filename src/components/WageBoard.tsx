"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_HOURLY_WAGE,
  WEEKDAYS,
  asHoursMap,
  displayHours,
  formatHours,
  money,
  parseMoney,
  shiftMonth,
  summarizeMonth,
  summarizeWeek,
  weeksOfMonth,
  type HoursByDate,
  type WageSheet,
  type WorkerRecord,
} from "@/lib/wages";

import {
  applyEntries,
  clock,
  emptyEntry,
  paid,
  parseDuration,
  type ValueUp,
} from "@/lib/wage-entry";
export function WageBoard({
  initialYear,
  initialMonth,
}: {
  initialYear: number;
  initialMonth: number;
}) {
  const router = useRouter();
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [workerId, setWorkerId] = useState<string | null>(null);
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [name, setName] = useState("");
  const [hourlyWage, setHourlyWage] = useState(DEFAULT_HOURLY_WAGE);
  const [wageDraft, setWageDraft] = useState(money(DEFAULT_HOURLY_WAGE));
  const [holidayPayEnabled, setHolidayPayEnabled] = useState(true);
  const [legacy, setHoursByDate] = useState<HoursByDate>({});
  const [valueUp, setValueUp] = useState<ValueUp>(emptyEntry);
  const hoursByDate = useMemo(
    () => applyEntries(legacy, valueUp),
    [legacy, valueUp],
  );
  const losses = Object.entries(valueUp.entries).reduce(
    (n, [date, r]) => n + paid(r, valueUp.full && !valueUp.leave?.[date]).loss,
    0,
  );
  const serial = useRef(Promise.resolve());
  const loadId = useRef(0);
  const [memo, setMemo] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(false);

  const skipSave = useRef(true);

  const weeks = useMemo(() => weeksOfMonth(year, month), [year, month]);
  const totals = useMemo(
    () => summarizeMonth(weeks, hoursByDate, holidayPayEnabled, hourlyWage),
    [weeks, hoursByDate, holidayPayEnabled, hourlyWage],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 1800);
  }, []);

  const applySheet = useCallback((worker: WorkerRecord, sheet: WageSheet) => {
    skipSave.current = true;
    setWorkerId(worker.id);
    setName(worker.name);
    setHourlyWage(sheet.hourlyWage);
    setWageDraft(money(sheet.hourlyWage));
    setHolidayPayEnabled(sheet.holidayPayEnabled);
    setHoursByDate(asHoursMap(sheet.hoursByDate));
    setValueUp(sheet.valueUp ?? emptyEntry());
    setMemo(sheet.memo || "");
    setDrafts({});
  }, []);

  const loadWorkers = useCallback(async () => {
    const res = await fetch("/api/admin/workers");
    if (res.status === 401) {
      router.replace("/admin");
      return [];
    }
    if (!res.ok) throw new Error("직원 목록을 불러오지 못했습니다.");
    const data = (await res.json()) as { workers: WorkerRecord[] };
    setWorkers(data.workers || []);
    return data.workers || [];
  }, [router]);

  const loadSheet = useCallback(
    async (id: string, y: number, m: number) => {
      const requestId = ++loadId.current;
      setLoading(true);
      try {
        await serial.current;
        const res = await fetch(
          `/api/admin/wages?workerId=${encodeURIComponent(id)}&year=${y}&month=${m}`,
        );
        if (res.status === 401) {
          router.replace("/admin");
          return;
        }
        if (!res.ok) throw new Error("근무표를 불러오지 못했습니다.");
        const data = (await res.json()) as {
          worker: WorkerRecord;
          sheet: WageSheet;
        };
        if (requestId === loadId.current) applySheet(data.worker, data.sheet);
        setWorkers((prev) =>
          prev.map((w) => (w.id === data.worker.id ? data.worker : w)),
        );
      } finally {
        if (requestId === loadId.current) setLoading(false);
      }
    },
    [applySheet, router],
  );

  useEffect(() => {
    void Promise.resolve()
      .then(loadWorkers)
      .then((list) => {
        if (list[0]) {
          setWorkerId(list[0].id);
        }
      })
      .catch((e: Error) => showToast(e.message));
  }, [loadWorkers, showToast]);

  useEffect(() => {
    skipSave.current = true;
  }, [workerId, year, month]);

  useEffect(() => {
    if (!workerId) return;
    void Promise.resolve()
      .then(() => loadSheet(workerId, year, month))
      .catch((e: Error) => showToast(e.message));
  }, [workerId, year, month, loadSheet, showToast]);

  const persist = useCallback(
    async (next: {
      name: string;
      hourlyWage: number;
      holidayPayEnabled: boolean;
      hoursByDate: HoursByDate;
      valueUp: ValueUp;
      memo: string;
    }) => {
      if (!workerId) return;
      const res = await fetch("/api/admin/wages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workerId,
          year,
          month,
          ...next,
        }),
      });
      if (res.status === 401) {
        router.replace("/admin");
        return;
      }
      if (!res.ok) throw new Error("저장 실패");
      const data = (await res.json()) as { worker: WorkerRecord };
      setWorkers((prev) =>
        prev.map((w) => (w.id === data.worker.id ? data.worker : w)),
      );
    },
    [month, router, workerId, year],
  );

  function scheduleSave(next: {
    name: string;
    hourlyWage: number;
    holidayPayEnabled: boolean;
    hoursByDate: HoursByDate;
    valueUp: ValueUp;
    memo: string;
  }) {
    serial.current = serial.current
      .then(() => persist(next))
      .catch((e: Error) => showToast(e.message));
  }

  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (!workerId) return;
    scheduleSave({
      name,
      hourlyWage,
      holidayPayEnabled,
      hoursByDate,
      valueUp,
      memo,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    name,
    hourlyWage,
    holidayPayEnabled,
    hoursByDate,
    valueUp,
    memo,
    workerId,
  ]);

  async function addWorker() {
    const trimmed = newName.trim();
    if (!trimmed) {
      showToast("직원 이름을 입력해 주세요.");
      return;
    }
    const res = await fetch("/api/admin/workers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: trimmed,
        hourlyWage: DEFAULT_HOURLY_WAGE,
        holidayPayEnabled: true,
      }),
    });
    if (!res.ok) throw new Error("직원 추가에 실패했습니다.");
    const created = (await res.json()) as WorkerRecord;
    setWorkers((prev) =>
      [...prev, created].sort((a, b) => a.name.localeCompare(b.name, "ko")),
    );
    setNewName("");
    setWorkerId(created.id);
    showToast("직원을 추가했습니다.");
  }

  async function removeWorker(id: string) {
    const target = workers.find((w) => w.id === id);
    if (!confirm(`${target?.name || "이 직원"}의 근무표를 삭제할까요?`)) return;
    const res = await fetch(`/api/admin/workers/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("삭제 실패");
    const remaining = workers.filter((w) => w.id !== id);
    setWorkers(remaining);
    if (workerId === id) {
      skipSave.current = true;
      setWorkerId(remaining[0]?.id ?? null);
      if (!remaining[0]) {
        setName("");
        setHoursByDate({});
        setMemo("");
      }
    }
    showToast("삭제되었습니다.");
  }

  function commitWage(raw: string) {
    const value = parseMoney(raw);
    setHourlyWage(value);
    setWageDraft(money(value));
  }

  function commitDay(date: string, raw: string) {
    const minutes = parseDuration(raw, valueUp.clockDot);
    if (minutes === null) {
      showToast(
        "시간을 4:30처럼 입력하세요. 잘못된 입력은 저장되지 않았습니다.",
      );
      return;
    }
    setHoursByDate((prev) => {
      const next = { ...prev };
      delete next[date];
      return next;
    });
    setValueUp((prev) => {
      const entries = { ...prev.entries };
      if (minutes)
        entries[date] = {
          minutes,
          noBreak: entries[date]?.noBreak ?? false,
          exact: entries[date]?.exact ?? false,
        };
      else delete entries[date];
      return { ...prev, entries };
    });
  }
  function flags(date: string, field: "noBreak" | "exact") {
    setValueUp((prev) => {
      const row = prev.entries[date];
      return {
        ...prev,
        entries: { ...prev.entries, [date]: { ...row, [field]: !row[field] } },
      };
    });
  }

  const leave = valueUp.leave ?? {};
  const paidDates = Object.keys(leave).filter(d => leave[d] === "paid").sort();
  const unpaidDates = Object.keys(leave).filter(d => leave[d] === "unpaid").sort();
  const paidHours = paidDates.reduce((a,d) => a + (hoursByDate[d] || 0), 0);
  const dateList = (dates: string[]) => dates.map(d => Number(d.slice(-2)) + "일").join(", ") || "없음";
  function toggleLeave(date: string, kind: "paid" | "unpaid") {
    if (kind === "unpaid" && (valueUp.entries[date] || hoursByDate[date])) {
      showToast("무급휴가로 바꾸려면 먼저 입력 시간을 확인하고 지워 주세요.");
      return;
    }
    setValueUp(prev => {
      const next = { ...prev.leave };
      if (next[date] === kind) delete next[date];
      else next[date] = kind;
      return { ...prev, leave: next };
    });
  }

  const selected = workers.find((w) => w.id === workerId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-teal uppercase">
            Payroll
          </p>
          <h1 className="mt-1 text-2xl font-bold text-ink md:text-3xl">
            급여명세서
          </h1>
          <p className="mt-1 text-sm text-muted">
            대표자 전용 · 직원별 근로시간·주휴수당으로 세전 급여를 계산합니다
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = shiftMonth(year, month, -1);
              setYear(next.year);
              setMonth(next.month);
            }}
            className="h-10 rounded-full border border-line bg-white px-3 text-sm font-semibold"
          >
            이전 달
          </button>
          <p className="min-w-[8.5rem] text-center text-base font-bold tabular-nums">
            {year}년 {month}월
          </p>
          <button
            type="button"
            onClick={() => {
              const next = shiftMonth(year, month, 1);
              setYear(next.year);
              setMonth(next.month);
            }}
            className="h-10 rounded-full border border-line bg-white px-3 text-sm font-semibold"
          >
            다음 달
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="rounded-3xl border border-line bg-white p-4 shadow-[0_16px_40px_rgba(16,20,26,0.05)]">
          <p className="text-sm font-bold">직원</p>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addWorker().catch((err: Error) => showToast(err.message));
            }}
          >
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="이름"
              className="h-10 min-w-0 flex-1 rounded-full border border-line bg-paper px-3 text-sm outline-none focus:border-teal"
            />
            <button
              type="submit"
              className="h-10 shrink-0 rounded-full bg-teal px-3 text-sm font-semibold text-white"
            >
              추가
            </button>
          </form>
          <ul className="mt-3 space-y-1">
            {workers.map((w) => (
              <li key={w.id}>
                <button
                  type="button"
                  onClick={() => setWorkerId(w.id)}
                  className={`flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left text-sm transition ${
                    w.id === workerId
                      ? "bg-teal-soft font-semibold text-teal"
                      : "text-ink-soft hover:bg-paper"
                  }`}
                >
                  <span className="truncate">{w.name}</span>
                  <span className="ml-2 shrink-0 text-[11px] font-medium text-muted">
                    {w.holidayPayEnabled ? "주휴" : "주휴 없음"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!workers.length ? (
            <p className="mt-6 text-center text-sm text-muted">
              직원을 추가하면 월별 근무표를 작성할 수 있습니다.
            </p>
          ) : null}
        </aside>

        <div className="space-y-3">
          {!selected ? (
            <div className="rounded-3xl border border-line bg-white px-4 py-16 text-center text-muted">
              왼쪽에서 직원을 선택하거나 추가하세요.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-line bg-white p-4">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 min-w-[8rem] rounded-2xl border border-line bg-paper px-3 text-base font-bold outline-none focus:border-teal"
                  aria-label="직원 이름"
                />
                <label className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1.5 text-sm font-semibold">
                  <span>적용시급</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="적용시급"
                    value={wageDraft}
                    onChange={(e) => setWageDraft(e.target.value)}
                    onFocus={(e) => {
                      setWageDraft(String(hourlyWage || ""));
                      e.currentTarget.select();
                    }}
                    onBlur={(e) => commitWage(e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="h-8 w-[7.5rem] rounded-full border border-line bg-white px-3 text-right tabular-nums outline-none focus:border-teal"
                  />
                  <span className="text-xs font-medium text-muted">원</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line bg-paper px-3 py-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={holidayPayEnabled}
                    onChange={(e) => setHolidayPayEnabled(e.target.checked)}
                    className="h-4 w-4 accent-teal"
                  />
                  주휴수당 지급
                </label>
                <p className="text-xs text-muted">
                  주 15시간 이상이면 주휴시간 = 주 인정시간 ÷ 40 × 8
                </p>
                <button
                  type="button"
                  onClick={() =>
                    removeWorker(selected.id).catch((e: Error) =>
                      showToast(e.message),
                    )
                  }
                  className="ml-auto h-10 rounded-full border border-line px-4 text-sm font-semibold text-[#9b2c2c]"
                >
                  직원 삭제
                </button>
              </div>

              <fieldset
                disabled={loading}
                className="rounded-2xl border border-line bg-white p-4 text-sm"
              >
                <legend className="px-1 font-bold">가치업 근무시간</legend>
                <label className="mr-5 inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={valueUp.full}
                    onChange={(e) =>
                      setValueUp({ ...valueUp, full: e.target.checked })
                    }
                  />
                  풀타이머 · 하루 휴게 1시간 제외
                </label>
                <label>
                  숫자 형식{" "}
                  <select
                    className="rounded border p-2"
                    value={valueUp.clockDot ? "clock" : "decimal"}
                    onChange={(e) =>
                      setValueUp({
                        ...valueUp,
                        clockDot: e.target.value === "clock",
                      })
                    }
                  >
                    <option value="clock">시.분 (4.30 = 4시간 30분)</option>
                    <option value="decimal">
                      소수 시간 (4.5 = 4시간 30분)
                    </option>
                  </select>
                </label>
                <p className="mt-2">
                  하루 총시간을 4:30 또는 4시간 30분으로 입력하세요. 휴게 제외
                  후 29분까지 내림, 30분부터 올림합니다. 기존 저장값은 다시
                  입력하기 전까지 유지됩니다.
                </p>
                <p>
                  이미 휴게시간을 뺐거나 쉬지 못한 날에는 ‘공제 안 함’을
                  선택하세요. 분 단위 정산이 필요하면 ‘실시간’을 선택하세요.
                </p>
                {losses > 0 && (
                  <p role="alert" className="mt-2 font-bold text-amber-800">
                    내림으로 줄어든 시간 {losses}분 · 실제 근로분과 급여를 지급
                    전에 확인하세요.
                  </p>
                )}
              </fieldset>
              <section aria-label="휴가 및 퇴사 내역" className="rounded-2xl border border-line bg-white p-4 text-sm">
                <h2 className="font-bold">휴가 및 퇴사 내역</h2>
                <div className="my-3 grid gap-2 md:grid-cols-3">
                  <div className="rounded-xl bg-teal-50 p-3 text-teal-900">
                    <strong>유급휴가 {paidDates.length}일 · {formatHours(paidHours) || "0"}시간</strong>
                    <p>{dateList(paidDates)} · 기본급 중 {money(paidHours * hourlyWage)}원</p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-3 text-amber-900">
                    <strong>무급휴가 {unpaidDates.length}일</strong>
                    <p>{dateList(unpaidDates)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-3 text-slate-800">
                    <strong>합의퇴사</strong>
                    <p>{valueUp.agreedExit || "해당 없음"}</p>
                  </div>
                </div>
                <p>유급휴가는 날짜별로 지급할 시간을 입력하세요. 휴게시간 차감 없이 기본급과 주휴 계산에 한 번만 포함됩니다.</p>
                <p>무급휴가는 0시간으로 기록됩니다. 합의퇴사는 날짜만 표시하며 급여에 영향을 주지 않습니다.</p>
                {paidDates.some(d => !hoursByDate[d]) && <p role="alert" className="mt-2 font-semibold text-red-700">유급휴가 시간 미입력 · {dateList(paidDates.filter(d => !hoursByDate[d]))}</p>}
              </section>
              <div className="overflow-auto rounded-3xl border border-line bg-white shadow-[0_16px_40px_rgba(16,20,26,0.05)]">
                <table className="min-w-[920px] w-full border-collapse text-center text-sm">
                  <thead>
                    <tr className="bg-[#eef2f0] text-xs font-bold text-ink-soft">
                      {WEEKDAYS.map((d) => (
                        <th
                          key={d}
                          className="border-b border-line px-1 py-2.5 font-bold"
                        >
                          {d}
                        </th>
                      ))}
                      <th className="border-b border-l border-line px-2 py-2.5">
                        주근무시간
                      </th>
                      <th className="border-b border-line px-2 py-2.5">
                        주휴시간
                      </th>
                      <th className="border-b border-line px-2 py-2.5">합계</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeks.map((week, wi) => {
                      const weekTotal = summarizeWeek(
                        week,
                        hoursByDate,
                        holidayPayEnabled,
                      );
                      return (
                        <tr key={wi}>
                          {week.days.map((day) => (
                            <td
                              key={day.ymd}
                              className={`border-b border-line p-1 ${
                                day.inMonth ? "bg-white" : "bg-[#f3f4f6]"
                              }`}
                            >
                              {day.inMonth ? (
                                <div className="block">
                                  <span className="block text-[10px] text-muted">
                                    {day.day}
                                  </span>
                                  <input
                                    type="text"
                                    inputMode="text"
                                    disabled={loading || leave[day.ymd] === "unpaid"}
                                    placeholder={leave[day.ymd] === "paid" ? "시간 입력" : ""}
                                    aria-label={month + "월 " + day.day + "일 " + (leave[day.ymd] === "paid" ? "유급휴가 시간" : "근로시간")}
                                    value={
                                      drafts[day.ymd] ??
                                      (valueUp.entries[day.ymd]
                                        ? clock(
                                            valueUp.entries[day.ymd].minutes,
                                          )
                                        : formatHours(
                                            hoursByDate[day.ymd] || 0,
                                          ))
                                    }
                                    onChange={(e) =>
                                      setDrafts((prev) => ({
                                        ...prev,
                                        [day.ymd]: e.target.value,
                                      }))
                                    }
                                    onFocus={(e) => e.currentTarget.select()}
                                    onBlur={(e) => {
                                      if (Object.hasOwn(drafts, day.ymd))
                                        commitDay(
                                          day.ymd,
                                          e.currentTarget.value,
                                        );
                                      setDrafts((prev) => {
                                        const next = { ...prev };
                                        delete next[day.ymd];
                                        return next;
                                      });
                                    }}
                                    className="h-9 w-full rounded-lg bg-transparent text-center tabular-nums outline-none focus:bg-[#fff59d]"
                                  />
                                  <fieldset disabled={loading} className="mx-auto min-w-[84px] space-y-1 pb-1 text-[11px]">
                                    <div className="flex justify-center gap-1">
                                      {(["paid", "unpaid"] as const).map(kind => {
                                        const label = kind === "paid" ? "유급" : "무급";
                                        const active = leave[day.ymd] === kind;
                                        return <button key={kind} type="button"
                                          aria-label={month + "월 " + day.day + "일 " + label + "휴가"}
                                          aria-pressed={active}
                                          className={"rounded-md border px-1.5 py-1 font-bold " + (active ? (kind === "paid" ? "bg-teal-700 text-white" : "bg-amber-700 text-white") : "border-slate-200 text-slate-600")}
                                          onClick={() => toggleLeave(day.ymd, kind)}>{active ? "✓ " : ""}{label}</button>;
                                      })}
                                    </div>
                                    <label className="flex items-center justify-center gap-1 text-slate-600">
                                      <input type="checkbox" aria-label={month + "월 " + day.day + "일 합의퇴사"}
                                        checked={valueUp.agreedExit === day.ymd}
                                        disabled={!!valueUp.agreedExit && valueUp.agreedExit !== day.ymd}
                                        onChange={e => {
                                          const agreedExit = e.target.checked ? day.ymd : undefined;
                                          setValueUp(prev => ({ ...prev, agreedExit }));
                                        }} />합의퇴사
                                    </label>
                                  </fieldset>
                                  {leave[day.ymd] ? (
                                    <strong className="text-xs">{leave[day.ymd] === "paid" ? "유급 " : "무급 "}{hoursByDate[day.ymd] || 0}시간</strong>
                                  ) : valueUp.entries[day.ymd] ? (
                                    <div className="text-[11px] leading-5">
                                      <strong className="block text-teal-800">
                                        휴게{" "}
                                        {
                                          paid(
                                            valueUp.entries[day.ymd],
                                            valueUp.full,
                                          ).rest
                                        }
                                        분 · {hoursByDate[day.ymd] || 0}시간
                                      </strong>
                                      {valueUp.full && (
                                        <label className="block">
                                          <input
                                            type="checkbox"
                                            checked={
                                              valueUp.entries[day.ymd].noBreak
                                            }
                                            onChange={() =>
                                              flags(day.ymd, "noBreak")
                                            }
                                          />{" "}
                                          공제 안 함
                                        </label>
                                      )}
                                      <label>
                                        <input
                                          type="checkbox"
                                          checked={
                                            valueUp.entries[day.ymd].exact
                                          }
                                          onChange={() =>
                                            flags(day.ymd, "exact")
                                          }
                                        />{" "}
                                        실시간
                                      </label>
                                    </div>
                                  ) : hoursByDate[day.ymd] ? (
                                    <small>기존 인정시간</small>
                                  ) : null}
                                </div>
                              ) : (
                                <span className="block py-3 text-[10px] text-muted/50">
                                  {day.day}
                                </span>
                              )}
                            </td>
                          ))}
                          <td className="border-b border-l border-line bg-[#f8fafc] px-2 font-semibold tabular-nums">
                            {displayHours(weekTotal.workHours)}
                          </td>
                          <td className="border-b border-line bg-[#f8fafc] px-2 tabular-nums">
                            {displayHours(weekTotal.holidayHours)}
                          </td>
                          <td className="border-b border-line bg-[#f8fafc] px-2 font-bold tabular-nums">
                            {displayHours(weekTotal.totalHours)}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-[#eef2f0] font-bold">
                      <td
                        colSpan={7}
                        className="border-b border-line px-3 py-3 text-left"
                      >
                        합계
                      </td>
                      <td className="border-b border-l border-line px-2 tabular-nums">
                        {displayHours(totals.workHours)}
                      </td>
                      <td className="border-b border-line px-2 tabular-nums">
                        {displayHours(totals.holidayHours)}
                      </td>
                      <td className="border-b border-line px-2 tabular-nums">
                        {displayHours(totals.totalHours)}
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={7}
                        className="border-b border-line px-3 py-3 text-left font-semibold"
                      >
                        적용시급
                      </td>
                      <td
                        colSpan={3}
                        className="border-b border-l border-line bg-[#dbeafe] px-2"
                      >
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label="적용시급"
                          value={wageDraft}
                          onChange={(e) => setWageDraft(e.target.value)}
                          onFocus={(e) => {
                            setWageDraft(String(hourlyWage || ""));
                            e.currentTarget.select();
                          }}
                          onBlur={(e) => commitWage(e.currentTarget.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                          className="h-10 w-full rounded-lg border border-transparent bg-white px-2 text-right font-bold tabular-nums outline-none focus:border-teal"
                        />
                      </td>
                    </tr>
                    <tr>
                      <td
                        colSpan={7}
                        className="px-3 py-3 text-left font-semibold"
                      >
                        계산 급여(세전)
                        <p className="text-xs font-normal">근무 {formatHours(totals.workHours - paidHours) || "0"}시간 · 유급휴가 {formatHours(paidHours) || "0"}시간 · 무급휴가 {unpaidDates.length}일</p>
                      </td>
                      <td className="border-l border-line px-2 py-3 text-right tabular-nums">
                        <p className="text-[10px] font-medium text-muted">
                          기본급
                        </p>
                        {money(totals.workPay)}
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        <p className="text-[10px] font-medium text-muted">
                          주휴수당
                        </p>
                        {money(totals.holidayPay)}
                      </td>
                      <td className="bg-[#dbeafe] px-2 py-3 text-right text-base font-extrabold tabular-nums">
                        {money(totals.totalPay)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <textarea
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="메모 (선택)"
                rows={2}
                className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-teal"
              />
              {loading ? (
                <p className="text-sm text-muted">불러오는 중…</p>
              ) : (
                <p className="text-sm text-muted">입력하면 자동 저장됩니다.</p>
              )}
            </>
          )}
        </div>
      </div>

      {toast ? (
        <div className="fixed bottom-5 right-5 z-50 rounded-full bg-ink px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
