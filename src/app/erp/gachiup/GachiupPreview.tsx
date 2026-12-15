"use client";

import { useEffect, useRef, useState } from "react";
import {
  FIELDS,
  type FieldKey,
  type Mapping,
  type SheetGrid,
  analyze,
  columnChoices,
  headerChoices,
  rejectBytes,
  rejectFile,
} from "@/lib/gachiup-preview";
import styles from "../erp.module.css";

type Loaded = { sheets: SheetGrid[]; omittedSheets: number };

export function GachiupPreview() {
  const fileRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLSelectElement>(null);
  const focusSheet = useRef(false);
  const [error, setError] = useState("");
  const [book, setBook] = useState<Loaded | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [headerIndex, setHeaderIndex] = useState(0);
  const [mapping, setMapping] = useState<Mapping>({});

  async function onFile(file: File | undefined) {
    setError("");
    setBook(null);
    setMapping({});
    if (!file) return;
    const rejected = rejectFile(file.name, file.size);
    if (rejected) {
      setError(rejected);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const badBytes = rejectBytes(bytes);
      if (badBytes) throw new Error(badBytes);
      const { readWorkbook } = await import("@/lib/gachiup-sheet");
      const loaded = readWorkbook(bytes);
      setBook(loaded);
      setSheetIndex(0);
      setHeaderIndex(0);
      focusSheet.current = true;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      setError(/파일|시트|암호/.test(message) ? message : "엑셀 파일을 읽지 못했습니다. .xlsx 파일인지 확인해 주세요.");
    }
  }

  useEffect(() => {
    if (!focusSheet.current || !book) return;
    focusSheet.current = false;
    sheetRef.current?.focus();
  }, [book]);

  const sheet = book?.sheets[sheetIndex];
  const headers = headerChoices(sheet?.rows ?? []);
  const width = sheet?.rows.reduce((max, row) => Math.max(max, row.length), 0) ?? 0;
  const header = Array.from({ length: width }, (_, index) => sheet?.rows[headerIndex]?.[index] ?? "");
  const columns = columnChoices(header);
  const report = sheet ? analyze(sheet.rows, headerIndex, mapping) : null;

  function choose(key: FieldKey, value: string) {
    setMapping((current) => {
      const next = { ...current };
      if (value === "") delete next[key];
      else next[key] = Number(value);
      return next;
    });
  }

  return (
    <div className={styles.preview}>
      <p className={styles.warning}>
        직원 식별, 근무일, 출근·퇴근 시각, 휴게, 근무시간은 현재 회사 파일에서 확인할 항목입니다.
        이름만으로 계정을 연결하지 않고, 근무시간에서 휴게를 빼지 않습니다.
      </p>
      <article className={`${styles.card} ${styles.padded}`}>
        <label className={styles.field}>
          엑셀 파일
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(event) => void onFile(event.target.files?.[0])}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {book && sheet && (
          <>
            <div className={styles.formGrid}>
              <label className={styles.field}>
                시트
                <select
                  ref={sheetRef}
                  value={sheetIndex}
                  onChange={(event) => {
                    setSheetIndex(Number(event.target.value));
                    setHeaderIndex(0);
                    setMapping({});
                  }}
                >
                  {book.sheets.map((item, index) => <option key={`${item.name}-${index}`} value={index}>{item.name || `시트 ${index + 1}`}</option>)}
                </select>
              </label>
              <label className={styles.field}>
                헤더 행
                <select value={headerIndex} onChange={(event) => setHeaderIndex(Number(event.target.value))}>
                  {headers.map((choice) => <option key={choice.index} value={choice.index}>{choice.label}</option>)}
                </select>
              </label>
            </div>
            {book.omittedSheets > 0 && <p className={styles.muted}>시트는 앞에서 20개만 보여 줍니다.</p>}
            {sheet.truncatedRows && <p className={styles.muted}>앞쪽 320행만 읽었습니다. 그 다음 행은 이 미리보기에 없습니다.</p>}
            {sheet.truncatedCols && <p className={styles.muted}>열은 A부터 32개만 보여 줍니다.</p>}
            <p className={styles.muted}>열 연결</p>
            <div className={styles.formGrid}>
              {FIELDS.map((field) => (
                <label className={styles.field} key={field.key}>
                  {field.label}
                  <select value={mapping[field.key] ?? ""} onChange={(event) => choose(field.key, event.target.value)}>
                    <option value="">연결 안 함</option>
                    {columns.map((column) => <option key={column.index} value={column.index}>{column.label}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </>
        )}
      </article>
      {report && (
        <article className={`${styles.card} ${styles.padded}`}>
          <h2>확인할 내용</h2>
          <ul aria-live="polite">
            {report.lines.map((line) => <li key={line}>{line}</li>)}
            {report.hiddenRows > 0 && <li>표는 앞 {report.preview.length}행이고, 확인은 {report.dataRows}행까지 했습니다.</li>}
          </ul>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>행</th>
                  {columns.map((column) => <th key={column.index}>{column.label}</th>)}
                  <th>확인</th>
                </tr>
              </thead>
              <tbody>
                {report.preview.map((row) => (
                  <tr key={row.row} className={row.messages.length ? styles.issue : undefined} data-row={row.row}>
                    <td>{row.row}</td>
                    {columns.map((column) => <td key={column.index}>{row.cells[column.index] ?? ""}</td>)}
                    <td>{row.messages.join(" ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.preview.length === 0 && <p className={styles.empty}>보여줄 행이 없습니다.</p>}
        </article>
      )}
    </div>
  );
}
