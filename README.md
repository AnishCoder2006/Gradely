<div align="center">

# Gradely

**A student records platform with separate portals for admins, teachers and students.**

Grades, attendance, fees and announcements in one place, with Razorpay payments processed exactly once and
real-time updates over Socket.IO.

[![CI](https://github.com/AnishCoder2006/Gradely/actions/workflows/ci.yml/badge.svg)](https://github.com/AnishCoder2006/Gradely/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-FF4438?logo=redis&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?logo=socketdotio&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

**[Live demo](https://gradely-virid.vercel.app)** ·
[Features](#features) · [Screenshots](#screenshots) · [Architecture](#architecture) ·
[Engineering highlights](#engineering-highlights) · [Quick start](#quick-start) · [Testing](#testing-and-ci)

<br/>

<img src="docs/images/student-attendance-dark.webp" alt="A student's attendance page in dark mode: overall 90%, per-course tabs and a dated present/absent log" width="900"/>

<sub>A student's attendance: overall rate, a tab per course, and every marked lecture.</sub>

</div>

---

## Features

| | |
|---|---|
| **Three portals, one app** | Admin, teacher and student views, with role-based access checked on every API route, not just hidden in the UI. |
| **Student onboarding** | Students sign up, complete a profile and submit it. An admin approves or rejects, and the student's portal unlocks on approval. |
| **Grades** | Teachers enter CIE and SEE marks. Students see a grade sheet, a credit-weighted GPA on a 10-point scale, and credits completed. |
| **Attendance** | Teachers mark attendance per course, date and lecture slot. Students see overall and per-course rates with a dated log. |
| **Fees and payments** | Admins publish fees. Students pay through Razorpay, and each payment is verified by signature and processed exactly once. |
| **Real-time** | Announcements, payment confirmations and a doubt forum with typing indicators and online presence, over Socket.IO. |
| **Security** | Admin accounts can't be self-registered, JWT sessions, bcrypt password hashing, optional TOTP two-factor login with QR enrollment, Helmet headers, Zod input validation. |
| **Light and dark themes** | Follows the system setting, switchable from the header. |

## Screenshots

<table>
<tr>
<td width="50%"><img src="docs/images/admin-approvals.webp" alt="Admin student approvals page"/><br/><sub><b>Admin:</b> review student registrations. Approved, pending and rejected are counted separately.</sub></td>
<td width="50%"><img src="docs/images/teacher-attendance.webp" alt="Teacher marking attendance"/><br/><sub><b>Teacher:</b> mark attendance for a course, date and lecture slot.</sub></td>
</tr>
<tr>
<td><img src="docs/images/student-grades.webp" alt="Student grade sheet with GPA"/><br/><sub><b>Student:</b> grade sheet, cumulative GPA and credits completed.</sub></td>
<td><img src="docs/images/student-progress.webp" alt="Student progress charts"/><br/><sub><b>Student:</b> score trajectory and attendance against scores, per course.</sub></td>
</tr>
<tr>
<td><img src="docs/images/admin-grades.webp" alt="Admin grades table with CIE and SEE records"/><br/><sub><b>Admin:</b> every CIE and SEE record, with pass rate and average score.</sub></td>
<td><img src="docs/images/fee-payments.webp" alt="Student fee payments page"/><br/><sub><b>Student:</b> outstanding fees, paid through Razorpay checkout.</sub></td>
</tr>
<tr>
<td colspan="2" align="center"><img src="docs/images/sign-in.webp" alt="Gradely sign-in page" width="640"/><br/><sub>Sign in or create an account. Two-factor codes are asked for here when enabled.</sub></td>
</tr>
</table>

## Architecture

```text
             React + Vite SPA  (Redux Toolkit, RTK Query)
                 |                          |
              REST /api                 Socket.IO
                 |                          |
        Express + TypeScript API  ------  Socket.IO server
        auth · RBAC · Zod · Helmet        rooms per user and per doubt thread
                 |                          |
     +-----------+-----------+              |
     |           |           |              |
  MongoDB      Redis      Kafka        Redis pub/sub adapter
  (11 models)  cache,     (optional)   (fan-out across API instances)
               adapter       |
                             v
                    payment.completed
                             |
            idempotent handler: audit log, receipt number,
            real-time "payment completed" push to the student
```

**One payment, two paths, one handler.** When a payment is verified, the API publishes a `payment.completed`
event if Kafka is enabled, or calls the same handler directly if it isn't. Either way, the handler records the
event's ID first and skips any event it has already seen. The live deployment runs without a broker, and the
full event-driven path runs locally with Docker Compose.

## Engineering highlights

| Problem | What was built | How it's checked |
|---|---|---|
| A redelivered payment event could create a second receipt and audit entry | Each event ID is inserted into a `ProcessedEvent` collection with a **unique index** before any side effect runs. A duplicate-key error means "already done", so the handler returns early | Test: the same `payment.completed` event delivered twice produces one audit entry |
| Payment confirmations can be forged | The checkout callback and the Razorpay **webhook** both verify an **HMAC-SHA256 signature**; the webhook compares it with `crypto.timingSafeEqual` on the raw request body | Tests: a valid signature marks the payment paid; a tampered one marks it failed |
| Free hosting has no message broker | `KAFKA_ENABLED` and `REDIS_ENABLED` switch the dependencies off; payments fall back to the synchronous path and caching to in-memory | `GET /api/health` reports a switched-off dependency as `disabled`, not `down`, and returns 503 only when an *enabled* one is unreachable |
| Real-time events must reach users on any server instance | Socket.IO uses the **Redis pub/sub adapter**, so an event emitted on one instance reaches sockets on all of them | Runs in the live deployment |
| Access rules must hold at the API, not only in the UI | `protect` (JWT) and `restrictTo(...roles)` middleware on every route; teachers can mark attendance only for courses assigned to them | Tests: each role is allowed or denied on representative routes |
| Anyone could sign up as an admin | Public sign-up accepts only `student` or `teacher` and answers `admin` with 403; admins are created with `npm run create-admin`, which reads credentials from environment variables and never resets an existing password | Tests: admin sign-up is refused, unknown roles are rejected, the command creates or promotes without touching passwords |
| Repeated reads of the announcements feed | A Redis response cache with a 3-minute TTL, cleared whenever an announcement is created or deleted; responses carry `X-Cache: HIT` or `MISS` | Test: cache hits, misses, writes and pattern clearing, plus the fallback when Redis is off |

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite, Redux Toolkit, RTK Query, React Router, Recharts, Socket.IO client, jsPDF, Lucide icons |
| Backend | Node.js, Express, TypeScript, Mongoose, Zod, Helmet, Pino, Socket.IO |
| Data | MongoDB, Redis (`redis` client, Socket.IO adapter), Kafka via KafkaJS (optional) |
| Auth and payments | JWT, bcryptjs, otplib (TOTP), qrcode, Razorpay |
| Testing | Vitest, Supertest, mongodb-memory-server |
| Operations | Docker (multi-stage images), Docker Compose, Nginx, GitHub Actions, Vercel, Render |

## Quick start

**Everything in Docker,** including MongoDB, Redis and Kafka:

```bash
git clone https://github.com/AnishCoder2006/Gradely.git
cd Gradely
cp .env.example .env        # set JWT_SECRET; Razorpay keys are optional
docker compose up --build
```

| Service | URL |
|---|---|
| App | http://localhost:5173 |
| API | http://localhost:5000 |
| Health | http://localhost:5000/api/health |

**Or run the two apps directly** (Node 22, plus a local MongoDB):

```bash
# terminal 1: API
cd student-record-backend
cat > .env <<'ENV'
MONGO_URI=mongodb://localhost:27017/gradely
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_URL=http://localhost:5173
REDIS_ENABLED=false
KAFKA_ENABLED=false
ENV
npm ci && npm run dev

# terminal 2: web app
cd student-record-management
npm ci && npm run dev
```

Sign-up creates students and teachers only. Create an admin from the command line; the password comes from an
environment variable so it never appears in shell history:

```bash
cd student-record-backend
ADMIN_NAME="Your Name" ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='at-least-12-characters' npm run create-admin:dev
```

With Docker, run it inside the API container:
`docker compose exec -e ADMIN_NAME -e ADMIN_EMAIL -e ADMIN_PASSWORD backend npm run create-admin`, with the three
variables exported in your shell first. Given an existing email, the command promotes that account and leaves its
password unchanged.

<details>
<summary><b>Environment variables</b></summary>
<br/>

| Variable | Used by | Purpose |
|---|---|---|
| `MONGO_URI` | API | MongoDB connection string |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | API | Token signing and lifetime |
| `REDIS_ENABLED`, `REDIS_URL` | API | Cache, Socket.IO adapter (on unless set to `false`) |
| `KAFKA_ENABLED`, `KAFKA_BROKERS` | API | Event-driven payment path (on unless set to `false`) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | API | Payments |
| `CLIENT_URL` | API | CORS origin |
| `VITE_API_URL`, `VITE_SOCKET_URL` | Web app | Where the API and Socket.IO server live |

`.env` files are gitignored. The root `.env.example` lists what Docker Compose needs.

</details>

## Testing and CI

| Suite | Command | What it proves |
|---|---|---|
| Backend tests | `cd student-record-backend && npm test` | 32 tests in 9 files: payment idempotency, Razorpay signatures, JWT and TOTP, sign-up roles and admin creation, RBAC, the Redis cache and its fallback, GPA maths, the health check. MongoDB runs in memory |
| Type-check, lint, build | `npm run type-check && npm run lint && npm run build` in each app | Strict TypeScript and ESLint pass and both apps build |

GitHub Actions runs all of this on every push and pull request to `main`, with `node_modules` and the
in-memory MongoDB binary cached between runs.

## Deployment

The [live demo](https://gradely-virid.vercel.app) runs the web app on **Vercel** and the API on **Render**, with
managed MongoDB and Redis and Kafka switched off. The API is on a free plan, so the first request after a quiet
period can take up to a minute while it wakes.

Both apps ship as multi-stage Docker images: the API builds TypeScript and runs on a slim Node image, and the web
app is built by Vite and served by Nginx.

## Project structure

```
student-record-backend/       Express + TypeScript API
  src/controllers/            Route handlers: auth, students, courses, grades, attendance, fees, payments
  src/models/                 11 Mongoose models, including ProcessedEvent for idempotency
  src/middleware/             JWT auth, RBAC, response cache, rate limits, errors
  src/services/               Kafka, Redis, audit log
  src/socket.ts               Socket.IO server: presence, doubt threads, user rooms
student-record-management/    React + TypeScript web app
  src/pages/                  Admin, teacher and student pages
  src/store/                  Redux Toolkit store and RTK Query API
  src/components/             Layout, tables, charts, modals
docker-compose.yml            MongoDB, Redis, Kafka, API and web app
.github/workflows/ci.yml      Type-check, lint, test and build on every push
docs/images/                  Screenshots
```

## Limitations

- **The admin dashboard's charts are placeholders.** Its student and course counts are live, but the GPA tile and the
  two charts show sample values.
- **Rate limits are per instance.** A Redis store is wired in, but each limiter picks its store when the module
  loads, before Redis connects, so it uses memory.
- **Only the announcements feed is cached.** Other reads go to MongoDB every time.
- **The Kafka path runs only locally.** The live deployment uses the synchronous fallback, which runs the same
  handler.

---

<div align="center">
Built by <a href="https://github.com/AnishCoder2006">Anish</a> · <a href="https://anish-sh.vercel.app">Portfolio</a>
</div>
  