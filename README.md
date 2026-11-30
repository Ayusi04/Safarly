# Safarly

> **Discover more. Spend smarter. Travel better.**

Safarly is an AI-first travel companion focused on budget-conscious domestic travel within India.

## Project Documentation
- [Product Requirements (PRD)](./docs/PROJECT_REQUIREMENTS.md)
- [Technical Architecture](./docs/TECHNICAL_ARCHITECTURE.md)
- [Database Schema](./docs/DATABASE_SCHEMA.md)
- [Development Roadmap](./docs/DEVELOPMENT_ROADMAP.md)

## Folder Structure
- `client/` — React + Vite + TypeScript + Tailwind CSS frontend
- `server/` — Node.js + Express + TypeScript + Zod backend API
- `shared/` — Shared TypeScript interfaces used by both client and server
- `docs/` — Architecture, requirements, database schema, and roadmap

## Local Development

1. Copy `.env.example` to create your local environment files (`server/.env` and `client/.env`).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start both frontend and backend in development mode:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000` (proxied automatically via `/api`)
