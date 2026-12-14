"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../erp.module.css";

type Cell = { group: "OWNER" | "MANAGER" | "STAFF"; label: string; visible: boolean; locked: boolean };
type Row = { key: string; label: string; path: string; kind: "new" | "existing"; ready: boolean; cells: Cell[] };

export function AccessEditor({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState(rows);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  function toggle(key: string, group: Cell["group"]) {
    setDraft((current) =>
      current.map((row) =>
        row.key !== key
          ? row
          : {
              ...row,
              cells: row.cells.map((cell) =>
                cell.group !== group || cell.locked ? cell : { ...cell, visible: !cell.visible },
              ),
            },
      ),
    );
  }

  async function save() {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/erp/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: draft.flatMap((row) => row.cells.map((cell) => ({ key: row.key, group: cell.group, visible: cell.visible }))),
        }),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !data.ok) {
        setMessage(data.message ?? "저장하지 못했습니다.");
        return;
      }
      setMessage("저장했습니다.");
      router.refresh();
    } catch {
      setMessage("저장하지 못했습니다.");
    } finally {
      setPending(false);
    }
  }

  function table(kind: Row["kind"], heading: string) {
    const items = draft.filter((row) => row.kind === kind);
    return (
      <section className={styles.card}>
        <div className={styles.cardHeader}><h2>{heading}</h2></div>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>화면</th>
                <th>주소</th>
                {items[0]?.cells.map((cell) => <th key={cell.group}>{cell.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}{row.ready ? "" : <span className={styles.badge}>준비 중</span>}</td>
                  <td>{row.path}</td>
                  {row.cells.map((cell) => (
                    <td key={cell.group}>
                      <button
                        type="button"
                        className={cell.visible ? styles.toggleOn : styles.toggleOff}
                        aria-pressed={cell.visible}
                        disabled={cell.locked || pending}
                        onClick={() => toggle(row.key, cell.group)}
                      >
                        {cell.visible ? "표시" : "숨김"}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  return (
    <div className={styles.stack}>
      {table("new", "새 화면")}
      {table("existing", "기존 화면")}
      <div className={styles.controls}>
        <button type="button" className={`${styles.button} ${styles.primary}`} disabled={pending} onClick={() => save().catch(() => undefined)}>
          {pending ? "저장 중" : "저장"}
        </button>
        {message && <p className={styles.muted}>{message}</p>}
      </div>
    </div>
  );
}
