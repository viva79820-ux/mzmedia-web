# Neon Postgres + Vercel 배포 체크리스트

작업의뢰정보 게시판은 **Neon 무료 Postgres**와 Vercel 환경 변수로 연결합니다.

## 1. Neon 프로젝트 생성

1. [Neon Console](https://console.neon.tech)에서 계정 생성·로그인
2. **New Project**로 프로젝트 생성 (리전은 가까운 곳 권장)
3. Dashboard → **Connection details**
4. **Pooled connection** URI 복사 (Vercel 서버리스에 권장)

형식 예:

```text
postgresql://USER:PASSWORD@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
```

## 2. 로컬 `.env` 설정

루트의 `.env.example`을 복사해 `.env`를 만듭니다. (`.env`는 Git에 올리지 않습니다.)

```bash
cp .env.example .env
```

필수 값:

| 변수 | 설명 |
|------|------|
| `DATABASE_URL` | Neon pooled connection string |
| `AUTH_SECRET` | JWT 쿠키 서명용 비밀키 (16자 이상) |

`AUTH_SECRET` 생성 예:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

로컬 `.env`가 아직 `localhost`를 가리키면 Neon URI로 교체하세요.

## 3. 스키마 반영

`DATABASE_URL`이 Neon을 가리키는 상태에서:

```bash
npm run db:push
```

마이그레이션 폴더를 쓰는 경우:

```bash
npm run db:migrate
```

> 위 두 명령은 **비어 있는 새 DB**에만 쓴다. 이미 운영 중인 DB에는 실행하지 않는다.
> `db push`는 스키마에 없는 런타임 테이블(`HomeAsk`, `HomeInquiry`)을 지우려 하고, `db:migrate`는 빈 DB에서도 아래 6절의 이유로 멈춘다.
> 운영 DB의 마이그레이션 이력 정리는 이력을 읽기 전용으로 확인한 뒤 별도로 결정한다.

## 4. Vercel Environment Variables

Vercel Project → **Settings → Environment Variables**에 추가합니다.

- `DATABASE_URL` = Neon pooled URI
- `AUTH_SECRET` = 로컬과 동일하거나 배포 전용 비밀키

Environment는 **Production / Preview / Development** 중 필요한 범위를 선택합니다.

## 5. 배포 반영

1. 변경사항을 Git에 푸시
2. Vercel이 자동 재배포
3. `postinstall` / `build`에서 `prisma generate`가 실행됨
4. **최초 배포 전**에 3번 단계로 Neon에 스키마가 반영되어 있어야 함

배포 후 확인:

- `/jobs` 목록·검색
- `/auth/signup` → `/auth/login`
- 로그인 후 `/jobs/new` 공고 등록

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
- README 요약: [README.md](../README.md)의 “Neon + Vercel 연결” 절
