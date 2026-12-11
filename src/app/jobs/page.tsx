import type { Metadata } from "next";
import Link from "next/link";
import {
  CatalogButton,
  CatalogContent,
  CatalogHero,
  CatalogShell,
  styles,
} from "@/components/catalog/Catalog";
import { JobsSearch } from "@/components/JobsSearch";
import { POST_TYPE_LABEL } from "@/lib/job-categories";
import { formatJobDate, listJobs } from "@/lib/jobs";

export const metadata: Metadata = {
  title: "작업의뢰정보",
  description: "작업의뢰·업체홍보 공고를 검색하고 열람하세요.",
};

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

function buildQuery(params: {
  type: string;
  category?: string;
  location?: string;
  q?: string;
  page?: number;
}) {
  const sp = new URLSearchParams();
  sp.set("type", params.type);
  if (params.category) sp.set("category", params.category);
  if (params.location) sp.set("location", params.location);
  if (params.q) sp.set("q", params.q);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  return `/jobs?${sp.toString()}`;
}

export default async function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const type = firstParam(sp.type) === "PROMOTE" ? "PROMOTE" : "REQUEST";
  const category = firstParam(sp.category);
  const location = firstParam(sp.location);
  const q = firstParam(sp.q);
  const requestedPage = Number(firstParam(sp.page));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  let result: Awaited<ReturnType<typeof listJobs>> | null = null;
  let loadError = false;
  try {
    result = await listJobs({ type, category, location, q, page });
  } catch {
    loadError = true;
  }

  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <CatalogShell>
      <CatalogHero
        title="작업의뢰정보"
        description="작업의뢰·업체홍보 공고를 찾을 수 있습니다. 검색과 열람은 누구나, 글쓰기는 회원만 가능합니다."
        actions={<CatalogButton href="/jobs/new">공고 등록</CatalogButton>}
      />
      <CatalogContent>
        <section className={`${styles.panel} ${styles.stack}`}>
          <JobsSearch type={type} category={category} location={location} q={q} />
          <div className={styles.tabs} aria-label="공고 종류">
            {(
              [
                ["REQUEST", POST_TYPE_LABEL.REQUEST],
                ["PROMOTE", POST_TYPE_LABEL.PROMOTE],
              ] as const
            ).map(([value, label]) => (
              <Link
                key={value}
                href={buildQuery({ type: value, category, location, q })}
                aria-current={type === value ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </div>
          {loadError ? (
            <p className={styles.error}>공고 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
          ) : result && result.posts.length === 0 ? (
            <div>
              <p>조건에 맞는 공고가 없습니다.</p>
              <div className={styles.actions}>
                <CatalogButton href="/jobs/new">공고 등록</CatalogButton>
              </div>
            </div>
          ) : (
            <>
              <p className={styles.quiet}>총 {result?.total ?? 0}건</p>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>구분</th>
                      <th>공고 제목</th>
                      <th>지역</th>
                      <th>비용</th>
                      <th>작성일</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result?.posts.map((post) => (
                      <tr key={post.id}>
                        <td>{POST_TYPE_LABEL[post.type]}</td>
                        <td>
                          <Link href={`/jobs/${post.id}`}>{post.title}</Link>
                        </td>
                        <td>{post.location || "—"}</td>
                        <td>{post.budget || "—"}</td>
                        <td>{formatJobDate(post.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 ? (
                <div className={styles.pager}>
                  {page > 1 ? (
                    <Link className={`${styles.button} ${styles.outline}`} href={buildQuery({ type, category, location, q, page: page - 1 })}>
                      이전
                    </Link>
                  ) : null}
                  <span className={styles.quiet}>
                    {page} / {totalPages}
                  </span>
                  {page < totalPages ? (
                    <Link className={`${styles.button} ${styles.outline}`} href={buildQuery({ type, category, location, q, page: page + 1 })}>
                      다음
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </section>
      </CatalogContent>
    </CatalogShell>
  );
}
