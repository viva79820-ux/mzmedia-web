"use client";

import { useEffect, useState } from "react";
import { STAFF_ROLE_LABEL } from "@/lib/os";
import type { StaffRole } from "@/generated/prisma/client";

type StaffRow = {
  id: string;
  username: string;
  name: string;
  email?: string;
  phone?: string;
  role: StaffRole;
  active: boolean;
  department?: string;
};

function localPart(email?: string) {
  if (!email?.endsWith("@mzmedia.co.kr")) return "";
  return email.slice(0, email.length - "@mzmedia.co.kr".length);
}

function mailLocal(value: string) {
  const at = value.indexOf("@");
  return (at === -1 ? value : value.slice(0, at)).trim();
}

export function StaffBoard({ canEdit, currentStaffId }: { canEdit: boolean; currentStaffId?: string }) {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [locals, setLocals] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [form, setForm] = useState({
    companyLocal: "",
    name: "",
    password: "",
    role: "EMPLOYEE",
    department: "",
  });

  async function load() {
    const res = await fetch("/api/os/staff");
    if (!res.ok) {
      setMessage("직원 목록을 불러올 권한이 없거나 실패했습니다.");
      return;
    }
    const rows = ((await res.json()) as { staff: StaffRow[] }).staff;
    setStaff(rows);
    setLocals(Object.fromEntries(rows.map((row) => [row.id, localPart(row.email)])));
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function createStaff(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/os/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = (await res.json()) as { ok?: boolean; message?: string };
    if (!res.ok || !data.ok) {
      setMessage(data.message ?? "등록 실패");
      return;
    }
    setMessage("직원이 등록되었습니다. 로그인은 회사 메일로 합니다.");
    setForm({
      companyLocal: "",
      name: "",
      password: "",
      role: "EMPLOYEE",
      department: "",
    });
    await load();
  }

  async function saveMail(row: StaffRow) {
    const res = await fetch("/api/os/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, companyLocal: locals[row.id] ?? "" }),
    });
    const data = (await res.json()) as { message?: string };
    if (!res.ok) {
      setMessage(data.message ?? "주소를 저장하지 못했습니다.");
      return;
    }
    setMessage("회사 메일이 로그인 아이디로 저장되었습니다. 메일함은 워크스페이스에 그대로 둡니다.");
    await load();
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentStaffId || savingPassword) return;
    const formElement = event.currentTarget;
    const password = new FormData(formElement).get("newPassword");
    if (typeof password !== "string" || password.length < 10) return;

    setSavingPassword(true);
    setMessage("");
    try {
      const response = await fetch("/api/os/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: currentStaffId, password }),
      });
      if (!response.ok) throw new Error("Password change failed");
      formElement.reset();
      setMessage("현재 ERP 계정의 비밀번호를 변경했습니다.");
    } catch {
      setMessage("비밀번호를 변경하지 못했습니다.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function toggleActive(row: StaffRow) {
    const res = await fetch("/api/os/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, active: !row.active }),
    });
    if (!res.ok) {
      setMessage("상태를 바꾸지 못했습니다.");
      return;
    }
    setMessage(row.active ? "로그인을 막았습니다. 회사 메일 주소는 남아 있습니다." : "다시 로그인할 수 있습니다.");
    await load();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">직원 · 회사 메일</h1>
        <p className="mt-1 text-sm text-muted">
          재직 중인 사람의 로그인 아이디는 사람마다 하나인 @mzmedia.co.kr 주소입니다. 메일함은 구글 워크스페이스에서 만들고, 오피스는 그 주소를 지우지 않습니다. 고객사 드라이브 권한도 이 주소로 줍니다.
        </p>
      </div>

      {canEdit && <form
        onSubmit={createStaff}
        className="grid gap-3 rounded-2xl border border-line bg-white p-4 md:grid-cols-3"
      >
        <input
          required
          placeholder="이름"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm"
        />
        <label className="flex items-center rounded-xl border border-line bg-paper px-3 py-2 text-sm">
          <input
            required
            name="companyLocal"
            autoComplete="off"
            placeholder="name"
            value={form.companyLocal}
            onChange={(e) => setForm({ ...form, companyLocal: mailLocal(e.target.value) })}
            className="w-full bg-transparent outline-none"
          />
          <span className="shrink-0 text-muted">@mzmedia.co.kr</span>
        </label>
        <input
          required
          name="initialPassword"
          type="password"
          autoComplete="new-password"
          placeholder="초기 비밀번호"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm"
        />
        <select
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm"
        >
          {Object.entries(STAFF_ROLE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <input
          placeholder="부서"
          value={form.department}
          onChange={(e) => setForm({ ...form, department: e.target.value })}
          className="rounded-xl border border-line bg-paper px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white md:col-span-3 md:w-fit"
        >
          직원 등록
        </button>
      </form>}
      {canEdit && currentStaffId && <form onSubmit={changePassword} className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-4">
        <label className="grid gap-1 text-sm">
          내 ERP 계정 새 비밀번호
          <input required minLength={10} maxLength={64} type="password" name="newPassword" autoComplete="new-password" className="rounded-xl border border-line bg-paper px-3 py-2" />
        </label>
        <button type="submit" disabled={savingPassword} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white">
          비밀번호 변경
        </button>
      </form>}
      {message && <p role="status" className="text-sm text-muted">{message}</p>}

      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-line bg-paper text-xs text-muted">
            <tr>
              <th className="px-3 py-2">이름</th>
              <th className="px-3 py-2">회사 메일</th>
              <th className="px-3 py-2">역할</th>
              <th className="px-3 py-2">상태</th>
              {canEdit && <th className="px-3 py-2">계정 관리</th>}
            </tr>
          </thead>
          <tbody>
            {staff.map((row) => (
              <tr key={row.id} className="border-b border-line/70">
                <td className="px-3 py-2 font-medium">{row.name}</td>
                <td className="px-3 py-2">
                  {canEdit ? <div className="flex flex-wrap items-center gap-2">
                    <input
                      name={`staffMail-${row.id}`}
                      autoComplete="off"
                      value={locals[row.id] ?? ""}
                      onChange={(e) => setLocals({ ...locals, [row.id]: mailLocal(e.target.value) })}
                      placeholder="주소 앞부분"
                      className="w-36 rounded-lg border border-line px-2 py-1"
                    />
                    <span className="text-muted">@mzmedia.co.kr</span>
                    <button type="button" onClick={() => saveMail(row)} className="text-xs font-semibold text-accent">
                      저장
                    </button>
                  </div> : row.email || "—"}
                  {row.username !== row.email && (canEdit || !row.email) ? (
                    <p className="mt-1 text-xs text-muted">주소 저장 전 로그인: {row.username}</p>
                  ) : null}
                </td>
                <td className="px-3 py-2">{STAFF_ROLE_LABEL[row.role]}</td>
                <td className="px-3 py-2">{row.active ? "재직" : "비활성"}</td>
                {canEdit && <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => toggleActive(row)}
                    className="rounded-full border border-line px-3 py-1 text-xs font-semibold"
                  >
                    {row.active ? "비활성화" : "활성화"}
                  </button>
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
