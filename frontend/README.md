# Campus Hustle — Frontend

A mobile-first campus marketplace built with **Vite, React, and TypeScript**. The interface keeps the original Campus Hustle visual identity: electric indigo, campus emerald, soft surfaces, and Plus Jakarta Sans.

## Requirements

- Node.js 20+
- npm
- The Campus Hustle FastAPI backend

## Setup

\`\`\`bash
npm install
npm run dev
\`\`\`

Vite starts at http://localhost:5173. Requests to \`/api/*\` and \`/health\` are proxied to the configured Render backend during local development.

## Build

\`\`\`bash
npm run build
npm run preview
\`\`\`

## Environment

Set \`VITE_API_BASE_URL\` only when the API is hosted at a different base URL. Leave it empty to use same-origin requests (recommended with the Vite proxy and Vercel rewrites).

## Current backend integration

The frontend uses only routes currently registered by the backend:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | \`/health\` | API availability |
| POST | \`/api/v1/auth/register\` | Create account |
| POST | \`/api/v1/auth/login\` | Sign in |
| POST | \`/api/v1/auth/refresh\` | Refresh session |
| POST | \`/api/v1/auth/logout\` | Sign out |
| GET | \`/api/v1/auth/me\` | Current account |
| GET | \`/api/v1/listings\` | Browse active listings |
| GET | \`/api/v1/listings/{id}\` | Listing details |
| POST | \`/api/v1/listings\` | Publish listing |
| PATCH | \`/api/v1/listings/{id}\` | Update listing (backend currently expects the complete listing payload) |
| DELETE | \`/api/v1/listings/{id}\` | Soft-delete listing |

The current UI supports account registration/sign-in, browsing, category filtering, search, publishing a listing, viewing the signed-in user's listings, and deleting the user's own listing.

Image uploads, favourites sync, chat, offers, deals, reviews, payouts, and notifications are intentionally not presented as working features because their routes are not currently registered in the backend.

## Deployment

Deploy this directory as the Vercel project root. The included rewrites proxy API and health requests to the Render backend and route client-side paths to the Vite entry page. Configure the backend CORS allowlist for the deployed frontend origin if requests are made cross-origin.