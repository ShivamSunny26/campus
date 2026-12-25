# Campus Hustle Frontend

Campus Hustle is a responsive, static-hosted single-page marketplace UI. This update preserves the existing visual design and connects the currently implemented flows to the FastAPI backend.

## Active backend integration

The frontend currently uses these registered backend routes:

| Feature | Endpoint | Status |
|---|---|---|
| Health check | `GET /health` | Connected |
| Register | `POST /api/v1/auth/register` | Connected |
| Sign in | `POST /api/v1/auth/login` | Connected |
| Refresh session | `POST /api/v1/auth/refresh` | Connected |
| Sign out | `POST /api/v1/auth/logout` | Connected |
| Current user | `GET /api/v1/auth/me` | Connected |
| List listings | `GET /api/v1/listings` | Connected |
| Listing details | `GET /api/v1/listings/{id}` | Connected |
| Create listing | `POST /api/v1/listings` | Connected |
| Update listing | `PATCH /api/v1/listings/{id}` | Connected |
| Delete listing | `DELETE /api/v1/listings/{id}` | Connected |

The API client uses the Vercel same-origin rewrite in deployed environments and the configured Render API URL for localhost development. JWT access tokens are attached to protected requests. Expired access tokens trigger a refresh attempt; if refresh fails, the local session is cleared.

## Important backend limitations

The current active API router does not yet expose endpoints for listing images, favourites, offers, conversations/messages, deals, handover PINs, reviews, payouts, or notifications.

The frontend therefore:
- Does not merge hardcoded sample listings into API results.
- Does not create a fake user profile if `/auth/me` fails.
- Does not show fabricated seller ratings, locations, or product photos.
- Blocks image publishing until an image-upload endpoint is available.
- Keeps saved items in this browser only; they are not synced to the account.
- Shows offers, chat, escrow, and settlement as unavailable until their backend routes are implemented.

## Project structure

```text
frontend/
├── api.js        # FastAPI client, JWT session lifecycle and listing methods
├── app.js        # SPA navigation, view state and UI rendering
├── index.html    # Existing Campus Hustle screens and visual markup
├── styles.css    # Responsive design refinements
├── package.json  # Static frontend metadata
└── vercel.json   # API and SPA rewrites for Vercel
```

## Build check

Run the JavaScript syntax check from the `frontend` directory:

```bash
npm run build
```

## Local development

Run a static server from the `frontend` directory:

```bash
python -m http.server 2501
```

Open `http://localhost:2501`. Localhost requests use the configured Render API URL. Ensure the backend CORS allowlist includes the local origin.

## Deployment

Deploy the `frontend` directory as a static site on Vercel, or deploy the repository using the root Vercel configuration. The Vercel rewrite proxies `/api/*` and `/health` to the Render backend.

## Next backend work

To make the remaining screens fully data-driven, implement and register API routes for media uploads, favourites, offers, conversations, messages, deals, handover verification, reviews and notifications. Then connect those routes through `api.js` and replace the current unavailable-state messages with real server state.
