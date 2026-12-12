# Clinical Responsibility, Governance, and Human Oversight

## 1. Intended Classification & Scope
VitalSync is **Clinical Decision Support (CDS) and Emergency Coordination Software**, not an autonomous diagnostic or treatment device.

- **Non-autonomous:** VitalSync does **not** automatically dispatch ambulances, override clinician judgment, or guarantee hospital bed availability.
- **Experimental ML boundaries:** All ML endpoints (`/recommend`, `/classify`, `/predict-load`, `/analyze-text`) are explicitly tagged `"experimental": true` and `"trained_on": "synthetic_data"`. Probabilities are uncalibrated and must never replace standardized clinical triage (such as ESI / CTAS / NEWS2) performed by trained clinicians.

## 2. Division of Clinical Responsibility
1. **Sending Facility Clinician (Hospital A):**
   - Retains full clinical responsibility for patient stabilization, triage assignment, and deciding whether to transfer.
   - Must review Stage-1 eligibility exclusions before selecting a receiving facility; any manual override bypassing Stage-1 eligibility must be documented with clinical justification.
2. **Receiving Facility Clinician / Bed Control (Hospital B):**
   - Retains authority to **Accept** or **Reject** (with documented reason) incoming referral handshakes.
   - Must independently verify patient identity, allergies, blood group, imaging, and pre-arrival readiness checklist items prior to clinical intervention.
3. **Transport / EMS Team:**
   - Responsible for live route execution, in-transit monitoring, and communicating status transitions (`en-route`, `arrived`).

## 3. Data Freshness & Verification Safeguards
- Capacity records carry `capacityUpdatedAt` and `verificationStatus` (`verified`, `self-reported`, `stale`).
- Feeds older than **120 minutes** are automatically excluded in Stage-1 eligibility; feeds older than **30 minutes** trigger an explicit aging warning requiring direct verbal confirmation.

## 4. Auditability & Privacy
- Every authentication event, referral creation, acceptance/rejection, and FHIR Bundle export is logged in an append-only audit trail with actor hospital ID, role, timestamp, and SHA-256 payload digest.
- Patient packets exchanged via the referral API are validated against HL7 FHIR R4 structural rules (`Patient`, `Observation`, `ServiceRequest` inside a `Bundle`) before persistence.
