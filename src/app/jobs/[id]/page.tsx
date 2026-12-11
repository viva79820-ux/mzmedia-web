import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  CatalogButton,
  CatalogContent,
  CatalogHero,
  CatalogShell,
  Facts,
  styles,
} from "@/components/catalog/Catalog";
import { POST_TYPE_LABEL } from "@/lib/job-categories";
import { findJobById, formatJobDate, getJobById } from "@/lib/jobs";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  try {
    const post = await findJobById(id);
    if (!post) return { title: "공고" };
    return {
      title: post.title,
      description: post.content.slice(0, 120),
    };
  } catch {
    return { title: "공고" };
  }
}

export default async function JobDetailPage({ params }: Params) {
  const { id } = await params;

  let post: Awaited<ReturnType<typeof getJobById>> = null;
  try {
    post = await getJobById(id);
  } catch {
    post = null;
  }

  if (!post) notFound();

  const rows: [string, string][] = [
    ["유형", POST_TYPE_LABEL[post.type]],
    ["카테고리", post.category],
    ["작성자", post.author.name],
    ["작성일", formatJobDate(post.createdAt)],
    ["조회", String(post.views)],
  ];
  if (post.location) rows.push(["지역", post.location]);
  if (post.budget) rows.push(["예산", post.budget]);
  if (post.contact) rows.push(["연락처", post.contact]);

  return (
    <CatalogShell>
      <CatalogHero
        title={post.title}
        description={`${post.category}${post.location ? ` · ${post.location}` : ""}`}
        crumbs={[{ href: `/jobs?type=${post.type}`, label: "작업의뢰정보" }]}
      />
      <CatalogContent>
        <div className={styles.split}>
          <article className={styles.panel}>
            <h2>공고 내용</h2>
            <p className={styles.article}>{post.content}</p>
            <div className={styles.actions}>
              <CatalogButton href={`/jobs?type=${post.type}`} tone="outline">
                목록으로 돌아가기
              </CatalogButton>
            </div>
          </article>
          <aside className={styles.panel}>
            <h2>공고 정보</h2>
            <Facts rows={rows} />
          </aside>
        </div>
      </CatalogContent>
    </CatalogShell>
  );
}
