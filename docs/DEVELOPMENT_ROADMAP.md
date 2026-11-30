# Safarly — Milestone-Based Development Roadmap

> **Approach:** We will build Safarly step by step in **8 focused milestones**. Each milestone produces a working, testable slice of the application—so you learn how every layer fits together without getting overwhelmed.

---

## Milestone Overview

```mermaid
flowchart LR
    M0["M0: Scaffolding & Git"] --> M1["M1: Design System & Auth"]
    M1 --> M2["M2: Discovery & Favourites"]
    M2 --> M3["M3: Backend & AI Planner"]
    M3 --> M4["M4: Editable Itineraries"]
    M4 --> M5["M5: Maps & Expense Tracker"]
    M5 --> M6["M6: Checklists & Dashboard"]
    M6 --> M7["M7: Testing & Cloud Run"]
```

---

## Milestone 0: Workspace Setup, GitHub & Project Scaffolding
**Goal:** Establish a clean, professional repository structure and development workflow before writing features.

- **Tasks:**
  1. Initialize Git repository and connect to GitHub (`main` + feature branches).
  2. Set up root `.gitignore`, `.env.example`, and `shared/types/` folder.
  3. Scaffold `client/` using Vite + React + TypeScript + Tailwind CSS.
  4. Scaffold `server/` using Node.js + Express + TypeScript + `tsx` (for dev hot reload) + Zod.
  5. Configure ESLint + Prettier and verify `GET /api/health` works locally via Vite proxy.
- **What You Will Learn:** How full-stack TypeScript projects are organized, how environment variables work, and how Vite proxies API requests during local development.
- **Definition of Done:** Running dev servers starts both frontend (`localhost:5173`) and backend (`localhost:5000`), and the frontend successfully fetches `/api/health`.

---

## Milestone 1: Design System, Layout Shell & Authentication
**Goal:** Bring Safarly's visual identity to life and implement secure user registration, login, and profile management.

- **Tasks:**
  1. Configure Safarly's Tailwind theme: Warm Ivory (`#FAF7F2`), Forest Green (`#1B4332`), Muted Gold (`#C6A15B`), typography, and base UI components (`Button`, `Card`, `Input`, `Badge`, `Toast`).
  2. Build responsive Navigation Bar, Footer, and public Landing Page.
  3. Connect Firebase Authentication (Email/Password, Google Sign-In, Password Reset).
  4. Implement `AuthContext` and `<ProtectedRoute>` (with post-login redirect back to intended pages like `/plan`) on frontend + Firebase ID Token verification middleware (`authenticate`) on backend.
  5. Implement `GET /api/users/me` and `PUT /api/users/me` plus the **User Profile & Preferences** page.
- **What You Will Learn:** How JWT/Firebase ID tokens work between browser and backend, and how protected routes keep private pages secure.
- **Definition of Done:** A user can register, log in with Google or Email, refresh the page without losing session, edit their home city/travel preferences, and log out.

---

## Milestone 2: Destination Discovery, Search & Favourites
**Goal:** Let users explore Indian travel destinations, filter by budget/interests, and bookmark favourites.

- **Tasks:**
  1. Design and seed a curated dataset of 20–30 diverse Indian destinations in `destinations` (spanning North, South, East, West, Northeast; covering beaches, mountains, heritage, spiritual, offbeat) with curated, high-quality image URLs.
  2. Build `GET /api/destinations` and `GET /api/destinations/:id` endpoints (publicly readable without login) alongside a modular media/image helper (`<DestinationImage />` + `media.service.ts`) so a live photo API can be swapped in later.
  3. Build the public **Explore Destinations** page with search bar, category chips, budget-tier filter, and responsive destination cards.
  4. Build the public **Destination Detail** view with highlights, best months, daily budget range, and *"Plan a Trip Here"* CTA (redirecting unauthenticated guests through login before opening the planner).
  5. Implement Save / Favourite destination toggle (`users/{uid}/favourites`, requiring login) and Saved Destinations tab.
- **What You Will Learn:** Designing search & filter UIs, debouncing user input, and reading/writing Firestore subcollections.
- **Definition of Done:** Users can search *"Jaipur"* or filter *"Mountains + Budget"*, open a destination detail page, and bookmark/unbookmark destinations persistently.

---

## Milestone 3: AI-Powered Trip Planning Engine (Gemini API)
**Goal:** Build the core AI magic—turning user inputs into a realistic, budget-aware Indian itinerary saved in Firestore.

- **Tasks:**
  1. Set up the `@google/genai` client securely on the backend.
  2. Engineer Safarly's **India Travel System Prompt** + JSON Schema (`responseSchema`) for structured output (Trip summary + Budget breakdown + Day-wise activities + Starter Checklist).
  3. Validate AI output with **Zod** and add graceful retry/error handling.
  4. Geocode generated place names on the backend so activities include real `lat/lng` coordinates.
  5. Build the multi-step **AI Trip Planner Form** (`/plan`), pre-fillable from a Destination page, with an engaging generation loading experience.
  6. Save generated trip + `days` + `checklistItems` atomically to Firestore and redirect to the Trip Workspace.
- **What You Will Learn:** Prompt engineering for structured JSON, schema validation with Zod, rate limiting, and why AI calls must live on the backend.
- **Definition of Done:** Submitting the planner form creates a realistic 3–5 day trip in INR (`₹`) within ~15 seconds and saves it to Firestore.

---

## Milestone 4: Day-Wise Itinerary Viewer, Editor & AI Regeneration
**Goal:** Make itineraries interactive so users can customize every detail or ask AI to rethink a specific day.

- **Tasks:**
  1. Build the **Trip Workspace** layout with Day selector tabs (`Day 1`, `Day 2`, …).
  2. Render rich Activity Cards (time slot, category badge, description, duration, cost in `₹`, tips).
  3. Implement **Manual Editing**: Add activity modal, inline/modal edit activity, delete activity, and reorder activities within a day (`PUT /api/trips/:tripId/days/:dayId`).
  4. Implement **AI Single-Day Regeneration** (`POST /api/trips/:tripId/days/:dayId/regenerate`) with optional custom instruction (e.g., *"More street food, less walking"*).
  5. Auto-recalculate `estimatedDayCostINR` and `estimatedTotalINR` whenever activities are modified.
- **What You Will Learn:** Managing nested React state cleanly, optimistic UI updates vs server confirmation, and partial AI regeneration.
- **Definition of Done:** Users can add/edit/reorder/delete activities and regenerate any single day without losing their other days.

---

## Milestone 5: Interactive Maps, Routes & Budget/Expense Tracking
**Goal:** Combine spatial awareness (Google Maps) with financial control (Estimated vs. Actual Expenses).

- **Tasks:**
  1. Integrate `@vis.gl/react-google-maps` in the Trip Workspace with numbered markers per activity and a Day filter toggle.
  2. Sync selection: clicking an activity highlights its map pin (and vice versa), plus *"Open in Google Maps"* directions links.
  3. Build the **Estimated Budget Breakdown** view (Total, Per-Person, and Category chart/bars vs. User Target Budget).
  4. Build **Actual Expense Tracking** (`POST/PATCH/DELETE /api/trips/:tripId/expenses`) using Firestore Transactions to keep `actualSpentINR` accurate.
  5. Add clear budget progress indicators (Remaining budget, % used, over-budget alerts).
- **What You Will Learn:** Working with third-party map libraries in React, Firestore Transactions for data consistency, and building clean data visualizations.
- **Definition of Done:** Users see all daily stops plotted accurately on the map and can log expenses that immediately update their remaining trip budget.

---

## Milestone 6: Travel Checklists, Personalized Dashboard & UI Polish
**Goal:** Complete the user journey with smart checklists, a rich personal dashboard, and smooth, responsive polish.

- **Tasks:**
  1. Build the **Travel Checklist** tab inside each trip: category grouping, progress bar, check/uncheck persistence, add/delete custom items.
  2. Build the **Personalized Dashboard** (`/dashboard`): greeting, upcoming/planning/completed trip cards, active budget snapshots, saved destinations shortcut, and recommended destinations based on profile interests.
  3. Add trip status management (`Planning` -> `Upcoming` -> `Completed` -> `Archived`) and Trip deletion (using `recursiveDelete` on backend).
  4. Polish mobile responsiveness across all views, add smooth transitions, skeleton loaders, empty states, and accessibility checks.
- **What You Will Learn:** Responsive UI refinement, accessible state transitions, and building cohesive dashboards from aggregated data.
- **Definition of Done:** Every one of the 12 core features works smoothly on both desktop and mobile viewports.

---

## Milestone 7: Testing, Security Hardening & Google Cloud Run Deployment
**Goal:** Verify reliability, lock down security, and deploy Safarly live to the internet.

- **Tasks:**
  1. Write unit tests (`Vitest`) for budget calculations, INR formatters, and Zod validators.
  2. Write backend integration tests (`Supertest` + Firebase Local Emulator) covering auth and ownership checks (`401` / `403` / `200`).
  3. Write Playwright E2E smoke tests for the primary user journey.
  4. Audit security: verify `firestore.rules`, Maps API HTTP referrer restrictions, configurable CORS/static-serving flags, Helmet headers, rate limits, and GCP billing alerts.
  5. Write a production multi-stage `Dockerfile` that builds `client/` and `server/` into a **Single Cloud Run container** (serving both React static files and `/api/*` endpoints, while keeping `VITE_API_BASE_URL` modular for future split hosting), configure Cloud Run environment variables/secrets, and deploy to **Google Cloud Run**.
- **What You Will Learn:** Automated testing, Firebase Emulators, Docker containerization, and cloud deployment on Google Cloud Run.
- **Definition of Done:** All tests pass, security checklist is verified, and Safarly is live and accessible on a public Cloud Run HTTPS URL.

---

## Recommended Workflow Habits Throughout All Milestones

1. **One Feature Branch Per Milestone/Feature:** e.g., `feat/m1-auth`, `feat/m3-ai-planner`.
2. **Never Commit Secrets:** Always keep `.env` and Firebase service account JSON files listed in `.gitignore`.
3. **Verify Before Moving On:** Every milestone ends with a manual + automated check before starting the next milestone.
