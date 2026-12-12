# VitalSync

**VitalSync** is an emergency medical interoperability and patient-transfer coordination platform designed to reduce delays during the Golden Hour. It combines a Next.js web application for sending and receiving hospitals with an HL7 FHIR-aligned MongoDB data model and a FastAPI machine learning microservice.

---

## Key Features

- **Smart Hospital Discovery** (`src/lib/algorithms/findOptimalHospital.ts`): Multi-factor scoring using Haversine distance, specialization match, available ICU/general beds, trauma center capability, and historical success rate.
- **Hospital A — Sender Dashboard** (`/dashboard`): Select critical patients, inspect vitals (`VitalSigns`), rank optimal receiving hospitals (`HospitalCard`), initiate referral handshakes, and monitor ambulance transit (`AmbulanceTracker`).
- **Hospital B — Receiver Console** (`/receiver`): Receive incoming referral notifications (`useRealtime`), review pre-arrival patient packets, track ETA countdowns, and manage readiness checklists.
- **Role-Based Entry** (`/login`): Quick role switcher between **Hospital A (Sender)** and **Hospital B (Receiver)**.
- **HL7 FHIR-Aligned Persistence** (`src/models/PatientRecord.ts`, `src/app/api/sync/referrals/route.ts`): Mongoose schemas for `PatientRecord` (vitals, ICD-10 conditions, encrypted document references, ESI triage level) and `ReferralHandshake` (`pending`, `accepted`, `en-route`, `arrived`, `cancelled`).
- **Python ML Microservice** (`main.py`, `models/`): FastAPI service exposing endpoints for hospital recommendation (`/recommend`), patient priority classification (`/classify`), hospital load prediction (`/predict-load`), and emergency text urgency analysis (`/analyze-text`).

---

## Tech Stack

- **Frontend:** Next.js `14.2.35` (App Router), React 18, TypeScript, Tailwind CSS, Framer Motion, Lucide React, Mapbox GL JS
- **Backend & Realtime:** Next.js API Routes, Mongoose (MongoDB), Socket.io / `socket.io-client`
- **ML Microservice:** Python, FastAPI, Uvicorn, scikit-learn, NumPy, joblib, httpx

---

## Project Structure

```text
├── models/                       # Pre-trained scikit-learn models & scalers (.pkl)
├── src/
│   ├── app/
│   │   ├── api/sync/referrals/   # GET & POST referral handshake endpoints
│   │   ├── dashboard/            # Hospital A (Sender) dashboard
│   │   ├── login/                # Role selection page
│   │   ├── receiver/             # Hospital B (Receiver) console
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx              # Landing page
│   ├── components/               # AmbulanceTracker, EmergencySidebar, HospitalCard, VitalSigns
│   ├── data/mockData.ts          # Sample hospitals, patients, and referrals
│   ├── hooks/useSocket.ts        # Realtime referral notification hook
│   ├── lib/
│   │   ├── algorithms/findOptimalHospital.ts
│   │   └── db.ts                 # Cached MongoDB connection helper
│   └── models/PatientRecord.ts   # FHIR-aligned PatientRecord & ReferralHandshake schemas
├── main.py                       # FastAPI ML service entrypoint
├── recommend.py                  # Hospital recommendation router
├── classify.py                   # Patient priority classification router
├── predict_load.py               # Hospital load prediction router
├── analyze_text.py               # Emergency text analysis router
├── requirements.txt              # Python dependencies
├── package.json                  # Node.js dependencies & scripts
├── run_vitalsync.bat             # Windows helper to launch Next.js dev server
└── start_all.bat                 # Windows launcher script
```

---

## Getting Started

### 1. Next.js Web Application

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

#### Available Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Build the production bundle
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint

#### Environment Variables

Create a `.env.local` file (or configure in your deployment platform):

```env
MONGODB_URI=mongodb://localhost:27017/vitalsync
```

If `MONGODB_URI` is omitted, `src/lib/db.ts` defaults to `mongodb://localhost:27017/vitalsync`.

### 2. Python ML Microservice (Optional)

```bash
python -m venv venv
# Windows: venv\Scripts\activate
# macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive API docs are available at `http://localhost:8000/docs` (health check at `/health`). If using `/analyze-text` with Hugging Face, configure `HUGGINGFACE_API_KEY` in `.env`.

---

## Deployment

- **Frontend / API:** Deployable directly on [Vercel](https://vercel.com) as a Next.js project (`next build`). Set `MONGODB_URI` in the Vercel project's environment variables for database persistence.
