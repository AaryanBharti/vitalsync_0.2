# VitalSync Architecture

## System Overview

```mermaid
flowchart LR
    Login["/login (Facility Auth)"] -->|HMAC Cookie| Sender["/dashboard (Hospital A Sender)"]
    Login -->|HMAC Cookie| Receiver["/receiver (Hospital B Receiver)"]

    Sender -->|Stage 1 + Stage 2| Engine["evaluateHospitals()\nEligibility Gate + Ranking"]
    Sender -->|3s Polling + BroadcastChannel| SyncAPI["/api/sync/referrals\n& /api/sync/referrals/[id]"]
    Receiver -->|3s Polling + Accept/Reject| SyncAPI

    SyncAPI -->|Validate| FHIR["HL7 FHIR R4 Validator\nPatient + Observation + ServiceRequest"]
    SyncAPI -->|Encrypt| Crypto["AES-256-GCM + SHA-256"]
    SyncAPI -->|Enforce| RBAC["Hospital-Scoped RBAC"]
    SyncAPI -->|Record| Audit["/api/audit\nAppend-Only Audit Trail"]

    SyncAPI -->|If MONGODB_URI reachable| Mongo["MongoDB (Mongoose)"]
    SyncAPI -->|Fallback if unreachable| LocalStore[".vitalsync-data/referrals.json\n+ In-Memory Cache"]

    Sender -->|Optional Outbox| Outbox["localStorage Offline Outbox"]
    Sender -.->|In-Browser .dcm| Dicom["DICOM Part-10 Parser"]

    Sender -.->|Experimental Only| ML["FastAPI ML Microservice\n/recommend /classify /predict-load /analyze-text"]
```

## Key Architectural Decisions
1. **Honest Realtime Transport:** Uses REST HTTP polling (3s online / 10s offline backoff) paired with browser `BroadcastChannel` for instant cross-tab updates, rather than claiming Socket.io WebSocket transport where serverless routes are stateless.
2. **Resilient Persistence:** Automatically connects to MongoDB when `MONGODB_URI` is configured and reachable, and transparently falls back to `.vitalsync-data/referrals.json` + in-memory cache while reporting `storageMode` to the UI.
3. **Safety-First Matching:** Separates hard clinical/operational eligibility gates (`availableBeds > 0`, `availableIcuBeds > 0` if needed, specialist on duty, non-diversion, `<120m` capacity freshness) from multi-factor Golden-Hour ranking.
4. **Experimental ML Isolation:** Python FastAPI ML models (`routers/`) are isolated from critical routing eligibility, explicitly tagged `experimental: true` and `trained_on: "synthetic_data"`, and never emit fake `1.0` fallback confidence.
