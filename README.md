 <div align="center">

# 🧭 SAFARLY

### Discover more. Spend smarter. Travel better.

**Your AI-first travel companion for exploring India.**

Plan thoughtfully. Explore freely. Make every journey count.

<br/>

[![Live Website](https://img.shields.io/badge/🌐_LIVE_DEMO-Visit_Safarly-1B4332?style=for-the-badge)](https://safarly-zenz.vercel.app/)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github)](https://github.com/Ayusi04/Safarly)

<br/>

![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=flat-square&logo=firebase&logoColor=black)

</div>

---

## ✦ The Journey Starts Here

Travel should be about discovering places, experiencing cultures and making memories — not spending hours switching between apps, comparing information and struggling to organize a trip.

**Safarly** is an AI-first travel companion designed around budget-conscious domestic travel in India.

It brings destination discovery, intelligent trip planning, maps and travel organization into one experience.

Whether you're planning your first getaway or your next adventure, Safarly aims to make the journey simpler.

---

## 🌍 Explore What Safarly Offers

| Experience | What it brings |
|---|---|
| 🗺️ Destination Discovery | Explore destinations and discover places worth visiting |
| ✨ AI Trip Planning | Generate personalized, structured travel itineraries |
| 💰 Budget Awareness | Plan estimated expenses and keep track of actual spending |
| 📍 Interactive Maps | Visualize destinations, attractions and travel locations |
| 🧳 Travel Organization | Organize trip activities and packing checklists |
| ❤️ Saved Destinations | Keep track of places you want to explore |
| 👤 User Accounts | Personalized experiences with Firebase Authentication |

*Feature availability depends on the current deployment and configured integrations.*

---

## ✨ Why Safarly?

**01 — Travel with a plan**

Turn travel ideas into organized itineraries instead of starting from scratch.

**02 — Keep your budget in mind**

Make more informed travel decisions with budget-conscious planning.

**03 — Discover beyond the obvious**

Explore destinations, attractions and experiences across India.

**04 — Keep everything connected**

Bring your travel plans and important trip information into one place.

---

## 🖥️ Live Experience

<div align="center">

### Your next journey is waiting.

**[EXPLORE SAFARLY →](https://safarly-zenz.vercel.app/)**

[Visit the live application](https://safarly-zenz.vercel.app/)

</div>

---

## ⚙️ Technology Behind Safarly

Safarly uses a modern client-server architecture.

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| Validation | Zod |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| AI Integration | Google Gemini API |
| Maps | Google Maps Platform |
| Version Control | Git & GitHub |
| Deployment | Vercel |

---

## 🏗️ Project Architecture

```text
SAFARLY/
│
├── client/                  # Frontend application
│   ├── public/
│   ├── src/
│   │   ├── components/      # Reusable UI components
│   │   ├── features/        # Application features
│   │   ├── pages/           # Application pages
│   │   ├── hooks/           # Custom React hooks
│   │   ├── context/         # Application state
│   │   ├── lib/             # Firebase and API utilities
│   │   └── styles/          # Styling and themes
│   └── package.json
│
├── server/                  # Express backend
│   ├── src/
│   │   ├── config/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── middleware/
│   │   └── validators/
│   └── package.json
│
├── shared/                  # Shared TypeScript types
│
├── firebase/                # Firebase configuration
│
├── docs/                    # Project documentation
│
├── .env.example
├── package.json
├── vercel.json
└── README.md
```

---

## 🚀 Getting Started

Want to explore the code or run Safarly locally?

### Prerequisites

- Node.js (LTS recommended)
- npm
- Git
- Firebase project and required API credentials

### 1. Clone the repository

```bash
git clone https://github.com/Ayusi04/Safarly.git
```

### 2. Enter the project directory

```bash
cd Safarly
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Use `.env.example` as your reference.

Create the required environment files:

```text
client/.env
server/.env
```

Add the appropriate Firebase configuration, Gemini credentials, Maps configuration and other required variables.

**Important:** Never commit private API keys, Firebase Admin credentials or other secrets to GitHub.

### 5. Start the development environment

```bash
npm run dev
```

Default development addresses:

| Service | Address |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:5000 |

The frontend development server proxies API requests through `/api`.

---

## 📚 Project Documentation

Explore the technical documentation:

- [Product Requirements Document](docs/PROJECT_REQUIREMENTS.md)
- [Technical Architecture](docs/TECHNICAL_ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)

---

## 🔐 Security & Configuration

Safarly is designed with a separation between frontend and backend responsibilities.

- Keep sensitive API credentials on the server.
- Use Firebase Authentication for identity management.
- Validate incoming backend requests.
- Configure Firebase security rules.
- Restrict Google Maps API keys to their intended applications.
- Configure environment variables separately for development and production.

Never publish `.env` files or private service-account credentials.

---

## 🛣️ Project Vision

Safarly is being developed with a simple idea:

**Make travel planning feel less like work and more like the beginning of an adventure.**

The long-term vision is to create a smarter, more accessible travel companion that helps people discover destinations, make informed decisions and organize memorable journeys.

This project is actively evolving, and its features and architecture may change as development progresses.

---

## 🤝 Contributing

Ideas, feedback and suggestions are welcome.

If you'd like to contribute:

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Test your changes.
5. Submit a pull request.

```bash
git checkout -b feature/your-feature-name
```

---

## 💚 Built with Curiosity

Safarly is an independent project created through experimentation, learning and the belief that technology can make everyday experiences better.

<div align="center">

### Every journey deserves a better beginning.

**SAFARLY 🧭**

[Website](https://safarly-zenz.vercel.app/) · [GitHub Repository](https://github.com/Ayusi04/Safarly)

<sub>Discover more. Spend smarter. Travel better.</sub>

</div>
