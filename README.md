# VitalSync (v0.2)

**VitalSync** is an emergency medical interoperability and inter-facility transfer coordination prototype designed to reduce Golden Hour delays. It pairs a Next.js facility portal (Sender & Receiver workflows) with HL7 FHIR R4 Bundle validation, hospital-scoped RBAC, AES-256-GCM payload encryption, a DICOM Part-10 binary header inspector, and an experimental FastAPI ML microservice.

> **Clinical Scope Notice:** VitalSync is assistive **Clinical Decision Support (CDS)** and coordination software, not an autonomous medical device. Demo seed fixtures are visibly separated from live persistent referrals, and all synthetic-data ML endpoints are labeled `experimental: true`. See [docs/CLINICAL_GOVERNANCE.md](docs/CLINICAL_GOVERNANCE.md).

---

## Architecture

```mermaid
flowchart LR
    Login["/login (Facility Auth)"] -->|HMAC Cookie| Sender["/dashboard (Hospital A Sender)"]
    Login -->|HMAC Cookie| Receiver["/receiver (Hospital B Receiver)"]

    Sender -->|Stage 1 + Stage 2| Engine["evaluateHospitals()\nEligibility Gate + Ranking"]
    Sender -->|3s Polling + BroadcastChannel| SyncAPI["/api/sync/referrals\n& /api/sync/referrals/[id]"]
    Receiver -->|3s Polling + Accept/Reject| SyncAPI

    SyncAPI -->|Validate| FHIR["HL7 FHIR R4 Validator"]
    SyncAPI -->|Encrypt| Crypto["AES-256-GCM + SHA-256"]
    SyncAPI -->|Enforce| RBAC["Hospital-Scoped RBAC"]
    SyncAPI -->|Record| Audit["/api/audit"]

    SyncAPI -->|If MONGODB_URI reachable| Mongo["MongoDB (Mongoose)"]
    SyncAPI -->|Fallback| LocalStore[".vitalsync-data/referrals.json"]

    Sender -.->|Experimental| ML["FastAPI ML Service (routers/)"]
```

Further details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

---

## Key Improvements Implemented

### Phase 1 — Credibility & Working Functionality
- **Fixed Python Package & CORS:** Moved ML routers into the `routers/` package so `uvicorn main:app` imports cleanly; replaced hardcoded CORS with environment-driven `ALLOWED_ORIGINS` / `VERCEL_URL` allowlists.
- **Honest Realtime Sync & Offline Outbox:** Replaced misleading Socket.io claims with transparent **REST HTTP polling (3s online / 10s offline backoff) + `BroadcastChannel` cross-tab sync**, real `CONNECTED` / `DEGRADED` / `OFFLINE` indicators, and a `localStorage` offline outbox.
- **Persistent Exchange & Demo Separation:** `/api/sync/referrals` and `/api/sync/referrals/[id]` persist referrals across MongoDB or automatic local JSON/memory fallback (`storageMode`), and visibly label `DEMO` seed fixtures vs `LIVE` referrals.

### Phase 2 — Core Intelligence & Governance
- **Two-Stage Hospital Matching (`src/lib/algorithms/findOptimalHospital.ts`):**
  - *Stage 1 (Eligibility Gate):* Excludes facilities with `0` beds, `0` ICU beds when required, missing on-duty specialists, transfer diversion, or stale (`>120m`) capacity telemetry.
  - *Stage 2 (Golden-Hour Ranking):* Scores eligible hospitals across specialty fit, Haversine distance, bed/ICU headroom, trauma center status, and freshness/verification.
- **Hospital Acceptance / Rejection:** Hospital B (`/receiver`) can explicitly **Accept**, **Reject (with required reason)**, or mark **Arrived** via `PATCH /api/sync/referrals/[id]`.
- **Honest Experimental ML:** Removed fabricated `1.0` fallback confidence scores, added `experimental: true` and `trained_on: "synthetic_data"` tags, and added held-out evaluation via `evaluate_models.py` and `GET /evaluation`.

### Phase 3 — Healthcare Interoperability & Security
- **HL7 FHIR R4 Validation (`src/lib/fhir/validator.ts`):** Validates `Bundle` (`Patient`, LOINC-coded `Observation` vitals, and `ServiceRequest`) and returns structured FHIR `OperationOutcome` (`422`) on invalid payloads.
- **Facility Auth & RBAC (`src/lib/auth.ts`):** HMAC-SHA256 signed `HttpOnly` session cookies with facility-scoped sender, receiver, and admin permissions.
- **AES-256-GCM & Audit Trail (`src/lib/crypto.ts`, `src/lib/audit.ts`):** Encrypts patient handoff packets, hashes bundles with SHA-256, and logs auth/referral events to `/api/audit`.
- **DICOM Part-10 Header Inspector (`src/lib/dicom/parser.ts`):** In-browser binary parser inspects real `.dcm` Part-10 tags (`DICM` magic bytes, Modality, PatientName, StudyInstanceUID) without fabricating PACS connectivity.

### Phase 4 — Competition Readiness & Benchmarks
- **30-Scenario Benchmark (`scripts/run-scenarios.ts`):** Automated suite verifying routing, eligibility exclusions, capacity/freshness boundaries, FHIR validation, RBAC, AES-256-GCM crypto, DICOM parsing, and rejection re-routing ([docs/BENCHMARK_RESULTS.md](docs/BENCHMARK_RESULTS.md)).
- **Competition Prep & Failure Playbook:** [docs/COMPETITION_PREP.md](docs/COMPETITION_PREP.md).

---

## Project Structure

```text
├── docs/                         # Architecture, clinical governance, benchmarks, competition Q&A
├── models/                       # Experimental synthetic-trained scikit-learn models (.pkl)
├── routers/                      # FastAPI ML routers (recommend, classify, predict_load, analyze_text)
├── scripts/run-scenarios.ts      # 30-scenario controlled benchmark runner
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── audit/            # GET append-only audit log
│   │   │   ├── auth/             # login, logout, session endpoints
│   │   │   ├── health/           # API & storageMode health probe
│   │   │   └── sync/referrals/   # GET, POST, and PATCH [id] referral endpoints
│   │   ├── dashboard/            # Hospital A (Sender) dashboard
│   │   ├── login/                # Facility authentication portal
│   │   ├── receiver/             # Hospital B (Receiver) console
│   │   └── page.tsx              # Platform overview
│   ├── components/               # AmbulanceTracker, DicomInspector, EmergencySidebar, HospitalCard, VitalSigns
│   ├── data/mockData.ts          # Labeled demo fixtures
│   ├── hooks/useSocket.ts        # REST polling + BroadcastChannel + offline outbox hook
│   ├── lib/
│   │   ├── algorithms/           # Two-stage eligibility & ranking engine
│   │   ├── dicom/                # DICOM Part-10 binary header parser
│   │   ├── fhir/                 # HL7 FHIR R4 Bundle builder & validator
│   │   ├── audit.ts              # Audit event store
│   │   ├── auth.ts               # HMAC session & RBAC policy
│   │   ├── crypto.ts             # AES-256-GCM & SHA-256 helpers
│   │   ├── db.ts                 # Cached MongoDB connector
│   │   └── referralStore.ts      # MongoDB + local fallback referral store
│   └── models/PatientRecord.ts   # Mongoose HL7 FHIR-aligned schemas
├── tests/test_ml_service.py      # Python ML microservice unit tests
├── evaluate_models.py            # Held-out synthetic model evaluation script
├── main.py                       # FastAPI entrypoint
├── requirements.txt              # Python dependencies
└── package.json                  # Node.js dependencies & scripts
```

---

## Getting Started

### 1. Next.js Web Application

```bash
npm install
npm run dev
```

#### Scripts & Verification
- `npm run dev` — Start development server
- `npm run build` — Build production bundle
- `npm run lint` — Run ESLint
- `npx tsc --noEmit` — Type-check TypeScript
- `npx tsx scripts/run-scenarios.ts` — Run 30 controlled scenarios

#### Environment Variables (`.env.local`)

```env
MONGODB_URI=<your-mongodb-connection-string>
AUTH_SECRET=<your-hmac-session-secret>
VITALS_ENCRYPTION_KEY=<your-aes-256-encryption-secret>
```

If `MONGODB_URI` is omitted or unreachable, VitalSync automatically uses local fallback persistence (`.vitalsync-data/referrals.json`) and surfaces `local-fallback` in the UI.

### 2. Python ML Microservice (Experimental)

```bash
python -m venv venv
# Windows: venv\Scripts\activate
# macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

- API docs are served at `/docs`, liveness at `/health`, and synthetic evaluation metrics at `/evaluation`.
- Optional environment variables: `ALLOWED_ORIGINS` (comma-separated origins) and `HUGGINGFACE_API_KEY`.
- Run tests and model evaluation:

```bash
python evaluate_models.py
python -m unittest -v tests/test_ml_service.py
```

---

## Deployment

- **Next.js App (Vercel):** Deploy as a standard Next.js project (`next build`). Configure `MONGODB_URI`, `AUTH_SECRET`, and `VITALS_ENCRYPTION_KEY` in project environment variables.
- **ML Microservice (Optional):** Deploy `main:app` with `uvicorn` and set `ALLOWED_ORIGINS` to your production frontend origin.
