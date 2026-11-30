# Safarly — Product Requirements Document (PRD)

> **Tagline:** *Discover more. Spend smarter. Travel better.*  
> **Document Status:** Finalized Planning Baseline (Awaiting Implementation Approval)  
> **Scope:** AI-first, budget-conscious domestic travel companion for India (English MVP)

---

## 1. Product Vision & Overview

Planning a trip in India can quickly become overwhelming. Travellers often juggle dozens of browser tabs—searching blogs for places to visit, guessing train/bus/hotel costs in Indian Rupees (`₹`), manually building day-by-day schedules, and losing track of what they actually spent once the trip begins.

**Safarly** solves this by bringing **destination discovery, AI-powered realistic itinerary generation, budget estimation, actual expense tracking, route mapping, and travel checklists** into a single calm, modern web application built specifically for domestic travel across India.

### Core Value Proposition
- **India-first & budget-aware:** Built around realistic domestic travel paces, Indian cities/regions, local transit realities, and INR (`₹`) budgeting.
- **Personalized from day one:** Tailored to the user's budget, trip duration, travel style, interests, and group size.
- **Living itineraries:** Not a static AI text dump—users can edit activities, reorder days, regenerate specific days, track real expenses against estimates, and check off packing tasks.

---

## 2. Target Users & Personas

| Persona | Profile | Primary Goals | Key Pain Points |
| :--- | :--- | :--- | :--- |
| **First-Time Traveller** | Young adult or newly independent earner planning their first solo or group trip | Clear, step-by-step guidance, safe & well-paced plans, checklists so nothing is forgotten | Overwhelmed by choices; unsure how much a 3–5 day trip actually costs |
| **Student / Backpacker** | College student travelling on a tight pocket-money budget | Maximize experiences per rupee; hostel/budget stay estimates; affordable local food & transit | Generic travel sites suggest luxury hotels and unrealistic cab-only schedules |
| **Solo Traveller** | Independent explorer seeking culture, nature, or slow travel | Walkable/transit-friendly routes, safety/practicality notes, easy itinerary tweaks | Hard to stitch together daily routes on a map without spending hours |
| **Family** | Parents travelling with kids or older relatives | Comfortable pacing (not 10 places a day), clear total trip cost, organized checklists | Need predictable budgets and balanced schedules with rest time |
| **Group of Friends** | 3–8 friends planning a weekend getaway or hill-station/beach trip | Shared clarity on itinerary and total/per-person budget, quick regeneration if plans change | Endless group-chat debates with no structured plan or expense tracking |
| **Experienced Traveller** | Frequent domestic traveller who knows what they like | Fast inspiration for offbeat destinations, quick baseline itinerary to customize manually | Doesn't want rigid templates; wants editable building blocks and clean maps |

---

## 3. Functional Requirements (12 Core Features)

### Feature 1: User Registration & Login
- **Goal:** Allow users to securely create accounts, sign in, and keep their trips private.
- **Requirements:**
  - Sign up and sign in using Email + Password.
  - One-click Sign in with Google (OAuth via Firebase Auth).
  - Password reset ("Forgot Password") flow via email.
  - Persistent login session across page refreshes and graceful sign-out.
  - **Public vs. Authenticated Access Boundary:**
    - Unauthenticated visitors can browse the **Landing Page**, **Destination Discovery & Search**, and **Destination Detail** pages freely.
    - Authentication is **required** before generating AI itineraries, saving trips, bookmarking favourite destinations, managing expenses or checklists, or accessing the Dashboard and Profile.
    - If a guest clicks *"Plan a Trip Here"* or *"Save Favourite"*, they are guided smoothly to Sign In / Register and returned to their intended action afterward.
- **Acceptance Criteria:**
  - Clear, friendly validation errors (e.g., invalid email, weak password, wrong credentials).
  - After registration, a user profile record is created automatically in Firestore.

### Feature 2: Personalized User Dashboard
- **Goal:** Serve as the user's home base after logging in.
- **Requirements:**
  - Warm personalized greeting (e.g., *"Welcome back, Aarav"*).
  - Quick-action button to **"Plan a New Trip"**.
  - Overview cards: Upcoming / Active Trips, Past Trips, Total Saved Destinations, and quick budget-vs-spent summary for active trips.
  - Personalized destination recommendations based on user preferences (interests, preferred budget tier) saved in their profile.
  - Empty-state guidance for brand-new users inviting them to explore destinations or create their first AI trip.

### Feature 3: Destination Discovery & Search
- **Goal:** Help users discover where to go in India before or during trip planning.
- **Requirements:**
  - Search bar supporting destination name, state, or region (e.g., *"Jaipur"*, *"Himachal"*, *"South India"*).
  - Filterable categories/tags: *Mountains, Beaches, Heritage, Spiritual, Wildlife, Backpacking, Weekend Getaways, Offbeat*.
  - Budget-tier indicator (e.g., *Budget Friendly*, *Moderate*, *Comfort*) with estimated daily cost range in INR (`₹`).
  - Best season / recommended months to visit and ideal duration (e.g., *"3–4 days"*).
  - Destination Detail view displaying curated highlights, photography, travel tips, and a **"Plan a Trip Here"** button that pre-fills the AI Trip Planner (prompting guests to sign in first if not logged in).
  - **Destination Photography (MVP Strategy):** Uses curated, high-quality destination image URLs with clean attribution/fallback handling, structured behind a modular media helper so a live photo API (e.g., Unsplash or Google Places Photos) can be integrated in the future without UI rewrites.

### Feature 4: AI-Powered Trip Planning
- **Goal:** Generate a realistic, structured, budget-conscious trip plan using the Gemini API.
- **Requirements:**
  - Guided Trip Planner form collecting:
    - Destination (chosen from discovery or typed custom Indian city/region)
    - Origin city (optional, to factor approximate travel context)
    - Start & end dates (or number of days, e.g., 1–14 days)
    - Total budget in INR (`₹`)
    - Number of travellers & traveller type (*Solo, Couple, Friends, Family*)
    - Travel pace (*Relaxed, Balanced, Packed*)
    - Interests (*Food, History, Nature, Adventure, Shopping, Photography, Spirituality*)
  - Loading state with clear, encouraging progress feedback while AI generates the plan.
  - Guardrails ensuring the AI outputs realistic India travel timings (avoiding impossible cross-city hops in a single afternoon) and respects the user's budget tier.
  - Output saved directly as a structured trip in Firestore (not lost on refresh).

### Feature 5: Day-Wise Travel Itineraries
- **Goal:** Present the generated trip in an easy-to-read, chronological daily format.
- **Requirements:**
  - Organized into Day 1, Day 2, …, Day N with day themes (e.g., *"Day 1: Arrival & Old City Heritage Walk"*).
  - Each activity card displays:
    - Time slot (Morning / Afternoon / Evening or approximate time)
    - Activity / Place title & short description
    - Category badge (*Sightseeing, Food, Transit, Stay, Leisure*)
    - Estimated cost in INR (`₹`) and approximate duration
    - Practical tip (e.g., *"Best visited before 9 AM to avoid crowds"* or *"Closed on Fridays"*)
  - Daily subtotal showing estimated cost for that day.

### Feature 6: Editable & Regenerable Itineraries
- **Goal:** Give users full control so the AI is an assistant, not a dictator.
- **Requirements:**
  - **Manual Editing:** Add a new custom activity, edit an existing activity's title/time/cost/notes, delete an activity, or reorder activities within a day.
  - **AI Day Regeneration:** Regenerate a *single day* (e.g., *"Make Day 2 more relaxed"* or *"Replace with budget food spots"*) without overwriting the rest of the trip.
  - **Full Trip Regeneration:** Regenerate the entire itinerary with adjusted inputs (e.g., lower budget or extra day).
  - Recalculate daily and total estimated trip costs automatically whenever activities change.

### Feature 7: Estimated Trip Budget
- **Goal:** Give users transparent visibility into expected trip costs before they travel.
- **Requirements:**
  - Breakdown by core travel categories:
    - Stay / Accommodation
    - Intercity & Local Transport
    - Food & Dining
    - Activities & Entry Tickets
    - Buffer / Miscellaneous
  - Show both **Total Estimated Budget** and **Per-Person Estimated Cost**.
  - Visual comparison bar showing `User's Target Budget` vs `AI Estimated Cost`, highlighting whether the plan is within budget or slightly over (with practical tips if over).

### Feature 8: Actual Expense Tracking
- **Goal:** Help users stay on budget while actually on the trip.
- **Requirements:**
  - Log actual expenses with: Amount (`₹`), Title/Description, Category (matching budget categories), Date / Trip Day, and optional notes.
  - Edit or delete logged expenses.
  - Real-time budget progress visualization:
    - Total Budget vs. Total Spent vs. Remaining Budget.
    - Category-wise comparison (Estimated vs. Actual spent).
    - Friendly warning indicator when spending approaches or exceeds 85% / 100% of the budget.

### Feature 9: Interactive Maps & Travel Routes
- **Goal:** Help users visualize where places are located and plan sensible daily movement.
- **Requirements:**
  - Embedded interactive Google Map inside the Trip Workspace.
  - Day filter: view all trip pins or isolate pins for a specific day (e.g., Day 2 only).
  - Numbered markers matching the order of activities in the itinerary.
  - Clicking a map pin highlights the corresponding activity card (and vice versa).
  - Visual route path / directions link between consecutive stops in a day, plus an option to open directions in Google Maps on mobile when travelling.

### Feature 10: Saved Trips & Favourites
- **Goal:** Let users build a personal collection of dream destinations and planned trips.
- **Requirements:**
  - Bookmark / favourite destinations from the Discovery page.
  - Save, duplicate, archive, or delete planned trips.
  - Filter saved trips by status (*Planning, Upcoming, Completed*).

### Feature 11: Travel Checklists
- **Goal:** Ensure first-time and seasoned travellers pack and prepare properly.
- **Requirements:**
  - Every trip includes a structured checklist grouped by categories (*Documents & IDs, Clothing, Toiletries, Electronics, Health & Safety, Bookings*).
  - Smart starter items pre-populated based on trip context (e.g., warm layers for mountain destinations, Aadhaar/ID & power bank for all domestic trips) — generated either via curated templates or AI.
  - Check/uncheck items with persistent completion progress bar (e.g., `12 / 18 ready`).
  - Add custom items, edit, or remove items.

### Feature 12: User Profile Management
- **Goal:** Let users manage their identity and default travel preferences.
- **Requirements:**
  - View and update Display Name, Home City (used as default origin), and Profile Avatar/Initials.
  - Set default travel preferences: Preferred Budget Tier, Default Travel Pace, and Top Interests.
  - Account actions: Change password (for email/password users) and Sign Out.

---

## 4. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Performance** | Initial page load under 2.5 seconds on standard 4G/broadband; destination search feels instant; AI trip generation completes within ~8–15 seconds with clear progress UI. |
| **Responsiveness** | Mobile-first, responsive layout supporting smartphones (`360px+`), tablets (`768px+`), and desktops (`1280px+`). Mobile trip view should make checking daily itineraries, maps, and expense logging effortless one-handed. |
| **Security & Privacy** | All API secrets (`GEMINI_API_KEY`, Firebase Admin credentials) stay strictly on the backend. Users can only read/modify their own trips, expenses, checklists, and profiles. |
| **Reliability & Error Handling** | Graceful handling if Gemini AI fails or returns unexpected output (automatic retry/validation + user-friendly retry message). Network failures never silently discard edits. |
| **Accessibility** | Semantic HTML, proper color contrast (especially forest green & muted gold on warm ivory), keyboard navigation support, and clear focus states. |
| **Localization (India Context)** | Currency formatted cleanly in INR using Indian numbering (`₹12,500`, `₹1,20,000`), realistic Indian transit/food context, and dates formatted clearly (`DD MMM YYYY`). |
| **Cost Control** | Rate limiting on AI generation and caching/throttling on Maps/Places calls so free/low-cost cloud tiers stay predictable during development and launch. |

---

## 5. Design & Brand Direction

- **Mood:** Calm, editorial, trustworthy, inspiring—like a modern boutique travel journal paired with a smart financial tool.
- **Color Palette:**
  - **Background:** Warm Ivory (`#FAF7F2` / `#F5F0E6` surface cards)
  - **Primary:** Forest Green (`#1B4332` / `#2D6A4F` interactive states)
  - **Accents:** Muted Gold (`#C6A15B` / `#D4AF37` soft highlights, badges, active indicators)
  - **Text:** Deep Charcoal (`#1F2933`) and Muted Slate (`#52606D`) for high legibility
  - **Semantic States:** Soft Sage (within budget), Amber (approaching limit), Terracotta Red (over budget / error)
- **Typography:** Clean pairing—e.g., an editorial serif or geometric display font for headings (such as *Playfair Display* or *Plus Jakarta Sans*) paired with a crisp sans-serif body font (*Inter* or *DM Sans*) with tabular numerals for prices (`₹`).
- **Visuals & Motion:** Curated destination photography with subtle rounded corners, soft shadows, skeleton loaders during AI/data fetching, and smooth micro-transitions.

---

## 6. Out of Scope for Initial Version (Future Roadmap Ideas)

To keep the project achievable and well-engineered, the following are **explicitly deferred** until after the core MVP is solid:
- Direct hotel, flight, train (IRCTC), or bus ticket booking/payments.
- Real-time multi-user collaborative editing & bill-splitting (like Splitwise) within a group.
- Offline native mobile apps (iOS/Android) — responsive web app comes first.
- Multi-currency international travel support.

---

## 7. Confirmed Product & Architecture Decisions

The following planning decisions are locked in for the initial MVP build:

1. **Destination Photography:** Start with curated, high-quality destination image URLs for the MVP, structured modularly so a live image API can be integrated cleanly in a future release.
2. **Public vs. Login-First Access:** Visitors can browse the Landing Page and Destination Discovery without logging in. Authentication is required before generating AI itineraries, saving trips, bookmarking favourites, managing expenses/checklists, or accessing personal dashboard/profile features.
3. **Deployment Model:** Deploy as a **Single Cloud Run container** serving both the React frontend and Node.js backend for the initial version, keeping frontend and backend codebases modular so hosting can be separated later if needed.
