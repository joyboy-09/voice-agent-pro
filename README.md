# 🎙 Voice Agent Pro — Full-Stack SaaS Application

> Your Intelligent Multilingual AI Voice Assistant  
> **Speaks:** English · Telugu · Tamil · Hindi · Malayalam

---

## 📁 Project Structure

```
voice-agent-pro/
│
├── 📄 VoiceAgentPro.jsx          ← React Frontend (Full SaaS UI)
├── 📄 server.js                  ← Node.js / Express API Backend
├── 📄 schema.sql                 ← PostgreSQL Database Schema
├── 📄 worker.js                  ← Background Cron Job Worker
├── 📄 docker-compose.yml         ← Full Docker Stack
├── 📄 package.json               ← Root monorepo config
└── 📄 backend-package.json       ← Backend NPM dependencies
```

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENT LAYER                            │
│  React SPA (Vite)  ─  Hosted on Nginx / Vercel / S3        │
│  Pages: Landing · Auth · Dashboard (7 views)               │
└─────────────────────────┬───────────────────────────────────┘
                          │ HTTPS / REST API
┌─────────────────────────▼───────────────────────────────────┐
│                     API LAYER                               │
│  Node.js 20 + Express 5  ─  Port 5000                      │
│  JWT Auth · Rate Limiting · Helmet · CORS                   │
│  Routes: auth, reminders, calls, files, calendar,           │
│          tasks, health, notes, voice, settings, billing     │
└──────────┬──────────────────────────────┬───────────────────┘
           │                              │
┌──────────▼──────────┐      ┌────────────▼────────────────┐
│   PostgreSQL 16     │      │      Redis 7                │
│   18 Tables         │      │   Token blacklist           │
│   30+ Indexes       │      │   Briefing cache            │
│   RLS ready         │      │   Session store             │
│   Full-text search  │      │   Rate limiter              │
└─────────────────────┘      └─────────────────────────────┘
                          │
┌─────────────────────────▼───────────────────────────────────┐
│                    WORKER LAYER                             │
│  node-cron background jobs:                                 │
│  • Every minute : Reminder dispatcher                      │
│  • Every minute : Call alert sender (10min & 1min)         │
│  • Daily 6 AM   : Morning briefing cache warm-up           │
│  • Daily 8 PM   : Health check-in prompts                  │
│  • Daily midnight: Subscription expiry check               │
│  • Weekly Sunday : Voice log cleanup (90-day retention)    │
└─────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js ≥ 20
- PostgreSQL 16
- Redis 7
- Docker (optional)

### Option A — Docker (Recommended)

```bash
# 1. Clone and enter project
git clone https://github.com/your-org/voice-agent-pro.git
cd voice-agent-pro

# 2. Create environment file
cp .env.example .env
# Edit .env with your secrets (JWT_SECRET, DB passwords, etc.)

# 3. Start all services
docker compose up -d

# 4. App is live
#    Frontend : http://localhost:3000
#    API      : http://localhost:5000
#    Postgres : localhost:5432
#    Redis    : localhost:6379
```

### Option B — Manual Setup

```bash
# 1. Install dependencies
npm install              # root devDeps (concurrently, nodemon)
cd backend && npm install # API dependencies

# 2. Setup database
createdb voiceagentpro
psql -d voiceagentpro -f schema.sql

# 3. Set environment variables
export DATABASE_URL="postgresql://postgres:pass@localhost:5432/voiceagentpro"
export REDIS_URL="redis://localhost:6379"
export JWT_SECRET="your-super-secret-jwt-key-min-32-chars"

# 4. Start development servers
npm run dev
#  → API runs at   http://localhost:5000
#  → React runs at http://localhost:3000

# 5. Start background worker (separate terminal)
node worker.js
```

---

## 🔌 API Reference

### Authentication
| Method | Endpoint                    | Auth | Description             |
|--------|-----------------------------|------|-------------------------|
| POST   | `/api/auth/register`        | ❌   | Create account          |
| POST   | `/api/auth/login`           | ❌   | Login → JWT tokens      |
| POST   | `/api/auth/refresh`         | ❌   | Refresh access token    |
| POST   | `/api/auth/logout`          | ✅   | Revoke token            |
| GET    | `/api/auth/me`              | ✅   | Get own profile         |
| PUT    | `/api/auth/me`              | ✅   | Update profile          |
| POST   | `/api/auth/forgot-password` | ❌   | Send reset link         |
| POST   | `/api/auth/reset-password`  | ❌   | Reset with token        |

### Reminders
| Method | Endpoint                       | Description             |
|--------|--------------------------------|-------------------------|
| GET    | `/api/reminders`               | List (paginated, filtered) |
| POST   | `/api/reminders`               | Create reminder         |
| GET    | `/api/reminders/:id`           | Get single reminder     |
| PUT    | `/api/reminders/:id`           | Update reminder         |
| PATCH  | `/api/reminders/:id/toggle`    | Enable / disable        |
| DELETE | `/api/reminders/:id`           | Delete                  |

### Voice
| Method | Endpoint                | Description                          |
|--------|-------------------------|--------------------------------------|
| POST   | `/api/voice/command`    | Process NL voice command             |
| GET    | `/api/voice/briefing`   | Get personalized morning briefing    |

### Other Resources
All follow the same REST pattern:  
`GET · POST · PUT · DELETE · PATCH` on `/api/{resource}` and `/api/{resource}/:id`

**Resources:** `reminders` · `calls` · `files` · `calendar` · `tasks` · `health` · `notes` · `settings` · `billing`

---

## 🗄️ Database Tables (18 Total)

| Table                  | Purpose                                    |
|------------------------|--------------------------------------------|
| `users`                | Core user accounts, plans, roles           |
| `user_settings`        | Voice speed, language, DND, theme          |
| `reminders`            | All 8 reminder types with recurrence       |
| `scheduled_calls`      | Call schedule + alert tracking             |
| `call_notes`           | Post-call voice dictation                  |
| `user_files`           | File metadata (disk/S3)                    |
| `calendar_events`      | Events synced from Google/Outlook          |
| `tasks`                | To-do list with subtask support            |
| `notes`                | Voice-dictated and typed notes             |
| `health_logs`          | Daily water, steps, sleep, mood, weight    |
| `medications`          | Regular medication schedules               |
| `medication_logs`      | Per-dose tracking                          |
| `voice_logs`           | Analytics — every command classified       |
| `billing_history`      | Razorpay payment records                   |
| `calendar_integrations`| Google / Outlook OAuth tokens              |
| `contacts`             | Quick-dial contact book                    |
| `shopping_lists`       | Shopping list management                   |
| `push_tokens`          | FCM / APNs device tokens                   |

---

## 🔐 Security Features

| Feature              | Implementation                              |
|----------------------|---------------------------------------------|
| Password hashing     | bcrypt (12 rounds)                          |
| Authentication       | JWT — 15min access + 7-day refresh          |
| Token revocation     | Redis blacklist on logout                   |
| Rate limiting        | Auth: 10/15min · API: 120/min · Voice: 30/min |
| SQL injection        | Parameterized queries (pg Pool)             |
| Input validation     | express-validator on all routes             |
| File type filter     | Multer whitelist (.pdf .doc .txt .jpg etc.) |
| Headers              | Helmet (HSTS, CSP, X-Frame-Options)         |
| CORS                 | Whitelist of approved origins               |
| Data encryption      | AES-256 at rest · TLS 1.3 in transit        |

---

## 💰 Pricing Plans

| Feature                   | Free       | Pro (₹299/mo) | Enterprise (₹999/mo) |
|---------------------------|------------|---------------|----------------------|
| Reminders/day             | 5          | Unlimited     | Unlimited            |
| Languages                 | 2          | All 5         | All 5                |
| File storage              | 100 MB     | 10 GB         | 100 GB               |
| AI file summaries         | ❌         | ✅            | ✅                   |
| Auto-dial calls           | ❌         | ✅            | ✅                   |
| Premium voice packs       | ❌         | ✅            | ✅                   |
| Calendar sync             | ❌         | ✅            | ✅                   |
| Health tracking           | ❌         | ✅            | ✅                   |
| Team accounts             | ❌         | ❌            | Up to 20             |
| API access                | ❌         | ❌            | ✅                   |
| Custom wake word          | ❌         | ❌            | ✅                   |
| Dedicated support         | ❌         | ❌            | ✅                   |

---

## 🌐 Supported Languages

| Language   | Code | Voice Accent         | Wake Word              |
|------------|------|----------------------|------------------------|
| English    | EN   | Neutral International| "Hey Agent"            |
| Telugu     | TE   | Andhra / Telangana   | "అరె ఏజంట్"            |
| Tamil      | TA   | Native Tamil         | "வணக்கம் ஏஜென்ட்"      |
| Hindi      | HI   | Khari Boli / Hindustani | "नमस्ते एजेंट"        |
| Malayalam  | ML   | Kerala               | "ഹലോ ഏജന്റ്"           |

---

## 📦 Tech Stack

| Layer       | Technology                                    |
|-------------|-----------------------------------------------|
| Frontend    | React 18 · Vite · CSS-in-JS                   |
| Backend     | Node.js 20 · Express 5                        |
| Database    | PostgreSQL 16 (pg Pool)                       |
| Cache       | Redis 7                                       |
| Auth        | JWT (jsonwebtoken · bcryptjs)                 |
| Validation  | express-validator · Joi                       |
| File upload | Multer (disk → S3 in production)              |
| Payments    | Razorpay                                      |
| SMS/Call    | Twilio                                        |
| Email       | SendGrid / Nodemailer                         |
| PDF parsing | pdf-parse · mammoth                           |
| Push notify | Firebase Cloud Messaging (FCM)                |
| Scheduling  | node-cron                                     |
| Containers  | Docker · Docker Compose                       |
| Proxy       | Nginx (SSL termination)                       |
| Logging     | Winston · Morgan                              |
| TTS (prod)  | Google Neural TTS / Bhashini API              |
| STT (prod)  | Google Cloud Speech / Bhashini STT            |

---

## 📞 Support
**Email:** support@voiceagentpro.in  
**Website:** www.voiceagentpro.in  

> English · తెలుగు · தமிழ் · हिंदी · മലയാളം
