# SKINSIGHT

**AI-Assisted Skin Health Preparation Tool** (Academic Project)

[![Live Demo](https://img.shields.io/badge/Demo-Live_Website-0077B6?style=for-the-badge&logo=googlechrome&logoColor=white)](https://aencruz.github.io/SkinSight/)
[![Tests Passing](https://img.shields.io/badge/Tests-52_Passing-3FCF8E?style=for-the-badge&logo=node.js&logoColor=white)](#tests)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_Postgres-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Google Gemini](https://img.shields.io/badge/AI-Google_Gemini-8E75C2?style=for-the-badge&logo=googlegemini&logoColor=white)](https://aistudio.google.com/)

[Overview](#overview) • [Key Features](#features-and-current-status) • [Architecture](#system-architecture) • [Tech Stack](#tech-stack) • [Project Structure](#project-structure) • [Getting Started](#getting-started-local) • [Configuration](#configuration) • [API Reference](#api-reference) • [Privacy & Safety](#privacy-and-safety-architecture)

---

> [!IMPORTANT]
> **Academic & Medical Disclaimer:** SKINSIGHT is an educational preparation tool built as a Web Systems final project. It is **not** a diagnostic tool: it does not diagnose skin diseases, prescribe medications, or replace professional dermatological care. In an emergency or severe reaction, immediately contact local emergency medical services.

---

## Overview

SKINSIGHT bridges the communication gap between individuals experiencing skin concerns and healthcare providers. It helps users:
1. **Document symptoms systematically** through an AI-assisted intake conversation.
2. **Generate a standardized consultation summary** (exportable as TXT or PDF) ready to present to a dermatologist.
3. **Locate nearby clinics** with regional dermatologist directory coverage (Batangas Province, Philippines).
4. **Track daily skincare medications & routines** with offline-first storage and cross-device cloud sync.
5. **Receive timely dose reminders** using browser Web Push notifications.

---

## Features and Current Status

| Feature | Status | Description |
|---|---|---|
| **AI Skin Assistant** | `Working` | Multi-turn conversational intake powered by Gemini. Captures symptoms, duration, triggers, and past treatments. Includes optional photo attachment (JPEG/PNG/WebP ≤ 5 MB). Dual-layer guardrails prevent diagnostic speculation or medication advice. |
| **Hybrid RAG Knowledge Base** | `Working` | Domain-grounded retrieval combining Gemini embeddings (`gemini-embedding-001`) and keyword scoring over `backend/src/data/knowledgeBase.json`. Gracefully falls back to keyword-only search if embedding calls fail. |
| **Structured Consultation Summary** | `Working` | Generates a clean, validated symptom report strictly from user statements (empty fields marked "Not reported"). Exportable to TXT, formatted PDF (via jsPDF), or copied to clipboard. |
| **Consultation History** | `Working` | Saves past consultations to the user's Supabase account with Row-Level Security (RLS). Text-only retention; photos are never stored. |
| **Authentication & Access Gates** | `Working` | Email/password, Google OAuth, and self-service password reset powered by Supabase Auth. Browser login gates protect clinical pages; server middleware enforces strict auth when `REQUIRE_AUTH=true`. |
| **Find a Dermatologist** | `Working` *(Batangas)* | Search places or use GPS coordinates. Directory of 27 clinics in Batangas Province, Philippines with calculated open/closed status, distance filtering, and map previews. See `docs/clinic-data-review.md`. |
| **Clinic Inquiry Draft** | `Working` | One-click button generating a pre-filled Gmail draft directly in the user's personal email client. SKINSIGHT servers never send emails on the user's behalf. |
| **Medication Tracker & Logs** | `Working` *(Hybrid)* | Local-first medication tracking with instant offline responsiveness. Seamlessly synchronizes with Supabase PostgreSQL (`medications` and `medication_logs` tables) when authenticated, including automatic guest-to-account data migration. |
| **Web Push Reminders** | `Working` | Real-time medication dose notifications via Service Worker and Web Push protocol (VAPID). Scheduled via `node-cron` or triggered externally via secure cron endpoint (`/api/notifications/run-due`). |
| **Terms & Privacy Documentation** | `Draft` | Comprehensive, transparent disclosures at `frontend/terms.html` and `frontend/privacy.html` reflecting real system behavior and data flows. |

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client ["Frontend (GitHub Pages)"]
        UI["Vanilla JS UI + CSS Tokens"]
        SW["Service Worker (sw.js)"]
        LocalStore["Local Storage (Guest / Offline Cache)"]
    end

    subgraph Backend ["Backend API (Node.js / Express on Render)"]
        API["Express App (Rate-Limited, CORS)"]
        AuthMid["Auth Middleware (Supabase JWT Verification)"]
        Safety["Dual-Layer Safety Filter & Validator"]
        RAG["Hybrid RAG Service (Gemini + Keyword)"]
        PushEngine["Web Push Service (VAPID + node-cron)"]
    end

    subgraph External ["External & Cloud Services"]
        Gemini["Google Gemini (Chat & Embeddings)"]
        Supabase["Supabase (Auth + PostgreSQL RLS)"]
        OSM["OpenStreetMap Nominatim (Geocoding)"]
    end

    UI <--> |REST API / Multipart| API
    UI <--> |Auth & Cloud Sync| Supabase
    UI --> |Address Search| OSM
    API --> AuthMid --> Supabase
    API --> Safety --> Gemini
    API --> RAG --> Gemini
    PushEngine --> |Push Notifications| SW
```

---

## Tech Stack

| Layer | Technologies & Libraries |
|---|---|
| **Frontend** | Semantic HTML5, modern CSS3 (custom property design tokens, dark navy palette), Vanilla ES6+ JavaScript. `jsPDF` for client-side PDF generation. Service Worker API for Web Push notifications. Hosted on **GitHub Pages**. |
| **Backend** | **Node.js 18+** / **Express 4**: `cors`, `express-rate-limit`, `multer` (in-memory image buffer), `dotenv`, `node-cron`, `web-push`. Hosted on **Render**. |
| **AI & Retrieval** | **Google Gemini SDK** (`@google/generative-ai`): `gemini-3.1-flash-lite` for conversational intake and structured summaries, `gemini-embedding-001` for semantic knowledge retrieval. |
| **Authentication** | **Supabase Auth**: Email/password authentication, Google OAuth provider, secure password recovery flows. |
| **Database** | **Supabase PostgreSQL** with Row-Level Security (RLS):<br>• `public.consultations`: Stores saved clinical intake records.<br>• `public.medications`: Tracks active medication schedules and dosages.<br>• `public.medication_logs`: Records dose completions and adherence logs.<br>• `public.push_subscriptions`: Stores VAPID push endpoints securely. |
| **Mapping & Location** | OpenStreetMap Nominatim for geocoding; static/embedded Google Maps for clinic directions. Zero API key overhead. |

---

## Project Structure

```text
SkinSight/
├── frontend/                          # Static client deployed to GitHub Pages
│   ├── css/
│   │   ├── tokens.css                 # Design tokens: palette, typography, shadows, radii
│   │   ├── style.css                  # Core layout, buttons, forms, components
│   │   ├── auth.css, auth-pages.css   # Auth dropdown menu, login/signup forms
│   │   ├── chat.css                   # Conversation view, message bubbles, history drawer
│   │   ├── medication-tracker.css     # Medication list, log calendar, dosage badges
│   │   └── home.css, features.css, legal.css
│   ├── js/
│   │   ├── ui.js                      # Custom elements: <site-header>, <site-footer>
│   │   ├── supabase-config.js         # Client-side Supabase initialization
│   │   ├── auth.js, auth-ui.js        # Auth session lifecycle & UI binders
│   │   ├── login-gate.js              # Route protection for consultation & clinic features
│   │   ├── api.js                     # Unified backend client (timeouts, retry logic)
│   │   ├── chat.js, chat-ui.js        # Chat controller, photo uploads, message rendering
│   │   ├── history-store.js           # Supabase consultation persistence layer
│   │   ├── summary.js                 # Structured report renderer, TXT/PDF exporters
│   │   ├── clinic-finder.js           # Search, location distance sorting, filters
│   │   ├── clinics-data.js            # 27 Batangas clinic records & operating hours
│   │   ├── medication-store.js        # Hybrid local-first + Supabase synchronized store
│   │   ├── meds-ui.js                 # Medication list, add modal, checkoff UI
│   │   └── push-reminders.js          # Web Push subscription registration & toggles
│   ├── sw.js                          # Service Worker: push event handler & notification click
│   ├── *.html                         # Semantic view pages (index, ai-chat, clinic-finder, etc.)
│   └── img/                           # SVG icons, logo marks, illustrations
│
├── backend/                           # Node.js + Express API deployed to Render
│   ├── server.js                      # API entry point & background cron initialization
│   ├── src/
│   │   ├── app.js                     # Middleware pipeline (CORS, rate limiting, error handler)
│   │   ├── config/aiConfig.js         # Gemini client and model configurations
│   │   ├── routes/
│   │   │   ├── chatRoutes.js          # /api/chat/* endpoints
│   │   │   └── notificationRoutes.js  # /api/notifications/* push endpoints
│   │   ├── controllers/
│   │   │   └── chatController.js      # Message intake & summary orchestration
│   │   ├── middleware/
│   │   │   ├── auth.js                # Supabase JWT token verification
│   │   │   ├── upload.js              # In-memory multer upload with magic-byte validation
│   │   │   └── validateChat.js        # Input size & shape sanitization
│   │   ├── services/
│   │   │   ├── aiService.js           # Gemini API chat and summary generation
│   │   │   ├── ragService.js          # Hybrid semantic + keyword intake retrieval
│   │   │   ├── safetyFilter.js        # Output regex/AST diagnostic & medication filter
│   │   │   ├── summaryValidator.js    # Strict JSON field validator
│   │   │   ├── reportService.js       # Plain-text clinical download builder
│   │   │   ├── pushService.js         # Web Push delivery & VAPID dispatcher
│   │   │   ├── pushStore.js           # Subscription storage (Supabase or local JSON)
│   │   │   └── reminderSchedule.js    # Timezone-aware due-dose calculator
│   │   ├── prompts/systemPrompt.js    # Gemini clinical intake system prompt
│   │   └── data/knowledgeBase.json    # Curated intake knowledge chunks
│   ├── sql/
│   │   └── push_subscriptions.sql     # Web Push subscription table definition
│   ├── test/                          # Automated test suite (52 tests, zero network needed)
│   └── test-rag.js                    # Live RAG diagnostic check script
│
├── supabase/migrations/
│   ├── 001_consultations.sql          # Consultations table & user RLS policies
│   └── 002_medications.sql            # Medications & medication logs tables with RLS
├── docs/                              # Clinic directory review & expansion notes
└── .github/workflows/deploy-pages.yml # GitHub Actions workflow to publish frontend/
```

---

## Getting Started (Local)

### Prerequisites
- [Node.js 18+](https://nodejs.org/) (Node 22+ recommended)
- A modern web browser with Service Worker and Web Push support (Chrome, Firefox, Edge, Safari 16+)
- A [Google Gemini API Key](https://aistudio.google.com/app/apikey)
- A free [Supabase](https://supabase.com/) project (URL and public anon key)

---

### Step 1: Set Up Backend

```bash
cd backend
npm install

# Copy environment template
cp .env.example .env
```

Edit `backend/.env` with your credentials:
```ini
PORT=5000
NODE_ENV=development
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.1-flash-lite
GEMINI_EMBEDDING_MODEL=gemini-embedding-001

# Allow local frontend
CLIENT_ORIGIN=http://localhost:8000,http://127.0.0.1:8000

# Supabase Auth verification
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key

# Leave false for local dev (allows guest usage without logging in)
REQUIRE_AUTH=false
```

Start the backend development server:
```bash
npm run dev
# Server running at http://localhost:5000
```

---

### Step 2: Set Up Database (Supabase)

In your Supabase project dashboard, navigate to the **SQL Editor** and run the following migration scripts in order:

1. `supabase/migrations/001_consultations.sql`: Creates `public.consultations` with Row-Level Security.
2. `supabase/migrations/002_medications.sql`: Creates `public.medications` and `public.medication_logs` with cascading deletes and RLS.
3. *(Optional for push reminders)* `backend/sql/push_subscriptions.sql`: Creates `public.push_subscriptions`.

Under **Authentication → URL Configuration**, add `http://localhost:8000/**` and your deployed domain to the **Redirect URLs**.

---

### Step 3: Serve Frontend

Serve the `frontend/` directory using any local web server:

```bash
# Using Python
python -m http.server 8000 --directory frontend

# OR using Node npx serve
npx serve frontend -p 8000
```

Navigate to [http://localhost:8000](http://localhost:8000) in your browser.

> [!NOTE]
> Authentication (Google OAuth and session storage) requires `http://localhost` or `https://`. Do not open the files using the `file:///` protocol.

---

### Tests

The backend includes a comprehensive, standalone test suite requiring **zero external network calls or API keys**:

```bash
cd backend
npm test
```

```text
✔ auth middleware (strict mode, guest bypass, fail-closed)
✔ safety filters (blocks condition diagnosis, medication prescription)
✔ summary validator (enforces required fields, strips hallucinations)
✔ chat payload sanitization & upload magic-byte verification
✔ push reminder schedule calculation (timezone offsets, dose intervals)
ℹ tests 52 | pass 52 | fail 0
```

To run a live test of Gemini embedding retrieval (requires valid `GEMINI_API_KEY`):
```bash
npm run test:rag
```

---

## Configuration

### Environment Variables (`backend/.env` / Render Settings)

| Variable | Required in Prod | Default | Purpose |
|---|---|---|---|
| `GEMINI_API_KEY` | **Yes** | — | Google Gemini API key (secret). |
| `GEMINI_MODEL` | No | `gemini-3.1-flash-lite` | Chat intake and summary generation model. |
| `GEMINI_EMBEDDING_MODEL` | No | `gemini-embedding-001` | Knowledge base vector embedding model. |
| `CLIENT_ORIGIN` | **Yes** | — | Comma-separated CORS allowed origins (e.g. `https://aencruz.github.io`). |
| `SUPABASE_URL` | **Yes** | — | Supabase project API URL. |
| `SUPABASE_ANON_KEY` | **Yes** | — | Public anon key used to verify user JWTs. |
| `SUPABASE_SERVICE_ROLE_KEY` | For Push DB | — | Optional secret key for database push subscription persistence. |
| `REQUIRE_AUTH` | **Yes (`true`)** | `false` | When `true`, rejects unauthenticated AI requests with 401. |
| `NODE_ENV` | **Yes (`production`)**| `development` | Disables automatic CORS trust for localhost origins. |
| `PORT` | No | `5000` | Port for the Express server. |
| `VAPID_PUBLIC_KEY` | For Push | — | Web Push application public key. |
| `VAPID_PRIVATE_KEY` | For Push | — | Web Push application private key (secret). |
| `VAPID_SUBJECT` | For Push | — | Mailto URI identifier for VAPID (e.g. `mailto:admin@skinsight.app`). |
| `CRON_SECRET` | For External Cron | — | Secret token for triggering `/api/notifications/run-due`. |
| `PUSH_INTERNAL_CRON` | No | `true` | Enables or disables backend `node-cron` internal ticker. |

---

## API Reference

All requests and responses use JSON (except `/api/chat/message` which accepts `multipart/form-data`). Chat routes are rate-limited to 20 req/min per IP.

### Consultation & Intake (`/api/chat/*`)

| Method & Endpoint | Payload / Params | Description |
|---|---|---|
| `GET /api/health` | None | Public health check returning server status. |
| `POST /api/chat/message` | Multipart: `message` (≤ 2k chars), `history` (JSON), `image` (≤ 5MB) | Submits a chat turn. Returns model reply and updated history. |
| `POST /api/chat/summary` | JSON: `{ "history": [...] }` | Generates a structured JSON symptom report from consultation turns. |
| `POST /api/chat/download` | JSON: `{ "summary": { ... } }` | Builds formatted plain-text consultation document for download. |
| `GET /api/chat/knowledge/search` | Query: `?q=<term>` | Searches intake knowledge base chunks (diagnostic endpoint). |
| `GET /api/chat/knowledge/stats` | None | Reports RAG indexing status and active retrieval mode. |

### Push Reminders (`/api/notifications/*`)

| Method & Endpoint | Payload / Headers | Description |
|---|---|---|
| `GET /api/notifications/vapid-public-key` | None | Retrieves the public VAPID key needed by the browser to subscribe. |
| `POST /api/notifications/subscribe` | JSON: `{ subscription, medications, completed, timezone }` | Registers or updates a browser's Web Push subscription and schedule. |
| `POST /api/notifications/unsubscribe` | JSON: `{ "endpoint": "..." }` | Removes a browser subscription from the database. |
| `POST /api/notifications/test` | JSON: `{ "endpoint": "...", "delaySeconds": 0 }` | Triggers an immediate or delayed test push notification. |
| `ALL /api/notifications/run-due` | Header: `x-cron-secret: <CRON_SECRET>` | Webhook called by external schedulers (e.g., cron-job.org) to deliver due reminders. |

---

## Privacy and Safety Architecture

- **No Medical Diagnosis or Prescription:** The system prompt explicitly instructs Gemini to act as a structured symptom recorder, not a diagnostic engine. Responses are passed through `safetyFilter.js` to catch diagnostic phrases or drug prescriptions.
- **Zero-Retention Image Handling:** Uploaded photos are stored strictly in memory (`multer.memoryStorage()`) during the API call to Gemini. Images are never written to disk, logged, or saved to any database.
- **Row-Level Security (RLS):** All consultations, medications, and logs stored in Supabase PostgreSQL use PostgreSQL Row-Level Security (`auth.uid() = user_id`). Users cannot read, write, or delete another user's health records.
- **Local-First Fallback:** Guests can manage medications entirely within browser `localStorage`. No health data leaves the device until the user explicitly signs in.
- **Client-Side Email Generation:** The clinic inquiry button opens the user's native email client with pre-filled fields; SKINSIGHT servers never transmit or store user emails.
- **Full Policies:** Accessible at [`frontend/privacy.html`](frontend/privacy.html) and [`frontend/terms.html`](frontend/terms.html).

---

## Frontend Implementation Notes

- **Universal Shell:** Navigation headers and footers are encapsulated in `<site-header>` and `<site-footer>` custom elements defined in `frontend/js/ui.js`.
- **Design Tokens:** Defined in `frontend/css/tokens.css` featuring deep blues (`#03045E`, `#0077B6`, `#00B4D8`) with typography set in **Montserrat** (headings) and **Open Sans** (body text).
- **Accessibility:** Tested with `axe-core` across desktop, tablet, and mobile breakpoints (375px, 768px, 1280px) to meet WCAG 2.1 AA standards with full keyboard navigability and high contrast compliance.
- **Subresource Integrity (SRI):** External libraries (`@supabase/supabase-js`, `jsPDF`) are loaded via CDN with pinned versions and cryptographic integrity hashes.

---

## Known Limitations

- **Directory Scope:** Clinic directory covers **Batangas Province, Philippines** only (27 listings). Clinic operating hours and contact numbers are compiled from public records and are not independently verified.
- **Account Deletion:** Self-service account deletion is currently manual upon request.
- **Geocoding Traffic:** Search utilizes OpenStreetMap's public Nominatim instance, which is subject to rate limiting under heavy load.

---

## Contributors

Built by the **SKINSIGHT Team** for the Web Systems Final Project:
- **AENCRUZ**
- **Lemuel** (Backend, AI/RAG services, clinic directory, push notification engine)
- **jimuelperez** (Medication tracking UI, authentication gates)

---

## License

This project is developed for educational and academic purposes.
