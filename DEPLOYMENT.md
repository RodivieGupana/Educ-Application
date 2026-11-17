# Deploy SCISENSE on Render

SCISENSE runs as one Render Web Service. Express serves the compiled React PWA and all `/api` routes from the same HTTPS origin. Render PostgreSQL is a separate managed datastore, not a second web service.

The repository includes [`render.yaml`](render.yaml), which creates:

- one paid Node web service in Singapore;
- one paid Render PostgreSQL database in Singapore, reachable over Render's private network;
- one 10 GB persistent disk for teacher-uploaded audio, video, and caption files;
- a health check at `/api/health`;
- an automatic pre-deploy migration step.

A paid web service is required for the persistent media disk and pre-deploy migrations. A free web service loses uploaded files whenever it restarts or redeploys.

## Deploy with the Blueprint

1. Push this repository to GitHub, GitLab, or Bitbucket. Never commit `.env`.
2. In Render, choose **New > Blueprint** and select the repository.
3. Confirm that Render found the root `render.yaml` file.
4. Review the paid web service, PostgreSQL, and disk costs, then apply the Blueprint.
5. Wait for the migration, build, health check, and deploy to finish.
6. Open `https://YOUR-SERVICE.onrender.com/api/health`; it must return `{"ok":true}`.

Render generates `JWT_SECRET` and injects the database's private `DATABASE_URL`. The database is private by default (`ipAllowList: []`). The app automatically permits its Render URL through `RENDER_EXTERNAL_URL`.

For a custom domain, add this environment variable and redeploy:

```env
ALLOWED_ORIGINS=https://scisense.example.edu.ph
```

Use a comma-separated list if both the custom domain and another browser origin must be allowed. Do not include a trailing slash.

## Exact Render commands

If configuring the Web Service manually instead of using the Blueprint, use:

```text
Build Command:      npm ci --include=dev && npm run build
Pre-Deploy Command: npm run render:release
Start Command:      npm start
Health Check Path:  /api/health
```

The start command executes `node server-dist/index.js`. Express reads Render's `PORT` and listens on `0.0.0.0`. Do not create a separate Render Static Site for the React frontend.

## Required environment variables

| Variable | Required value/source |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Render PostgreSQL **Internal Database URL** or a Blueprint `fromDatabase` reference |
| `JWT_SECRET` | Private random value of at least 32 characters; Blueprint generates it |
| `DATABASE_SSL` | `false` for Render's same-region internal URL |
| `DATABASE_POOL_SIZE` | `10` |
| `MEDIA_ROOT` | A path under the mounted disk, such as `/var/data/scisense/media` |

Render supplies `PORT`, `RENDER_EXTERNAL_URL`, and other `RENDER_*` variables automatically. Do not hardcode `PORT` or put any secret in `render.yaml` or source control.

The internal database URL travels over Render's private regional network and does not require TLS. If an external PostgreSQL provider is used instead, follow that provider's TLS instructions and set `DATABASE_SSL=true` only when its certificate chain is trusted. Do not disable certificate verification merely to suppress a connection error.

## Initialize a new database safely

Every deploy runs only the idempotent schema migrations:

```text
npm run render:release
```

The release command now applies migrations and immediately runs a read-only schema check. For the versioned overall assessments it must report `assessments.active_for_students`, `assessment_questions.source_question_number`, and the `one_active_overall_assessment_per_kind` index. If Render logs `column a.active_for_students does not exist`, the Web Service is connected to a database where `database/003_assessment_versions.sql` has not run; `a` is the `assessments` table alias.

This preserves existing users, attempts, progress, approvals, and assessment records. Research-document import remains a deliberate Render Shell operation rather than a schema migration.

The migrations create the eight session shells but do not parse binary DOCX content. Before importing into a database that already has users, open the Render PostgreSQL **Recovery** page, choose **Create export**, wait for it to finish, and download the backup. Paid Render PostgreSQL also provides point-in-time recovery.

After deploying this repository, open the paid Web Service's Render Shell and run exactly:

```text
npm run content:check
npm run content:import
npm run content:audit
```

`content:check` makes no database changes. The import runs in one transaction with an advisory lock, verifies both official source checksums, upserts by existing unique keys, preserves UUIDs, and never deletes questions. It skips assessment-question changes for published/approved instruments or instruments with official attempts. Teacher-imported question rows and teacher-reviewed answer keys are preserved. Running the same import again does not create duplicates.

Newly created session assessments remain `draft`; the import does not approve or publish them. Explicit answer keys for Session assessments 1-4 still require EDUC/BSEd validation. After the audit passes, reload the Teacher Dashboard and use Assessment Manager for review. Keep the backup until the online dashboard is verified.

## Import the versioned 30-item overall instruments

Create and retain a Render PostgreSQL backup first. Then use the Web Service's Render Shell and run these commands in order:

```text
npm run db:migrate
npm run assessments:validate
npm run assessments:import
npm run assessments:audit
```

`assessments:validate` is read-only. The import verifies the official source and JSON SHA-256 values, all 60 unique source numbers, four choices per question, answer-letter/index agreement, and exact 30+30 mappings. It creates a new content version and two Draft assessments in one locked transaction. It never deletes or rewrites historical versions, attempts, answers, scores, sessions, or student records. Repeating it is a verified no-op.

After the audit passes, open **Teacher Dashboard > Overall instruments**. Review the app/source question numbers and verified answer keys, then publish the Pre-Test and Post-Test separately. Publication is the only action that makes a new version active for students; the importer never publishes or activates an instrument.

Do not publish until EDUC/BSEd approves the study-design partition: source Questions 1-30 cover competencies 1-4, while source Questions 31-60 cover competencies 5-8.

## Preserve an existing local PostgreSQL database

Do not run an import or seed script over the existing records. The safest transfer is a PostgreSQL custom-format backup into a new, untouched Render database:

1. Stop student/teacher writes to the local app.
2. Create the Render PostgreSQL database in Singapore before creating the Web Service.
3. Temporarily allow only your current public IP in the database's inbound access settings.
4. Set local shell variables for the source URL and Render's **External Database URL** without saving either value in Git.
5. Run:

```powershell
pg_dump --format=custom --no-owner --no-acl --dbname "$env:DATABASE_URL" --file scisense.backup
pg_restore --exit-on-error --no-owner --no-acl --dbname "$env:RENDER_DATABASE_EXTERNAL_URL" scisense.backup
```

6. Remove the temporary public IP rule so the Render database is private again.
7. Create/sync the Web Service, connect it with the database's **Internal Database URL**, and let the idempotent migration run.
8. Copy existing uploaded media to the mounted disk separately; database rows do not contain the media file bytes.

Keep the backup until production login, assessments, progress, and media have been verified. Never use `--clean` against a database that contains the only copy of production records.

## Production verification

After deployment, verify all of the following:

```text
https://YOUR-SERVICE.onrender.com/api/health
https://YOUR-SERVICE.onrender.com/manifest.webmanifest
https://YOUR-SERVICE.onrender.com/sw.js
https://YOUR-SERVICE.onrender.com/teacher
```

- Register and sign in with a temporary student account.
- Confirm the login response sets `HttpOnly`, `Secure`, and `SameSite=Lax` on `agham_session`.
- Refresh `/student`, `/teacher`, and `/teacher/preview/1` directly; each must load the React app instead of returning a 404.
- Confirm teacher authorization, session preview, assessment review, and a small media upload.
- Confirm `/api/*` and `/media/*` still require the network and do not appear in service-worker caches.
- Run Lighthouse's PWA checks in Chrome and install SCISENSE on an Android test phone.

Local verification before pushing:

```powershell
npm run lint
npm run build
npm run test:pwa
npm run db:schema-check
npm run test:schema-migration
```

The repository also includes `npm run test:production`, which checks a running production build at `SMOKE_BASE_URL` (default `http://localhost:3100`). It creates and removes an isolated temporary student record while testing database access, login, secure cookies, SPA fallback, and PWA files.

## Android installation

1. Open the Render HTTPS URL in Google Chrome on Android.
2. Sign in, then tap SCISENSE's **Install App** button when available.
3. If Chrome does not show the prompt, open Chrome's three-dot menu and choose **Install app** or **Add to Home screen**.
4. Launch SCISENSE from the home screen. It opens in standalone mode.

SCISENSE remains primarily online. Login, PostgreSQL synchronization, assessments, teacher updates, and protected media require internet access; the service worker provides only the static shell and offline fallback guidance.
