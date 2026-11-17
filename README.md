# SCISENSE / EDUC

SCISENSE is a mobile-friendly Grade 10 Science learning application for the eight-session homeostasis and feedback-mechanisms intervention. It uses React, Vite, TypeScript, Tailwind CSS, Express, and PostgreSQL.

## Learning flow

```text
Register / Login
-> Teacher assigns one fixed learning mode
-> One overall 30-item Pre-Test
-> Sessions 1-8 in order
   -> assigned learning material
   -> required story checks for Mode A
   -> standardized five-item session assessment
-> One overall 30-item Post-Test
-> Results and progress
```

Completion unlocks the next session; a passing score is not required. Official first attempts are stored separately and cannot be overwritten. Students cannot assign or change their own role or learning mode.

## Source traceability

- `references/chunking.docx` is authoritative for the sequence, objectives, learning-mode outlines, and five-item session assessments.
- `references/storyscript.docx` is authoritative for the complete Mika and Alex Mode A stories and story checks.
- `server/import-data/SCISENSE_30_Pretest_30_Posttest_Import_Package/scisense_pretest_posttest_60_questions.json` is the server-only official source for the versioned 30-item Overall Pre-Test and 30-item Overall Post-Test.
- `npm run content:check` validates the session DOCX sources without changing PostgreSQL.
- `npm run content:import` safely imports session content only.
- `npm run content:audit` verifies every session has Read & Explore content and exactly five assessment questions.
- `npm run assessments:validate` validates all 60 official overall questions, four-choice arrays, source mappings, and answer keys without database writes.
- `npm run assessments:import` creates new Draft overall-instrument versions without replacing historical versions or attempts.
- `npm run assessments:audit` compares imported database records with every official JSON value.

The session-content audit expects 8 sessions, 35 story parts, 27 story checks, 42 sourced vocabulary terms, and 40 session questions.

> Research-design caution: source Questions 1-30 cover competencies 1-4, while Questions 31-60 cover competencies 5-8. EDUC/BSEd should approve this partition before treating the percentage-point difference as a directly comparable pre/post gain.

## Required research assets still missing

- Explicit answer-key lines for Session assessments 1-4
- Prerecorded Mode B audio files
- Completed Mode C narrated videos and caption files

The Teacher Dashboard reports these gaps. It provides answer-key review, versioned overall-instrument approval, and per-session media upload and publication. The app does not invent or silently infer missing materials.

## Local setup

PostgreSQL must run on the school server computer.

```powershell
npm install
npm run db:setup
```

Enter the local PostgreSQL `postgres` password in the hidden prompt. Setup creates the `agham_angat` database if needed, applies all migrations, generates `.env`, and imports the session research documents. It does not import or publish the official overall instruments automatically.

For later schema and content updates:

```powershell
npm run db:migrate
npm run content:check
npm run content:import
npm run content:audit
npm run assessments:validate
npm run assessments:import
npm run assessments:audit
npm run db:schema-check
```

Always run `assessments:validate` first. The import remains Draft until an authorized teacher reviews and publishes each instrument from the Teacher Dashboard.

Start the API and web app:

```powershell
npm run dev
```

Open `http://localhost:5173` in Chrome or Brave. Phones on the same school Wi-Fi can use the network address printed by Vite. The server computer, PostgreSQL service, and terminal must remain running.

## Teacher authorization

Public registration creates students only. Authorize a teacher through trusted PostgreSQL administration:

```sql
update users
set role = 'teacher', teacher_authorized = true,
    grade_level = null, section = null
where email = 'teacher@example.com';
```

The Teacher Dashboard supports fixed mode assignment with an audit trail, source-question review, answer-key verification, controlled publication, local audio/video upload, session publication, student progress, and de-identified CSV export.

## PWA and connectivity

The production build includes a standalone PWA manifest, application icons, service worker, install guidance, and an offline fallback page. `/api/*` and `/media/*` are `NetworkOnly`, so authentication and private research data are not placed in service-worker runtime caches.

PWA installation outside `localhost` requires HTTPS. Render production configuration, environment variables, migration workflow, and Android installation instructions are in [`DEPLOYMENT.md`](DEPLOYMENT.md).

## Environment

`.env` is ignored by Git. Required values:

```env
DATABASE_URL=postgresql://postgres:your-password@localhost:5432/agham_angat
JWT_SECRET=replace-with-a-long-random-string
API_PORT=3001
ALLOWED_ORIGINS=http://localhost:5173
NODE_ENV=development
```

For production, set `NODE_ENV=production`; authentication cookies then use the `Secure` flag. Keep PostgreSQL credentials and JWT secrets out of source control.

## Validation

```powershell
npm run lint
npm run build
npm run test:pwa
npm run content:audit
npm run assessments:validate
npm run assessments:audit
npm run db:schema-check
```

The API health endpoint is `GET /api/health`.
