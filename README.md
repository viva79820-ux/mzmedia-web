This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## 데이터베이스

운영 DB는 Prisma Postgres(도쿄)다. 연결값은 Vercel production 전용 Sensitive 변수라 이 저장소에 없다. Vercel 함수 리전은 `hnd1`이다. 운영에는 `_prisma_migrations`가 없으므로 `db push`, `migrate deploy`, `migrate reset`을 운영에 쓰지 않는다. 운영 SQL은 `prisma/migrations`의 파일을 Prisma MCP 스키마 변경 도구로, 승인을 받은 뒤 한 트랜잭션에 적용한다. Neon은 현재 사용하지 않는다. 로컬·검수용 빈 DB는 [docs/neon-vercel-setup.md](docs/neon-vercel-setup.md) 6절을 따른다.

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
