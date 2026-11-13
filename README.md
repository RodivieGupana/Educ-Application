# SCISENSE / EDUC

SCISENSE is a mobile-friendly Grade 10 Science learning application for the eight-session homeostasis and feedback-mechanisms intervention described in the supplied research documents. It uses React, Vite, TypeScript, Tailwind CSS, Express, and local PostgreSQL.

## Implemented learning flow

```text
Register / Login
→ Teacher assigns one fixed learning mode
→ One overall 16-item Pre-Test
→ Sessions 1–8 in order
   → assigned learning material
   → required story checks for Mode A
   → standardized five-item session assessment
→ One overall 16-item Post-Test
→ Results and progress
```

Completion unlocks the next session; a passing score is not required. Official first attempts are stored separately and cannot be overwritten. Students cannot assign or change their own role or learning mode.

## Source traceability

- `references/chunking.docx` is authoritative for sequence, objectives, learning-mode outlines, session assessments, and the post-test.
- `references/storyscript.docx` is authoritative for the complete Mika and Alex Mode A stories and story checks.
- `npm run content:check` validates both DOCX files and expected source counts without changing PostgreSQL.
- `npm run content:import` reads both DOCX files, locks their SHA-256 content version, and safely upserts sourced records without deleting accounts, progress, attempts, teacher-authored questions, or existing question IDs.
- `npm run content:audit` verifies every session has Read & Explore content and exactly five assessment questions.

The audit currently contains 8 sessions, 35 story parts, 27 story checks, 42 sourced vocabulary terms, 40 session questions, and 16 post-test questions.

## Required research inputs still missing

The supplied files do not contain:

- The official 16-item overall Pre-Test
- Explicit answer-key lines for Session assessments 1–4
- Prerecorded Mode B audio files
- Completed Mode C narrated videos and caption files

The teacher dashboard reports these gaps. It provides a JSON assessment-import workflow, answer-key review, and per-session media upload and publication. The app does not invent or silently infer these materials.

Assessment import JSON format:

```json
{
  "questions": [
    {
      "prompt": "Teacher-approved question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctOption": 0,
      "explanation": "Optional post-submission explanation"
    }
  ]
}
```

`correctOption` is zero-based: `0` = A, `1` = B, `2` = C, `3` = D.

## Local setup

PostgreSQL must run on the school server computer.

```powershell
npm install
npm run db:setup
```

Enter the local PostgreSQL `postgres` password in the hidden prompt. Setup creates the `agham_angat` database if needed, applies both migrations, generates `.env`, and imports the research documents.

For later schema updates:

```powershell
npm run db:migrate
npm run content:check
npm run content:import
npm run content:audit
```

Start the API and web app:

```powershell
npm run dev
```

Open `http://localhost:5173` in Chrome or Brave. Phones on the same school Wi-Fi can use the network address printed by Vite. The server computer, PostgreSQL service, and terminal must remain running.

## Teacher authorization

Public registration creates students only. After the teacher registers, authorize that exact account through PostgreSQL:

```sql
update users
set role = 'teacher', teacher_authorized = true,
    grade_level = null, section = null
where email = 'teacher@example.com';
```

The teacher dashboard supports fixed mode assignment with an audit trail, assessment review/publication, local audio/video upload, session publication, student progress, and de-identified CSV export.

## PWA and connectivity

The production build uses `vite-plugin-pwa` and Workbox. It includes a generated manifest, standalone display mode, 192×192 and 512×512 PNG icons, a 512×512 maskable icon, service worker, install prompt support, manual Android instructions, and an offline fallback page. `/api/*` and `/media/*` are explicitly `NetworkOnly`, so authentication and private research data are never placed in service-worker runtime caches.

PWA installation outside `localhost` requires HTTPS. The Render-ready production configuration, exact commands, environment variables, safe migration workflow, and Android installation steps are in [`DEPLOYMENT.md`](DEPLOYMENT.md). The root [`render.yaml`](render.yaml) provisions one Node Web Service, managed PostgreSQL, and persistent media storage in Singapore.

## Environment

`.env` is ignored by Git. Required values:

```env
DATABASE_URL=postgresql://postgres:your-password@localhost:5432/agham_angat
JWT_SECRET=replace-with-a-long-random-string
API_PORT=3001
ALLOWED_ORIGINS=http://localhost:5173
NODE_ENV=development
```

For production, set `NODE_ENV=production`; authentication cookies then use the `Secure` flag. Rotate the PostgreSQL password and JWT secret if an environment file or credential has been shared.

## Validation

```powershell
npm run lint
npm run build
npm run test:pwa
npm run content:audit
```

The API health endpoint is `GET /api/health`.
