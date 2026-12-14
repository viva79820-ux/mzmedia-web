# 데이터베이스와 Vercel

Neon은 **현재 사용하지 않는다.** 아래 1~5절은 운영 기준이다. 로컬·검수용 빈 DB는 6절을 그대로 따른다.

## 1. 운영 데이터베이스

운영 DB는 Prisma Postgres(도쿄)다. 연결값은 Vercel production 전용 Sensitive 변수다. 값을 저장소, 문서, 채팅에 복사하지 않으며, 이 환경에서는 읽을 수 없다. Vercel 함수 리전은 `hnd1`이다.

## 2. 로컬 `.env` 설정

루트의 `.env.example`을 복사해 `.env`를 만듭니다. (`.env`는 Git에 올리지 않습니다.)

```bash
cp .env.example .env
```

| 변수 | 설명 |
|------|------|
| `DATABASE_URL` | 로컬·검수용 연결 문자열. 운영 값은 넣지 않는다. |
| `AUTH_SECRET` | JWT 쿠키 서명용 비밀키 (16자 이상) |

`AUTH_SECRET` 생성 예:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

빈 DB를 만들 때는 6절처럼 연결 주소를 현재 세션에만 둔다.

## 3. 스키마 반영

운영 DB에는 `_prisma_migrations`가 없다. 운영에는 다음을 쓰지 않는다.

- `db push` (`npm run db:push`)
- `migrate deploy` (`npm run db:migrate`)
- `migrate reset`

운영에 적용할 SQL은 `prisma/migrations`의 파일이다. Prisma MCP의 스키마 변경 도구로, 승인을 받은 뒤 한 트랜잭션에 적용한다.

`db push`는 스키마에 없는 런타임 테이블(`HomeAsk`, `HomeInquiry`)을 지우려 한다. `db:migrate`는 빈 DB에서도 6절의 이유로 멈춘다. 빈 DB 초기화는 6절만 사용한다.

## 4. Vercel Environment Variables

운영 `DATABASE_URL`은 production 전용 Sensitive 변수로 이미 있다. 값을 조회하거나 문서에 적지 않는다. 함수 리전은 `hnd1`이다.

`AUTH_SECRET`은 배포 전용 비밀키로 둔다. 운영 연결 문자열을 Preview·Development에 복사하지 않는다.

## 5. 배포 반영

1. 변경사항을 Git에 푸시
2. Vercel이 자동 재배포
3. `postinstall` / `build`에서 `prisma generate`가 실행됨
4. 스키마 변경이 있으면 앱 배포 전에 3절의 운영 SQL 절차를 마친다. 배포 명령으로 DB를 맞추지 않는다.

## 6. 로컬·검수용 빈 DB 초기화

### 빈 DB에서 `migrate deploy`가 멈추는 이유

`prisma/migrations`에는 초기 공고·주문·급여·AI 오피스 테이블만 있다. 이후 스키마에 추가된 카탈로그(82f864d), 직원 CRM(54db305), 견적·계약·알림(f21d13f), 오피스 에이전트(4029e49)는 마이그레이션 SQL 없이 `db push`로 반영됐다. 저장소의 어느 커밋에도 `CREATE TABLE "Staff"`가 없다. 그래서 빈 DB에서는 `20261118143000_work_slot`이 `P3018` / `42P01`(`relation "Staff" does not exist`)로 실패한다. 실패한 DB에는 `WorkSlot` 테이블과 실패 기록이 남으므로 그대로 버리고 새로 만든다.

| 마이그레이션 | 앞에서 만들어져 있어야 하는 객체 | 그 객체가 생긴 곳 |
| --- | --- | --- |
| `20261118143000_work_slot` | `Staff` (외래 키 2개) | 54db305 스키마, SQL 없음 |
| `20261118160000_inbox_item` | `Staff` (외래 키 2개) | 54db305 스키마, SQL 없음 |
| `20261118170000_company_email` | `Staff."email"` | 54db305 스키마, SQL 없음 |
| `20261118180000_office_draft` | `Staff` | 54db305 스키마, SQL 없음 |
| `20261118190000_project_chat` | `OsNotification`, `Staff` | f21d13f·54db305 스키마, SQL 없음 |
| `20261119002000_customer_pm` | `Customer`, `Staff` | 54db305 스키마, SQL 없음 |

`OfficeAgent`·`OfficeDelegation`은 `src/lib/office/schema.ts`, `HomeAsk`·`HomeInquiry`는 `src/lib/home/`의 저장소 코드가 실행 중에 `CREATE TABLE IF NOT EXISTS`로 만든다. `HomeAsk`·`HomeInquiry`는 Prisma 스키마에 없다.

### 절차 (Windows, 관리자 권한·Docker 없이)

저장소 루트의 PowerShell에서 `npm ci`를 마친 뒤 실행한다. 연결 주소는 현재 PowerShell 세션에만 두고 `.env`나 Vercel에 넣지 않는다. 포트는 다른 작업과 겹치지 않는 값으로 바꾼다.

```powershell
$qa = Join-Path $env:TEMP ("mz-qa-db-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
$port = 55432
New-Item -ItemType Directory $qa | Out-Null
npm install --prefix $qa --no-save --no-audit --no-fund "@embedded-postgres/windows-x64@17.12.0-beta.19"
$bin = "$qa\node_modules\@embedded-postgres\windows-x64\native\bin"
& "$bin\initdb.exe" -D "$qa\data" -U mzqa --auth=trust -E UTF8 --locale=C
$pg = Start-Process "$bin\postgres.exe" -ArgumentList "-D", "$qa\data", "-h", "127.0.0.1", "-p", "$port" -WindowStyle Hidden -PassThru

$env:DATABASE_URL = "postgresql://mzqa@127.0.0.1:$port/mz_qa"
npx prisma db push
npx prisma db execute --file prisma/migrations/20261118170000_company_email/migration.sql
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
npx prisma generate
```

- `db push`가 `mz_qa` DB를 만들고 현재 스키마 전체(`Staff`, `Customer`, `Lead`, `EstimateInquiry` 등)를 반영한다.
- `company_email`은 스키마로 표현되지 않는 부분 유일 인덱스라서 SQL만 따로 실행한다. 적용 기록은 남기지 않는다.
- `migrate diff --exit-code`가 0이면 DB와 스키마가 같다. 2면 차이가 있다.
- 이 DB에서 `npx prisma migrate status`는 12개 미적용으로 나온다. 정상이다. 이 DB에 `migrate deploy`나 `migrate resolve`를 실행하지 않는다.
- 같은 세션에서 `AUTH_SECRET`을 임시로 정하고 `npm run dev`로 앱을 띄운다.

정리:

```powershell
& "$bin\pg_ctl.exe" stop -D "$qa\data" -m fast
Remove-Item Env:DATABASE_URL
Remove-Item -Recurse -Force $qa
```

## 참고

- 템플릿: 루트 [`.env.example`](../.env.example)
- README 요약: [README.md](../README.md)의 “데이터베이스” 절
