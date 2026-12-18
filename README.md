# Campus Hustle

A campus-focused peer-to-peer marketplace concept built around student listings, offers, conversations and trust workflows. This repository currently contains a FastAPI backend foundation and a frontend workspace.

> **Project status:** Active development. The backend exposes authentication, user and listing route groups. The frontend package currently contains a minimal build placeholder; do not treat the UI as a finished production application.

## Backend at a glance

- **Framework:** FastAPI
- **Database:** PostgreSQL
- **ORM:** SQLAlchemy 2.x with async sessions
- **Migrations:** Alembic
- **Validation/configuration:** Pydantic v2 and pydantic-settings
- **Authentication:** JWT access tokens and rotating refresh sessions
- **Password security:** Argon2 hashing
- **Supporting services:** Redis integration, audit events and security middleware
- **Testing foundation:** pytest and HTTPX

## Domain capabilities represented in the backend

The current model package includes:

- Users and refresh sessions
- Marketplace listings, favourites and reviews
- Conversations, members and messages
- Offers and deals
- Reports and audit events

The API router currently registers the following route groups:

| Prefix | Responsibility |
|---|---|
| `/api/v1/auth` | Authentication workflows |
| `/api/v1/users` | User-related operations |
| `/api/v1/listings` | Marketplace listings |

The exact active endpoints and request/response schemas are available from the running API's OpenAPI documentation when debug mode is enabled.

## Architecture

```mermaid
flowchart LR
    Client[Client application] --> API[FastAPI application]
    API --> Auth[Authentication and authorization]
    API --> Routes[Versioned API routes]
    Routes --> Domain[Marketplace domain models]
    Domain --> DB[(PostgreSQL)]
    API --> Cache[(Redis integration)]
    API --> Audit[Audit events]
```

## Repository layout

```text
.
├── backend/
│   ├── app/
│   │   ├── api/v1/       # Versioned API routers
│   │   ├── core/         # Configuration, middleware and security
│   │   ├── db/           # Database session and engine
│   │   └── models/       # User, listing, chat, deal and safety models
│   ├── migrations/       # Alembic migration history
│   ├── tests/            # Backend tests
│   ├── main.py           # FastAPI application
│   └── requirements.txt
└── frontend/             # Frontend workspace (currently a minimal scaffold)
```

## Run the backend locally

Requirements: Python 3.12+, PostgreSQL and optionally Redis.

### 1. Create an environment

```bash
cd backend
python -m venv .venv
```

Activate it:

```powershell
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux
source .venv/bin/activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and configure the database URL, a strong secret key, allowed browser origins and Redis settings as needed.

Never commit real credentials or production secrets.

### 4. Apply migrations and start the API

Use the migration commands documented in `backend/README.md`, then start the application:

```bash
fastapi dev main.py
```

The API health endpoint is `/health`. When debug mode is enabled, interactive API documentation is available at `/docs`.

## Security notes

The backend README and implementation describe Argon2 password hashing, hashed refresh-session storage, refresh-token rotation, configurable login/registration rate limiting, CORS allowlisting, security headers, audit events and server-side role/ownership checks.

These are implementation intentions and controls, not a claim of formal security certification. Review configuration and run security tests before production use.

## Testing

The backend dependencies include pytest, pytest-asyncio and HTTPX. Run the test suite from the backend directory:

```bash
pytest
```

Document the actual test results and coverage after running them in your environment.

## Development notes

- Keep secrets in environment variables.
- Use Alembic migrations for schema changes.
- Keep request validation in Pydantic schemas.
- Keep persistence logic and domain rules out of the application entry point.
- Add tests for authorization, ownership checks, refresh-session rotation and marketplace workflows.

## Author

**Shivam Kumar** · [GitHub](https://github.com/ShivamSunny26) · [LinkedIn](https://www.linkedin.com/in/shivamkumar2607/)
