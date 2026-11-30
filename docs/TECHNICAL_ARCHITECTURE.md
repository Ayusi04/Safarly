# Safarly — Technical Architecture & System Design

> **Purpose:** This document explains *how* Safarly is structured under the hood, why each technology is used, how data flows safely between components, and how we protect secrets and handle real-world edge cases—written in clear, beginner-friendly language.

---

## 1. High-Level System Architecture

Modern web applications split responsibilities into two main parts:
1. **The Frontend (Client):** Runs in the user's browser (React + TypeScript + Tailwind CSS). It draws the interface, handles clicks/forms, displays maps, and talks to Firebase Auth for login.
2. **The Backend (Server):** Runs securely on Google Cloud Run (Node.js + TypeScript). It holds secret API keys (like the Gemini API key), enforces business rules, validates data, talks to Firestore with admin privileges, and serves structured responses to the frontend.

```mermaid
flowchart LR
    User["User Browser (React + TypeScript + Tailwind)"]
    Auth["Firebase Authentication"]
    Maps["Google Maps Platform (Maps JS / Places)"]
    API["Node.js Backend API (Cloud Run)"]
    Gemini["Google Gemini API"]
    DB["Cloud Firestore Database"]

    User -- "1. Sign Up / Login (Gets ID Token)" --> Auth
    User -- "2. Interactive Map Display" --> Maps
    User -- "3. API Requests + Auth ID Token" --> API
    API -- "4. Verify ID Token" --> Auth
    API -- "5. Generate Structured Itinerary" --> Gemini
    API -- "6. Geocode / Place Lookup (Server-side)" --> Maps
    API -- "7. Read & Write Trips / Expenses / Profiles" --> DB
```

### Why Use a Backend Instead of Calling Gemini Directly from React?
If you put your `GEMINI_API_KEY` inside React code, **anyone** opening Browser DevTools can copy your key and run up your bill. Keeping AI calls and business logic on the Node.js backend guarantees:
- Your API keys stay hidden in server environment variables.
- You can enforce rate limits (e.g., max 10 AI trips per user per day).
- You can validate and clean the AI's response before saving it to the database.

---

## 2. Technology Stack & Beginner-Friendly Recommendations

Your proposed stack is already strong and modern. Below is each piece along with **specific tool recommendations** that make development smoother and cleaner for a beginner:

| Layer | Proposed Tech | Recommended Specifics | Why (Beginner-Friendly Explanation) |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React + TypeScript | **Vite + React + TypeScript + React Router** | *Create React App* is outdated and slow. **Vite** starts in under 1 second, has zero bloat, and pairs naturally with a separate Node.js backend. TypeScript catches typos and data bugs before the code even runs. |
| **Styling & Motion** | Tailwind CSS | **Tailwind CSS + Lucide Icons + Framer Motion (optional)** | Tailwind lets you define your exact Safarly palette (Warm Ivory, Forest Green, Muted Gold) in one config file. `lucide-react` gives clean travel icons (map pins, wallet, calendar). |
| **Backend Runtime** | Node.js | **Node.js (LTS v20/v22) + Express + TypeScript + Zod** | **Express** is the most widely documented Node.js web framework—ideal for learning REST APIs, routing, and middleware. **Zod** validates incoming JSON data cleanly so bad data never reaches your database. |
| **Authentication** | Firebase Auth | **Firebase Web SDK (Client) + Firebase Admin SDK (Server)** | Firebase handles password hashing, Google OAuth, and reset emails safely so you don't accidentally introduce login vulnerabilities. |
| **Database** | Cloud Firestore | **Cloud Firestore (via Backend + Security Rules)** | Document-based NoSQL database that scales effortlessly, has a generous free tier, and pairs seamlessly with Firebase Auth and Cloud Run. |
| **AI Engine** | Gemini API | **Official `@google/genai` SDK (`gemini-2.5-flash` default)** | Fast, affordable, and supports **Structured Outputs (JSON Schema)**—meaning Gemini replies in clean, predictable JSON that our UI can render directly into day cards instead of messy paragraphs. |
| **Maps** | Google Maps Platform | **Maps JavaScript API + Places API (New) / Routes** | Gives accurate Indian locations, pins, and travel routes. Using `@vis.gl/react-google-maps` (Google's official React wrapper) keeps map code clean and maintainable. |
| **Version Control** | GitHub | **Git + GitHub (Feature Branch Workflow)** | Tracks every change, lets you roll back mistakes, and enables automated builds later. |
| **Deployment** | Google Cloud Run | **Docker + Google Cloud Run** | Runs your app in a lightweight container and scales to zero when nobody is using it (keeping costs minimal). |

### Finalized Deployment Architecture: Single Cloud Run Container (Modular Design)
For the initial version, Safarly will use a **Single Cloud Run Container** serving both the frontend and backend:
- During production build, Vite compiles the React app into static files (`client/dist/`).
- The Node.js/Express server serves `/api/*` endpoints and falls back to serving `client/dist/index.html` for frontend routes.
- **Why this fits MVP best:** One URL, zero CORS complexity in production, simpler environment setup, and a single Cloud Run deployment pipeline.
- **How we keep it modular for future separation:**
  - `client/` and `server/` remain strictly decoupled projects with separate `package.json` and `tsconfig.json` files.
  - Frontend API requests use a configurable `VITE_API_BASE_URL` (defaulting to `""` for same-origin `/api/...` in the single container, or set to a separate backend URL later).
  - Express static-file serving and CORS middleware are controlled by environment flags (`SERVE_CLIENT=true`, `CORS_ORIGIN=...`), allowing us to split React onto Firebase Hosting/CDN and Express onto its own Cloud Run service later without rewriting application code.

### Destination Photography Strategy (Modular Media Layer)
- For the initial MVP, destination cards and detail pages use **curated, high-quality destination image URLs** stored in Firestore (`destinations` collection) with a clean fallback image if a URL fails to load.
- **How we keep it modular for future live API integration:**
  - All destination image resolution goes through a dedicated backend/frontend media abstraction (e.g., `media.service.ts` on the backend and a `<DestinationImage />` component on the frontend) that reads `imageUrl` and optional `imageSource`/`imageAttribution` metadata.
  - Later, integrating Unsplash API or Google Places Photos only requires swapping or extending `media.service.ts` without touching UI components or core trip logic.

---

## 3. Scalable Project Folder Structure

Keeping `client/` (frontend) and `server/` (backend) cleanly separated inside one GitHub repository (with a `shared/` folder for TypeScript types) makes the codebase easy to navigate and prevents frontend/backend code from getting tangled.

```text
Safarly/
├── docs/                           # Architecture, PRD, Schema & Roadmap documentation
├── client/                         # React + Vite + TypeScript frontend
│   ├── public/                     # Static assets (favicon, placeholder destination images)
│   ├── src/
│   │   ├── assets/                 # Logos, illustrations
│   │   ├── components/             # Reusable UI building blocks
│   │   │   ├── ui/                 # Buttons, Cards, Inputs, Badges, Modals, Skeletons
│   │   │   ├── layout/             # Navbar, Sidebar, Footer, ProtectedRoute
│   │   │   └── maps/               # Interactive Google Map & Pin components
│   │   ├── context/                # React Contexts (AuthContext, ToastContext)
│   │   ├── features/               # Feature-specific modules (keeps large apps tidy)
│   │   │   ├── auth/               # Login, Register, Forgot Password forms
│   │   │   ├── dashboard/          # Dashboard widgets & summaries
│   │   │   ├── discovery/          # Destination search, filters, destination cards
│   │   │   ├── planner/            # AI Trip Planner wizard/form
│   │   │   ├── itinerary/          # Day tabs, activity cards, edit/regenerate modals
│   │   │   ├── budget/             # Estimated budget & actual expense tracker
│   │   │   ├── checklist/          # Categorized travel checklist
│   │   │   └── profile/            # User profile & travel preferences
│   │   ├── hooks/                  # Custom React hooks (useAuth, useTrips, useDebounce)
│   │   ├── lib/                    # Firebase client init, Axios/Fetch API client
│   │   ├── pages/                  # Top-level route pages (HomePage, DashboardPage, etc.)
│   │   ├── styles/                 # Tailwind base styles & theme variables
│   │   ├── App.tsx                 # Route definitions
│   │   └── main.tsx                # Application entry point
│   ├── index.html
│   ├── package.json
│   └── tsconfig.json
│
├── server/                         # Node.js + Express + TypeScript backend
│   ├── src/
│   │   ├── config/                 # Env validation (Zod), Firebase Admin init, Gemini client
│   │   ├── middleware/             # authMiddleware, validateRequest, errorHandler, rateLimiter
│   │   ├── routes/                 # Express route definitions (/api/trips, /api/ai, etc.)
│   │   ├── controllers/            # Handle HTTP req/res and call services
│   │   ├── services/               # Core business logic
│   │   │   ├── aiPlanner.service.ts
│   │   │   ├── trip.service.ts
│   │   │   ├── expense.service.ts
│   │   │   ├── destination.service.ts
│   │   │   └── maps.service.ts
│   │   ├── validators/             # Zod schemas for request bodies & AI output validation
│   │   ├── utils/                  # Formatters, custom AppError class, logger
│   │   ├── app.ts                  # Express app configuration
│   │   └── server.ts               # Server startup script
│   ├── tests/                      # API & service unit/integration tests
│   ├── package.json
│   └── tsconfig.json
│
├── shared/                         # Shared TypeScript types/interfaces (Trip, Day, Expense)
│   └── types/
├── firebase/                       # firestore.rules & firestore.indexes.json
├── .env.example                    # Template showing required environment variables (NO secrets)
├── .gitignore                      # Ignores node_modules, .env, dist/, service-account keys
├── Dockerfile                      # Production container definition for Cloud Run
└── README.md                       # Setup & development instructions
```

---

## 4. Frontend & Backend Architecture Details

### Frontend Architecture
- **Routing (`React Router`) & Access Boundaries:**
  - **Public routes** (accessible without login): `/`, `/explore`, `/explore/:slug`, `/login`, `/register`
  - **Protected routes** (wrapped in `<ProtectedRoute>`, redirecting guests to `/login?redirect=<intendedPath>`): `/dashboard`, `/plan`, `/trips/:tripId`, `/saved`, `/profile`
  - Guests clicking protected actions on public pages (such as *"Plan a Trip Here"* or *"Save Favourite"*) are redirected to sign in and seamlessly returned to complete their action.
- **Authentication State (`AuthContext`):** Listens to Firebase's `onAuthStateChanged`. Whenever the user makes an API request to our Node.js backend, the API helper fetches a fresh Firebase ID token (`user.getIdToken()`) and attaches it as `Authorization: Bearer <token>`.
- **Data Fetching & State:** Use clean custom hooks or **TanStack Query (React Query)** (recommended) for caching trips, handling loading/error states, and automatically refreshing the UI when an expense or activity is updated.
- **Design System Layer:** Reusable `<Button>`, `<Card>`, `<Badge>`, and `<Modal>` components styled with Safarly's Warm Ivory (`#FAF7F2`), Forest Green (`#1B4332`), and Muted Gold (`#C6A15B`) tokens.

### Backend Architecture (Layered Pattern)
Every request follows a clean, predictable pipeline:
1. **Route (`routes/*.ts`):** Maps HTTP method + URL (e.g., `POST /api/trips/generate`) to middleware and controller.
2. **Middleware (`middleware/*.ts`):**
   - `authenticate`: Verifies the Firebase ID token and attaches `req.user.uid`.
   - `rateLimiter`: Prevents abuse on expensive endpoints (especially AI generation).
   - `validate(schema)`: Validates request JSON using Zod before any logic runs.
3. **Controller (`controllers/*.ts`):** Extracts validated input and `uid`, calls the Service, and returns standardized JSON (`{ success: true, data: ... }`).
4. **Service (`services/*.ts`):** Contains all real logic—prompting Gemini, parsing/validating the itinerary, writing to Firestore, and calculating budget summaries.
5. **Global Error Handler (`middleware/errorHandler.ts`):** Catches errors centrally so stack traces never leak to users in production.

---

## 5. Required APIs & Integrations

### Internal REST API Endpoints (Backend)

| Group | Method & Endpoint | Purpose | Auth Required |
| :--- | :--- | :--- | :---: |
| **Health** | `GET /api/health` | Check server readiness (for Cloud Run health checks) | No |
| **Profile** | `GET /api/users/me` | Fetch current user's profile & preferences | Yes |
| **Profile** | `PUT /api/users/me` | Update profile details & travel preferences | Yes |
| **Destinations** | `GET /api/destinations` | Search & filter Indian destinations | No |
| **Destinations** | `GET /api/destinations/:id` | Get full destination details | No |
| **Favourites** | `POST /api/users/me/favourites/:destId` | Toggle/save a favourite destination | Yes |
| **AI Planner** | `POST /api/trips/generate` | Generate a complete trip + days + budget + checklist via Gemini | Yes |
| **AI Regenerate** | `POST /api/trips/:tripId/days/:dayId/regenerate` | Regenerate a single day using Gemini with optional user prompt | Yes |
| **Trips** | `GET /api/trips` | List user's trips (filter by status/favourite) | Yes |
| **Trips** | `GET /api/trips/:tripId` | Get full trip details, days, expenses, and checklist | Yes |
| **Trips** | `PATCH /api/trips/:tripId` | Update trip title, dates, budget, or status | Yes |
| **Trips** | `DELETE /api/trips/:tripId` | Delete a trip and its subcollections | Yes |
| **Itinerary Days** | `PUT /api/trips/:tripId/days/:dayId` | Edit/reorder/add/delete activities on a day | Yes |
| **Expenses** | `POST /api/trips/:tripId/expenses` | Log a new actual expense | Yes |
| **Expenses** | `PATCH /api/trips/:tripId/expenses/:expenseId` | Edit an expense | Yes |
| **Expenses** | `DELETE /api/trips/:tripId/expenses/:expenseId` | Delete an expense | Yes |
| **Checklist** | `POST /api/trips/:tripId/checklist` | Add a custom checklist item | Yes |
| **Checklist** | `PATCH /api/trips/:tripId/checklist/:itemId` | Toggle completion or rename item | Yes |
| **Checklist** | `DELETE /api/trips/:tripId/checklist/:itemId` | Remove a checklist item | Yes |

### External APIs & Services
1. **Firebase Authentication:** Identity management (Email/Password + Google Sign-In) and JWT ID token verification.
2. **Cloud Firestore:** Primary NoSQL database.
3. **Google Gemini API (`@google/genai`):** Generates structured day-wise itineraries, budget breakdowns, and context-aware packing checklists.
4. **Google Maps Platform:**
   - **Maps JavaScript API** (Browser): Renders the interactive map and markers.
   - **Geocoding / Places API** (Server-side preferred for itinerary enrichment): Converts AI-suggested place names (e.g., *"Hawa Mahal, Jaipur"*) into exact verified latitude/longitude coordinates so map pins land accurately!
   - **Directions / Routes Links:** Draws daily paths or opens turn-by-turn navigation.

---

## 6. Authentication & Security Requirements

1. **Zero Secrets in Frontend:**
   - Firebase Web config (`apiKey`, `authDomain`, `projectId`) is safe to include in frontend code because it only identifies the Firebase project (access is governed by Firestore Security Rules and Auth).
   - **Never** place `GEMINI_API_KEY`, Firebase Admin Service Account JSON, or unrestricted Maps server keys in `client/`.
2. **Google Maps API Key Restriction:**
   - Create two separate Maps keys in Google Cloud Console:
     - **Browser Key:** Restricted by **HTTP Referrer** (only `localhost` during dev and your Cloud Run domain in production) + restricted only to *Maps JavaScript API*.
     - **Server Key:** Restricted by **API** (Geocoding/Places) and never exposed to the browser.
3. **Ownership Authorization on Every Route:**
   - Every `/api/trips/:tripId/...` endpoint must verify `trip.userId === req.user.uid` before returning or modifying data (prevents IDOR attacks where User A guesses User B's trip ID).
4. **Firestore Security Rules (Defense in Depth):**
   - Even though most writes go through our Node.js backend, Firestore rules will enforce that direct client access is strictly locked to the authenticated owner (`request.auth.uid == resource.data.userId`).
5. **Prompt Injection & Input Validation:**
   - All user inputs (custom destination text, regeneration instructions) are validated for length/type with Zod and placed cleanly inside structured prompt templates—never allowing users to override system instructions.
6. **Abuse & Billing Protection:**
   - Rate-limit AI endpoints (e.g., `express-rate-limit` per user UID / IP).
   - Configure **Google Cloud Budget Alerts** (e.g., alerts at 50%, 80%, 100% of a small monthly cap) before deploying.

---

## 7. Potential Technical Challenges & Solutions

| Challenge | Why It Happens | Proposed Solution |
| :--- | :--- | :--- |
| **AI returning broken JSON or inconsistent formats** | LLMs sometimes wrap JSON in markdown or omit fields | Use Gemini's **Structured Output (`responseSchema`)** + validate the parsed object with **Zod** on the backend before saving, with 1 automatic retry if validation fails. |
| **AI hallucinating closed places or wrong coordinates** | Language models shouldn't be trusted to guess exact lat/lng coordinates | Have Gemini output place names + city (e.g., `"Amber Fort, Jaipur"`), then resolve real `lat/lng` via **Google Geocoding/Places API** on the backend (and cache results to reduce API calls). |
| **Unrealistic India budget or pacing** | AI may suggest visiting 8 distant attractions in 1 day or quote Western prices | Craft strong India-specific system prompts with budget tiers (Backpacker/Budget/Moderate/Comfort), realistic transit buffers, and `INR` pricing guidelines. |
| **AI & Maps API cost spikes** | Accidental infinite loops in React `useEffect` or spam clicks on "Generate" | Debounce search inputs, disable buttons while loading, rate-limit `/api/trips/generate`, and use React Query caching so data isn't re-fetched needlessly. |
| **Slow AI response UX** | Generating a 7-day itinerary + geocoding takes several seconds | Show an engaging multi-step loading indicator (*"Finding best routes… Balancing your budget… Mapping stops…"*), and run geocoding calls in parallel (`Promise.allSettled`) with concurrency limits. |
| **Deleting a Trip leaves orphaned subcollections** | In Firestore, deleting a parent document does **not** automatically delete its subcollections (`days`, `expenses`, `checklistItems`) | Implement a dedicated backend delete helper using Firestore `recursiveDelete()` (available in Firebase Admin SDK) so deleted trips leave zero stray data. |

---

## 8. Testing Strategy (Beginner-Friendly & Practical)

We will adopt a practical testing pyramid so you learn real-world testing without getting bogged down:

1. **Static Checks (Continuous):**
   - `TypeScript` strict mode (`tsc --noEmit`) to catch type mismatches across frontend, backend, and shared types.
   - `ESLint` & `Prettier` for clean, consistent code formatting.
2. **Unit Tests (`Vitest`):**
   - Test pure helper functions: INR currency formatting, budget totals/remaining calculations, Zod schema validation, and AI response parsing.
3. **Backend API Integration Tests (`Vitest` + `Supertest` + Firebase Emulator):**
   - Test API endpoints locally against the **Firebase Local Emulator Suite** (free, offline, zero risk to real user data).
   - Verify security: ensure User B gets `403 Forbidden` when trying to read or delete User A's trip, and unauthenticated requests get `401 Unauthorized`.
   - Mock Gemini API responses in tests so running tests is instant and free.
4. **Frontend Component Tests (`React Testing Library`):**
   - Test critical interactive flows: Trip Planner form validation, Expense addition updating the remaining budget bar, and Checklist toggling.
5. **End-to-End Smoke Tests (`Playwright` - Milestone 7):**
   - Automated browser walk-through of the core journey: Login -> Discover Destination -> Create/View Trip -> Log Expense -> Verify UI renders cleanly on desktop & mobile viewports.
