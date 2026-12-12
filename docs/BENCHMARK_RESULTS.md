# VitalSync 30-Scenario Controlled Benchmark Results

Generated: `2026-12-12T12:23:52.189Z`  
Pass rate: **30/30 (100%)** · Mean execution time: **0.246 ms/scenario**

| # | Category | Scenario | Result | Time (ms) | Observed Output |
|---|----------|----------|--------|-----------|-----------------|
| 1 | Eligibility & Routing | Critical TBI trauma requiring ICU routes to trauma+neuro center | PASS | 1.256 | eligible=2, top=AIIMS Neuro, excluded=5 |
| 2 | Eligibility & Routing | STEMI cardiac arrest requiring ICU routes to Fortis Heart | PASS | 0.236 | eligible=1, top=Fortis Heart, excluded=6 |
| 3 | Eligibility & Routing | Acute ischemic stroke routes to AIIMS Neuro | PASS | 0.143 | eligible=2, top=AIIMS Neuro, excluded=5 |
| 4 | Eligibility & Routing | Pediatric polytrauma routes to Rainbow Pediatrics | PASS | 0.108 | eligible=1, top=Rainbow Pediatrics, excluded=6 |
| 5 | Eligibility & Routing | Major thermal burn routes to Safdarjung Burn (with aging warning) | PASS | 0.104 | eligible=1, top=Safdarjung Burn, excluded=6 |
| 6 | Eligibility & Routing | Air-ambulance trauma case excludes facilities without helipad | PASS | 0.077 | eligible=1, top=Apollo Trauma, excluded=6 |
| 7 | Eligibility & Routing | Excludes current sending hospital from receiving list | PASS | 0.135 | eligible=1, top=Apollo Trauma, excluded=6 |
| 8 | Eligibility & Routing | Critical cardiac + helipad required routes to Fortis Heart | PASS | 0.073 | eligible=1, top=Fortis Heart, excluded=6 |
| 9 | Eligibility & Routing | Stale (>120m) & 0-ICU facility excluded even when geographically closest | PASS | 0.1 | eligible=2, top=AIIMS Neuro, excluded=5 |
| 10 | Eligibility & Routing | No eligible facility when all hospitals on diversion or full | PASS | 0.095 | eligible=0, top=NONE, excluded=7 |
| 11 | Capacity & Freshness | Capacity boundary stress case #1 | PASS | 0.305 | eligible=1, top=Apollo Trauma (Fresh) |
| 12 | Capacity & Freshness | Capacity boundary stress case #2 | PASS | 0.11 | eligible=0, top=NONE (N/A) |
| 13 | Capacity & Freshness | Capacity boundary stress case #3 | PASS | 0.085 | eligible=1, top=AIIMS Neuro (Fresh) |
| 14 | Capacity & Freshness | Capacity boundary stress case #4 | PASS | 0.054 | eligible=0, top=NONE (N/A) |
| 15 | Capacity & Freshness | Capacity boundary stress case #5 | PASS | 0.081 | eligible=1, top=Apollo Trauma (Fresh) |
| 16 | Capacity & Freshness | Capacity boundary stress case #6 | PASS | 0.058 | eligible=1, top=Safdarjung Burn (Aging) |
| 17 | FHIR R4 Validation | Valid trauma Bundle passes FHIR R4 validation | PASS | 0.901 | valid=true, errors=0 |
| 18 | FHIR R4 Validation | Valid cardiac Bundle passes FHIR R4 validation | PASS | 0.137 | valid=true, errors=0 |
| 19 | FHIR R4 Validation | Rejects non-Bundle resourceType with OperationOutcome | PASS | 0.049 | valid=false, errors=2 |
| 20 | FHIR R4 Validation | Rejects empty Bundle.entry array | PASS | 0.023 | valid=false, errors=1 |
| 21 | FHIR R4 Validation | Rejects physiological out-of-range SpO2 (145%) | PASS | 0.12 | valid=false, errors=1 |
| 22 | FHIR R4 Validation | Rejects out-of-range GCS (22) | PASS | 0.082 | valid=false, errors=1 |
| 23 | Security & RBAC | Unauthenticated referral creation is blocked | PASS | 0.141 | Authentication required. Sign in at /login. |
| 24 | Security & RBAC | Receiver cannot spoof outgoing sender referral | PASS | 0.034 | Role "receiver" cannot initiate outgoing referrals. Sender role required. |
| 25 | Security & RBAC | Receiver can only accept referrals addressed to its own facility | PASS | 0.103 | own=true, other=false |
| 26 | Security & Crypto | AES-256-GCM encryption + decryption round-trip preserves SHA-256 | PASS | 1.803 | sha256=8a7da5a8a8c2... |
| 27 | DICOM Interop | Parses valid DICOM Part-10 binary tags accurately | PASS | 0.642 | tags=6, modality=CT |
| 28 | DICOM Interop | Rejects non-DICOM binary payload cleanly | PASS | 0.068 | Missing "DICM" magic bytes at offset 128 (found ""). |
| 29 | Offline & Rejection Flow | Hospital rejection triggers deterministic re-route to #2 eligible facility | PASS | 0.21 | primary=AIIMS Neuro -> rejected -> fallback=Apollo Trauma |
| 30 | Sender Auth | Authenticated sender allowed only for own facility | PASS | 0.055 | own=true, spoof=false |
