# Database Setup Instructions (PostgreSQL & Local SQLite)

SkinCare AI uses **SQLAlchemy 2.0 ORM** with 13 core normalized tables plus 2 supporting tables (`saved_articles`, `chat_messages`).

## Option A: Local Zero-Config SQLite (Default)
By default (`DATABASE_URL` unset), FastAPI automatically creates and seeds:
`backend/storage/skincare_ai.db`

## Option B: PostgreSQL (Production / Docker)
1. Start PostgreSQL via Docker Compose:
   ```bash
   docker compose up -d postgres
   ```
2. Install the PostgreSQL driver in your Python environment:
   ```bash
   pip install "psycopg[binary]>=3.1.0"
   ```
3. Set `DATABASE_URL` in `backend/.env`:
   ```env
   DATABASE_URL=postgresql+psycopg://skincare:skincare_secret@localhost:5432/skincare_ai
   ```
4. Start the FastAPI server — tables and initial medically-reviewed articles, dermatologists, and model registry records are initialized automatically on startup.
