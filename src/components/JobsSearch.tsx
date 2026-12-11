import { JOB_CATEGORIES, JOB_LOCATIONS } from "@/lib/job-categories";
import { styles } from "@/components/catalog/Catalog";

type JobsSearchProps = {
  type: "REQUEST" | "PROMOTE";
  category?: string;
  location?: string;
  q?: string;
};

export function JobsSearch({ type, category, location, q }: JobsSearchProps) {
  return (
    <form method="get" action="/jobs" className={styles.search}>
      <input type="hidden" name="type" value={type} />
      <label className={styles.field}>
        키워드
        <input name="q" defaultValue={q ?? ""} placeholder="제목·내용 검색" />
      </label>
      <label className={styles.field}>
        카테고리
        <select name="category" defaultValue={category ?? ""}>
          <option value="">전체</option>
          {JOB_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        지역
        <select name="location" defaultValue={location ?? ""}>
          <option value="">전체</option>
          {JOB_LOCATIONS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <button className={`${styles.button} ${styles.primary}`} type="submit">
        검색
      </button>
    </form>
  );
}
