# Safarly — Database Schema & Data Model (Cloud Firestore)

> **Beginner Note:** Cloud Firestore is a **NoSQL document database**, which works differently from SQL tables (like MySQL/PostgreSQL). Instead of tables and rows, Firestore organizes data into **Collections** (like folders) containing **Documents** (JSON-like objects), and documents can contain **Subcollections** (nested folders).

---

## 1. Design Philosophy: Why This Structure?

Firestore charges per document read/write and limits a single document to **1 MB**. Storing an entire 10-day itinerary, 50 expenses, and 40 checklist items inside one giant trip document would make updates clunky and harder to scale.

Instead, Safarly uses a **Parent Document + Subcollections** pattern:
- **Root Collections** (`users`, `destinations`, `trips`): Easy to query across the app.
- **Subcollections under `trips/{tripId}`** (`days`, `expenses`, `checklistItems`): Keeps the main `trip` summary lightweight (fast Dashboard loading!), while allowing clean, independent updates to a single day, expense, or checklist item.
- **Denormalized Summary Fields:** Key totals (like `estimatedTotalINR` and `actualSpentINR`) are stored right on the `trips/{tripId}` document and updated whenever expenses/days change, so the Dashboard can display budget progress in **1 read** instead of reading 50 expense documents!

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ TRIPS : "owns (userId)"
    USERS ||--o{ USER_FAVOURITES : "bookmarks"
    DESTINATIONS ||--o{ USER_FAVOURITES : "referenced by"
    DESTINATIONS ||--o{ TRIPS : "optionally inspires (destinationId)"
    TRIPS ||--|{ TRIP_DAYS : "contains subcollection"
    TRIPS ||--o{ EXPENSES : "contains subcollection"
    TRIPS ||--o{ CHECKLIST_ITEMS : "contains subcollection"

    USERS {
        string uid PK
        string email
        string displayName
        string homeCity
        string photoURL
        object preferences
        timestamp createdAt
        timestamp updatedAt
    }

    DESTINATIONS {
        string id PK
        string slug
        string name
        string state
        string region
        array tags
        string budgetTier
        number avgDailyBudgetMinINR
        number avgDailyBudgetMaxINR
        object coordinates
        string imageUrl
    }

    TRIPS {
        string id PK
        string userId FK
        string destinationId FK
        string title
        string destinationName
        string originCity
        string startDate
        string endDate
        number durationDays
        number travellersCount
        string travellerType
        number targetBudgetINR
        number estimatedTotalINR
        number actualSpentINR
        object estimatedBreakdown
        string status
        boolean isFavourite
    }

    TRIP_DAYS {
        string id PK
        number dayNumber
        string date
        string theme
        number estimatedDayCostINR
        array activities
    }

    EXPENSES {
        string id PK
        string title
        string category
        number amountINR
        number dayNumber
        string spentAt
        string notes
        timestamp createdAt
    }

    CHECKLIST_ITEMS {
        string id PK
        string label
        string category
        boolean isCompleted
        boolean isCustom
        timestamp createdAt
    }
```

---

## 3. Detailed Collection Schemas

### 3.1 `users/{uid}` (Root Collection)
Stores user profile details and travel preferences. The document ID `{uid}` **matches the Firebase Auth UID** directly for instant lookup.

| Field | Type | Required | Description / Example |
| :--- | :--- | :---: | :--- |
| `uid` | `string` | Yes | Firebase Auth User ID |
| `email` | `string` | Yes | User email address |
| `displayName` | `string` | Yes | e.g., `"Aarav Sharma"` |
| `photoURL` | `string \| null` | No | Profile avatar URL |
| `homeCity` | `string` | No | Default origin city, e.g., `"Pune"` |
| `preferences` | `map` | Yes | Nested object (see below) |
| `preferences.budgetTier` | `string` | Yes | `"budget"` \| `"moderate"` \| `"comfort"` |
| `preferences.travelPace` | `string` | Yes | `"relaxed"` \| `"balanced"` \| `"packed"` |
| `preferences.interests` | `string[]` | Yes | e.g., `["heritage", "food", "nature"]` |
| `createdAt` | `timestamp` | Yes | Server timestamp |
| `updatedAt` | `timestamp` | Yes | Server timestamp |

---

### 3.2 `users/{uid}/favourites/{destinationId}` (Subcollection)
Stores destinations a user has bookmarked. Using a subcollection (instead of an array on `users`) makes toggling, sorting by `savedAt`, and storing destination snapshot info (name, image, state) super clean and avoids hitting array limits.

| Field | Type | Required | Description / Example |
| :--- | :--- | :---: | :--- |
| `destinationId` | `string` | Yes | Matches `destinations/{id}` |
| `name` | `string` | Yes | Snapshot: `"Hampi"` |
| `state` | `string` | Yes | Snapshot: `"Karnataka"` |
| `imageUrl` | `string` | Yes | Snapshot thumbnail URL |
| `budgetTier` | `string` | Yes | `"budget"` \| `"moderate"` \| `"comfort"` |
| `savedAt` | `timestamp` | Yes | Server timestamp |

---

### 3.3 `destinations/{destinationId}` (Root Collection — Curated Catalog)
Stores curated domestic Indian destinations for Discovery & Search. Readable by all users; writable only by admin/seed scripts.

| Field | Type | Required | Description / Example |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Unique ID / slug (e.g., `"jaipur-rajasthan"`) |
| `name` | `string` | Yes | `"Jaipur"` |
| `state` | `string` | Yes | `"Rajasthan"` |
| `region` | `string` | Yes | `"North"` \| `"South"` \| `"East"` \| `"West"` \| `"Northeast"` \| `"Central"` |
| `tagline` | `string` | Yes | Short hook, e.g., *"Pink sandstone palaces, bazaars & royal street food"* |
| `description` | `string` | Yes | 2–3 sentence editorial overview |
| `tags` | `string[]` | Yes | e.g., `["heritage", "food", "weekend", "solo-friendly"]` |
| `searchKeywords` | `string[]` | Yes | Lowercase tokens for search matching (`["jaipur", "pink city", "rajasthan"]`) |
| `budgetTier` | `string` | Yes | `"budget"` \| `"moderate"` \| `"comfort"` |
| `avgDailyBudgetMinINR` | `number` | Yes | e.g., `1800` |
| `avgDailyBudgetMaxINR` | `number` | Yes | e.g., `4500` |
| `idealDurationDays` | `map` | Yes | `{ min: 2, max: 4 }` |
| `bestMonths` | `string[]` | Yes | e.g., `["Oct", "Nov", "Dec", "Jan", "Feb", "Mar"]` |
| `highlights` | `string[]` | Yes | Top 4–5 must-do experiences |
| `coordinates` | `map` | Yes | `{ lat: 26.9124, lng: 75.7873 }` |
| `imageUrl` | `string` | Yes | Curated high-res destination photo URL (MVP) |
| `imageAttribution` | `map \| null` | No | Optional `{ source, authorName, authorUrl }` for future live photo API support |
| `popularityScore` | `number` | Yes | Used for default sorting on Discovery page |

---

### 3.4 `trips/{tripId}` (Root Collection)
Stores the master record for each user-created trip. Kept in a root collection (rather than nested under `users`) so queries are straightforward and trip IDs are clean in URLs (`/trips/abc123`).

| Field | Type | Required | Description / Example |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Auto-generated Firestore document ID |
| `userId` | `string` | Yes | Owner's Firebase Auth `uid` |
| `destinationId` | `string \| null` | No | Link to `destinations/{id}` if picked from Discovery |
| `title` | `string` | Yes | e.g., `"Jaipur Heritage Weekend"` |
| `destinationName` | `string` | Yes | e.g., `"Jaipur, Rajasthan"` |
| `originCity` | `string` | No | e.g., `"Delhi"` |
| `startDate` | `string` | Yes | ISO date string `"2026-12-10"` |
| `endDate` | `string` | Yes | ISO date string `"2026-12-13"` |
| `durationDays` | `number` | Yes | e.g., `4` |
| `travellersCount` | `number` | Yes | e.g., `2` |
| `travellerType` | `string` | Yes | `"solo"` \| `"couple"` \| `"friends"` \| `"family"` |
| `travelPace` | `string` | Yes | `"relaxed"` \| `"balanced"` \| `"packed"` |
| `interests` | `string[]` | Yes | e.g., `["heritage", "food"]` |
| `targetBudgetINR` | `number` | Yes | User's total budget cap, e.g., `18000` |
| `estimatedTotalINR` | `number` | Yes | Sum of AI/edited estimates, e.g., `16400` |
| `actualSpentINR` | `number` | Yes | Cached sum of `expenses` subcollection, e.g., `4250` |
| `estimatedBreakdown` | `map` | Yes | `{ stayINR, transportINR, foodINR, activitiesINR, miscINR }` |
| `centerCoordinates` | `map` | Yes | `{ lat, lng }` for initial map centering |
| `coverImageUrl` | `string` | No | Destination image or fallback cover |
| `status` | `string` | Yes | `"planning"` \| `"upcoming"` \| `"completed"` \| `"archived"` |
| `isFavourite` | `boolean` | Yes | Quick star/pin on dashboard |
| `createdAt` | `timestamp` | Yes | Server timestamp |
| `updatedAt` | `timestamp` | Yes | Server timestamp |

---

### 3.5 `trips/{tripId}/days/{dayId}` (Subcollection)
Each document represents one day of the trip (`day-1`, `day-2`, etc.).

| Field | Type | Required | Description / Example |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | e.g., `"day-1"` |
| `dayNumber` | `number` | Yes | `1`, `2`, `3`… |
| `date` | `string` | Yes | `"2026-12-10"` |
| `theme` | `string` | Yes | `"Arrival & Pink City Heritage Walk"` |
| `summary` | `string` | No | Short 1-line overview of the day |
| `estimatedDayCostINR` | `number` | Yes | Sum of activity costs for this day |
| `activities` | `array<map>` | Yes | Ordered list of activity objects (see below) |
| `updatedAt` | `timestamp` | Yes | Server timestamp |

**Structure of each item in `activities`:**
```json
{
  "id": "act_01",
  "order": 1,
  "timeSlot": "09:00 AM",
  "title": "Hawa Mahal Exterior & Morning Chai",
  "placeName": "Hawa Mahal, Badi Choupad, Jaipur",
  "category": "sightseeing",
  "description": "Arrive early for soft morning light and fewer crowds; grab chai across the street.",
  "durationMinutes": 90,
  "estimatedCostINR": 200,
  "coordinates": { "lat": 26.9239, "lng": 75.8267 },
  "tips": "Wind View Cafe opposite the facade offers a great view."
}
```
*Category enum:* `"sightseeing"` | `"food"` | `"transit"` | `"stay"` | `"leisure"` | `"shopping"`

---

### 3.6 `trips/{tripId}/expenses/{expenseId}` (Subcollection)
Tracks every real-world purchase made before or during the trip.

| Field | Type | Required | Description / Example |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Auto-generated document ID |
| `title` | `string` | Yes | `"Shatabdi Train Tickets"` or `"Lunch at Laxmi Misthan Bhandar"` |
| `category` | `string` | Yes | `"stay"` \| `"transport"` \| `"food"` \| `"activities"` \| `"misc"` |
| `amountINR` | `number` | Yes | `1450` (must be `> 0`) |
| `dayNumber` | `number \| null` | No | `1` (or `null` for pre-trip bookings) |
| `spentAt` | `string` | Yes | ISO date `"2026-12-10"` |
| `notes` | `string` | No | Optional short note |
| `createdAt` | `timestamp` | Yes | Server timestamp |

> **Sync Rule:** Whenever an expense is added, edited, or deleted via the backend API, a Firestore **Transaction** updates `trips/{tripId}.actualSpentINR` atomically so the total is never out of sync.

---

### 3.7 `trips/{tripId}/checklistItems/{itemId}` (Subcollection)
Tracks packing and pre-trip preparation items.

| Field | Type | Required | Description / Example |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Yes | Auto-generated document ID |
| `label` | `string` | Yes | `"Carry Aadhaar / Govt Photo ID"` |
| `category` | `string` | Yes | `"documents"` \| `"clothing"` \| `"toiletries"` \| `"electronics"` \| `"health"` \| `"bookings"` |
| `isCompleted` | `boolean` | Yes | `false` |
| `isCustom` | `boolean` | Yes | `false` for AI/template generated, `true` for user-added |
| `createdAt` | `timestamp` | Yes | Server timestamp |

---

## 4. Key Queries & Required Firestore Indexes

Firestore requires **Composite Indexes** whenever a query filters on one field and sorts by another. We will define these in `firebase/firestore.indexes.json`:

1. **Dashboard — User's Trips sorted by recent:**
   - Collection: `trips`
   - Query: `where('userId', '==', uid).orderBy('updatedAt', 'desc')`
2. **Dashboard — User's Trips filtered by status:**
   - Collection: `trips`
   - Query: `where('userId', '==', uid).where('status', '==', 'upcoming').orderBy('startDate', 'asc')`
3. **Discovery — Destinations filtered by tag and sorted by popularity:**
   - Collection: `destinations`
   - Query: `where('tags', 'array-contains', tag).orderBy('popularityScore', 'desc')`
4. **Itinerary — Days in order:**
   - Subcollection: `trips/{tripId}/days`
   - Query: `orderBy('dayNumber', 'asc')` (Single-field index, automatic in Firestore!)

---

## 5. Firestore Security Rules Blueprint

Even though our Node.js backend uses the Firebase Admin SDK (which bypasses client rules after verifying tokens), having strict `firestore.rules` protects your database from any direct client access:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Helper: check user is signed in
    function isSignedIn() {
      return request.auth != null;
    }

    // Users can only read/write their own profile & favourites
    match /users/{uid} {
      allow read, write: if isSignedIn() && request.auth.uid == uid;

      match /favourites/{favId} {
        allow read, write: if isSignedIn() && request.auth.uid == uid;
      }
    }

    // Destinations catalog is public read-only; only backend admin writes it
    match /destinations/{destId} {
      allow read: if true;
      allow write: if false;
    }

    // Trips & their subcollections belong strictly to the trip owner
    match /trips/{tripId} {
      allow read: if isSignedIn() && resource.data.userId == request.auth.uid;
      allow create: if isSignedIn() && request.resource.data.userId == request.auth.uid;
      allow update, delete: if isSignedIn() && resource.data.userId == request.auth.uid;

      match /{subcollection}/{docId} {
        allow read, write: if isSignedIn()
          && get(/databases/$(database)/documents/trips/$(tripId)).data.userId == request.auth.uid;
      }
    }
  }
}
```
