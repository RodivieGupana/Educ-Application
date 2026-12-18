# SCISENSE — Grade 10 Science Learning Application

**SCISENSE** is a mobile-friendly, online Science learning application for Grade 10 students studying **homeostasis and feedback mechanisms**. It provides eight structured learning sessions, interactive vocabulary support, teacher-assigned learning modes, assessments, and progress tracking. Students access it in a web browser or install it as a **Progressive Web App (PWA)** on supported devices.

**Live application:** https://scisense-app.onrender.com  
**Source repository:** https://github.com/RodivieGupana/SCISENSE

> SCISENSE is a web-based/PWA application, not a native Android APK. Core services such as login, assessments, media delivery, and progress synchronization require an internet connection.

## Technology stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, HTML, CSS | Responsive student and teacher interfaces |
| Backend | Node.js, Express | Authentication, assessment and progress APIs, media access |
| Database | PostgreSQL hosted on Neon | Accounts, assessments, scores, learning sessions, progress |
| Hosting | Render Web Service | Online application and backend |
| Mobile access | PWA | Installable web experience on supported devices |
| Learning media | SVG, MP3, MP4, WebVTT | Illustrations, audio lessons, video lessons, captions (where uploaded and published) |

## Main features

- **Student accounts:** registration, login, and progress tracking.
- **Teacher administration:** learner mode assignments, controlled publication of sessions and assessment versions, assessment review, student progress, and de-identified CSV reports.
- **Three assigned learning modes:** Mode A — Read & Explore; Mode B — Listen & Learn; Mode C — Watch & Learn. Audio, video, and captions must be uploaded and published by authorized teachers before those parts can be used.
- **Interactive Science content:** reading parts, story checks, and English/Filipino/Bisaya vocabulary explanations.
- **Assessments:** one 30-item Overall Pre-Test; five questions per session across eight sessions; one 30-item Overall Post-Test.
- **Progression:** completion of required activities, not a passing grade, unlocks the next eligible session. Official first attempts are preserved separately from reviews.
- **Student session status:** locked, available, or content unavailable, based on prerequisites, publication, and mode-specific material readiness.

## Student learning flow

```text
Register / Login
-> Teacher assigns one fixed learning mode
-> Complete the published 30-item Overall Pre-Test
-> Sessions 1–8 in order
   -> study assigned learning material
   -> complete required interactive activities
   -> submit the five-item session assessment
-> Complete the published 30-item Overall Post-Test
-> View results and learning progress
```

Students cannot change their own role or assigned learning mode. Sessions and assessments must be reviewed and published before official student access.

## Project structure

Key paths in this repository:

```text
src/                 React student and teacher interface
server/              Express API and server-side import data
database/            PostgreSQL migrations
scripts/             Setup, import, audit, and test scripts
references/          Source lesson documents (when authorized to distribute)
DEPLOYMENT.md        Production deployment and PWA guidance
README.md            Project overview and setup instructions
```

## Local setup (development)

**Prerequisites:** Node.js/npm, Git, and access to a **development PostgreSQL database**. Do not use the live Neon production database for local experiments or automated tests.

1. Clone the repository and enter the project directory:

   ```powershell
   git clone https://github.com/RodivieGupana/SCISENSE.git
   cd SCISENSE
   ```

2. Install dependencies:

   ```powershell
   npm install
   ```

3. Set up your database and local environment. Either use an authorized development PostgreSQL connection string in `.env`, or use the repository's Windows local-database setup helper if running PostgreSQL locally:

   ```powershell
   npm run db:setup
   ```

   The `db:setup` helper is intended for local PostgreSQL setup; it is **not** required when connecting to an already provisioned Neon database. Check its prompts and generated `.env` before use.

4. For a separately configured development database, apply the required migrations:

   ```powershell
   npm run db:migrate
   npm run db:schema-check
   ```

5. Start the frontend and API:

   ```powershell
   npm run dev
   ```

6. Open **http://localhost:5173** in a browser.

To access the app on another device during development, use the network address shown by Vite where network and firewall settings permit. The development API and database must remain running.

### Environment variables

Keep secrets in an untracked `.env` file or the hosting provider's secret settings. Example placeholders for local development:

```env
DATABASE_URL=postgresql://DEV_USER:DEV_PASSWORD@localhost:5432/DEV_DATABASE
JWT_SECRET=replace-with-a-long-unique-secret
API_PORT=3001
ALLOWED_ORIGINS=http://localhost:5173
NODE_ENV=development
```

For production, configure the Neon PostgreSQL connection and other required secrets in **Render → Web Service → Environment**. Set `NODE_ENV=production` and use a TLS-enabled database connection. Never commit real database passwords, JWT secrets, student records, or backups.

## Learning content and assessment imports

The application's source files include an auditable import workflow:

- `references/chunking.docx` — session sequence, learning-mode outlines, and five-question session assessments.
- `references/storyscript.docx` — Mode A story parts and story checks.
- `server/import-data/SCISENSE_30_Pretest_30_Posttest_Import_Package/scisense_pretest_posttest_60_questions.json` — source mapping for overall assessment Questions **1–30 (Pre-Test)** and **31–60 (Post-Test)**. This file includes answer keys and must only be shared when authorized.

On an appropriately configured **development** database, validate before importing:

```powershell
npm run content:check
npm run content:import
npm run content:audit
npm run assessments:validate
npm run assessments:import
npm run assessments:audit
```

The content-import audit expects **8 sessions, 35 story parts, 27 story checks, 42 vocabulary terms, and 40 session-assessment questions**. Overall imports create **Draft** assessment versions; authorized teachers must review and publish them. Imports must not replace historical student attempts.

> **Research-design caution:** Source Questions 1–30 cover competencies 1–4; Questions 31–60 cover competencies 5–8. The EDUC/BSEd researchers should confirm the appropriateness of comparing these Pre-Test/Post-Test results as a direct measure of learning gain.

## Content readiness and media

The Teacher Dashboard shows assessment answer-key readiness, session publication status, and per-part media availability. Some Mode B audio and Mode C video/caption materials may still be incomplete. **Published audio is not the same as a published session**, and a published session does not guarantee that every part in a student's assigned mode is available.

Audio, video, and WebVTT captions must be uploaded and published through the authorized teacher workflow. For production deployments, uploaded media need **durable external storage**: the Render Free Web Service filesystem is not persistent across restarts or redeployments. Do not claim an uploaded file is reliably playable solely because its database record says Published.

Likewise, verify any remaining session assessment answer keys before publishing; do not invent missing keys.

## Teacher authorization

Public registration creates student accounts. Teacher authorization must be performed by a trusted administrator, never through self-registration. For example, after verifying the intended account and using an authorized administrative database connection:

```sql
UPDATE users
SET role = 'teacher',
    teacher_authorized = true,
    grade_level = NULL,
    section = NULL
WHERE email = 'teacher@example.com';
```

Replace the example address and follow the project's access-control procedures; do not run this statement for an unverified account.

## PWA, deployment, and validation

The PWA includes an installable manifest, application icons, service worker, install guidance, and an offline fallback page. Authentication, API responses, and media access are **network-dependent** and should not be presented as fully offline features. HTTPS is required for installed PWA functionality in production.

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for deployment details. The deployed system uses **Render Web Service + Neon PostgreSQL**.

For project checks:

```powershell
npm run lint
npm run build
npm run test:pwa
npm run content:audit
npm run assessments:validate
npm run assessments:audit
npm run db:schema-check
```

The server health-check endpoint is **`GET /api/health`**.

## Academic submission notes

This repository contains the source code for a **mobile-friendly web/PWA application**. For evaluation, ensure the repository is accessible to the instructor (public after a security review, or private with explicit collaborator access) and that the current source code, this README, and `DEPLOYMENT.md` have been pushed to GitHub.
