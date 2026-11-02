# SCISENSE production deployment

SCISENSE is deployed as one Node service that serves both the built React PWA and the Express API from the same HTTPS origin. PostgreSQL remains a separate persistent database. This arrangement preserves HTTP-only authentication cookies and avoids cross-origin installation and session problems.

## Required production services

- Node.js 20.19 or newer
- Persistent PostgreSQL database
- HTTPS-enabled Node hosting or a reverse proxy such as Nginx/Caddy
- Persistent mounted storage for teacher-uploaded audio, video, and caption files

Suitable Node hosts include Render, Railway, Fly.io, or a managed VPS. Vercel static hosting alone is insufficient for this Express/PostgreSQL/media-storage architecture.

## Environment variables

```env
NODE_ENV=production
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
DATABASE_SSL=true
DATABASE_SSL_REJECT_UNAUTHORIZED=true
DATABASE_POOL_SIZE=10
JWT_SECRET=generate-a-private-random-value-of-at-least-32-characters
ALLOWED_ORIGINS=https://scisense.example.edu.ph
MEDIA_ROOT=/var/data/scisense-media
PORT=3001
```

Many hosting providers inject `PORT` automatically. Use the supplied value. If the PostgreSQL provider requires SSL with a private or self-signed certificate, follow that provider's CA configuration; set `DATABASE_SSL_REJECT_UNAUTHORIZED=false` only when the provider explicitly requires it.

## Build and release commands

```bash
npm ci
npm run build
npm run db:migrate
npm run content:import
npm run test:pwa
```

Start command:

```bash
npm start
```

The production server serves `dist/`, returns `index.html` for React Router paths, exposes `/api`, and uses the mounted `MEDIA_ROOT` for uploaded learning media.

## HTTPS and proxy requirements

- Terminate HTTPS at the hosting platform or reverse proxy.
- Forward the original protocol so Express can issue `Secure` authentication cookies.
- Route the entire domain to the Node service, including `/api`, `/media`, `manifest.webmanifest`, and `sw.js`.
- Do not separately cache `/api/*` responses at a CDN or reverse proxy.
- Do not cache authentication responses or personalized student data.

After deployment, verify:

```text
https://your-domain/api/health
https://your-domain/manifest.webmanifest
https://your-domain/sw.js
```

Test a client-side route such as `/teacher` by refreshing it directly. It should return the React application rather than a server 404.

## Android installation

1. Open the HTTPS SCISENSE URL in Google Chrome on Android.
2. Sign in and tap **Install App** when Chrome exposes the installation prompt.
3. Confirm **Install**.
4. Launch SCISENSE from the Android home screen; it opens in standalone mode.

If the prompt is unavailable, tap SCISENSE's **How to install** button or Chrome's three-dot menu, choose **Install app** or **Add to Home screen**, and confirm.

SCISENSE remains primarily online. The offline fallback explains that login, synchronization, assessments, teacher updates, PostgreSQL data, and protected media require a connection.
