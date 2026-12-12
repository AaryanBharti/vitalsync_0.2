# Competition Readiness: Differentiation, Failure Playbook & Judge Q&A

## 1. Competitor Differentiation

| Dimension | Manual Calls / WhatsApp | Traditional Hospital EHR Portals | Pulsara / EMS Alerting Apps | **VitalSync (v0.2 Prototype)** |
|-----------|-------------------------|----------------------------------|-----------------------------|--------------------------------|
| **Receiving Hospital Selection** | Ad-hoc phone tree; no structured capacity check | Single-system directory; poor cross-network visibility | Pre-configured destination alerts | **Two-stage Eligibility Gate + Weighted Ranking** with freshness enforcement (`<120m`) |
| **Interoperability Standard** | Unstructured voice / photos | Heavyweight HL7 v2 / proprietary APIs | Form-driven EMS messaging | **Validated HL7 FHIR R4 Bundles** (`Patient`, LOINC `Observation`, `ServiceRequest`) with `OperationOutcome` errors |
| **Transfer Handshake Governance** | Verbal confirmation; easy to mishear | Delayed fax/portal queues | Alert acknowledgment | **Explicit Accept / Reject (with reason) + RBAC + SHA-256 Audit Trail** |
| **Offline / Degraded Behavior** | Fails if recipient busy | Hard error screen | Requires cellular/cloud | **Local outbox queue + MongoDB-to-local fallback** with visible degraded-state UI |

---

## 2. Working Offline & Failure Scenario Playbook

1. **Database Outage (`MONGODB_URI` unset or unreachable):**
   - `src/lib/db.ts` times out fast (`2500 ms`) and `src/lib/referralStore.ts` switches to `storageMode: "local-fallback"`, persisting referrals so `/dashboard` and `/receiver` continue exchanging data while displaying a clear banner.
2. **Network Drop / Server Unreachable (Testable live via `"Simulate Outage"` button in `/dashboard`):**
   - `useRealtime()` detects failed polls, switches the header badge from `CONNECTED` to `DEGRADED` / `OFFLINE` (never faking a green connected dot), and stores outgoing referrals in `localStorage` (`vitalsync_offline_outbox_v1`).
   - Once connectivity returns (or `"Exit Offline Test"` is clicked), the outbox automatically flushes queued referrals to `/api/sync/referrals`.
3. **ML Service Unavailable / Hugging Face Key Missing:**
   - Python routers fall back to deterministic rule engines and explicitly return `calibrated: false`, `experimental_score: null`, and `source: "rule_fallback"`.

---

## 3. Difficult Technical & Business Questions — Honest Answers

1. **"Are your ML models trained on real hospital data?"**
   - **No.** Current tabular models (`recommend.py`, `classify.py`, `predict_load.py`) are trained on synthetic data (`500`, `600`, `400` samples) for prototyping and are explicitly labeled `experimental: true` in every API response and in `/evaluation`. Clinical eligibility does **not** depend on these ML models; it uses deterministic Stage-1 rules (`evaluateHospitals`). Clinical deployment would require IRB-approved retrospective EHR data and prospective validation.
2. **"Why does the frontend say HTTP polling instead of Socket.io?"**
   - Because Next.js App Router API routes on serverless platforms like Vercel do not sustain stateful Socket.io WebSocket servers out of the box. Rather than faking a Socket.io label over polling, VitalSync uses honest 3s HTTP polling + `BroadcastChannel` cross-tab sync, and a dedicated WebSocket/Pusher/Ably channel can be plugged in when deployed on a persistent Node/Redis backend.
3. **"Can a sender spoof another hospital or fake a referral?"**
   - No. `/api/auth/login` issues an HMAC-SHA256 signed `HttpOnly` cookie, and `/api/sync/referrals` + `/api/sync/referrals/[id]` enforce facility-scoped RBAC (`sender` can only originate from their own facility; `receiver` can only accept/reject referrals addressed to them). Every allowed and denied action is written to the audit log with a SHA-256 payload digest.
4. **"Do you support real DICOM PACS streaming?"**
   - In-browser, VitalSync implements a real **DICOM Part-10 binary header parser** (`src/lib/dicom/parser.ts`) that verifies `DICM` magic bytes and extracts standard tags (`0008,0060`, `0010,0010`, `0020,000D`). Full PACS / DICOMweb WADO-RS pixel streaming is intentionally scoped out of the prototype and clearly disclosed in the UI rather than faked.
5. **"Who holds clinical liability if the ranking suggests a suboptimal hospital?"**
   - Licensed clinicians at the sending and receiving hospitals retain 100% clinical authority. VitalSync is positioned strictly as **Clinical Decision Support / Coordination Software**, requiring explicit sending sign-off (with override justification for manual transfers) and explicit receiving acceptance/rejection.
