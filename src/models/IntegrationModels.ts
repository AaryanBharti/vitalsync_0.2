import mongoose, { Schema } from 'mongoose';

const HospitalFacilitySchema = new Schema(
    {
        facilityId: { type: String, required: true, unique: true, index: true },
        externalIds: {
            abdmHfrId: { type: String, index: true },
            dataGovId: { type: String, index: true },
        },
        name: { type: String, required: true },
        location: {
            type: { type: String, enum: ['Point'], default: 'Point' },
            coordinates: { type: [Number], required: true }, // [lng, lat]
        },
        address: { type: String },
        departments: [{ type: String }],
        emergencyServices: [{ type: String }],
        traumaCenter: { type: Boolean, default: false },
        helipadsAvailable: { type: Boolean, default: false },
        sourceProvider: { type: String, required: true },
        verificationStatus: {
            type: String,
            enum: ['LIVE_VERIFIED', 'LIVE_SOURCE_REPORTED', 'STALE', 'UNKNOWN', 'SIMULATED_DEMO'],
            default: 'UNKNOWN',
        },
        lastVerifiedAt: { type: Date },
    },
    { timestamps: true }
);
HospitalFacilitySchema.index({ location: '2dsphere' });

const CapacitySnapshotSchema = new Schema(
    {
        facilityId: { type: String, required: true, index: true },
        generalBedsAvailable: { type: Number },
        generalBedsTotal: { type: Number },
        icuBedsAvailable: { type: Number },
        icuBedsTotal: { type: Number },
        emergencyBedsAvailable: { type: Number },
        ventilatorsAvailable: { type: Number },
        oxygenAvailable: { type: Boolean },
        specialistsOnDuty: [{ type: String }],
        acceptingTransfers: { type: Boolean, default: true },
        sourceProvider: { type: String, required: true },
        observedAt: { type: Date, required: true, index: true },
        receivedAt: { type: Date, default: Date.now },
        expiresAt: { type: Date, index: true },
        verificationStatus: {
            type: String,
            enum: ['LIVE_VERIFIED', 'LIVE_SOURCE_REPORTED', 'STALE', 'UNKNOWN', 'SIMULATED_DEMO'],
            default: 'LIVE_SOURCE_REPORTED',
        },
    },
    { timestamps: true }
);

const AmbulanceLocationSchema = new Schema(
    {
        referralId: { type: String, required: true, index: true },
        ambulanceId: { type: String, required: true, index: true },
        location: {
            type: { type: String, enum: ['Point'], default: 'Point' },
            coordinates: { type: [Number], required: true },
        },
        accuracyMeters: { type: Number },
        speedKmh: { type: Number },
        headingDeg: { type: Number },
        mode: { type: String, enum: ['LIVE_DEVICE_GPS', 'SIMULATED_DEMO_GPS', 'LAST_KNOWN_GPS'], required: true },
        recordedAt: { type: Date, required: true, index: true },
    },
    { timestamps: true }
);

const RouteEstimateSchema = new Schema(
    {
        originKey: { type: String, required: true, index: true },
        destinationKey: { type: String, required: true, index: true },
        distanceKm: { type: Number, required: true },
        durationMinutes: { type: Number, required: true },
        provider: { type: String, required: true },
        fetchedAt: { type: Date, default: Date.now, index: true },
    },
    { timestamps: true }
);

const IntegrationProviderSchema = new Schema(
    {
        providerId: { type: String, required: true, unique: true },
        name: { type: String, required: true },
        status: { type: String, enum: ['connected', 'degraded', 'unconfigured', 'error'], default: 'unconfigured' },
        lastSuccessAt: { type: Date },
        lastFailureAt: { type: Date },
        lastLatencyMs: { type: Number },
        failureCount: { type: Number, default: 0 },
    },
    { timestamps: true }
);

const SyncJobSchema = new Schema(
    {
        idempotencyKey: { type: String, required: true, unique: true },
        providerId: { type: String, required: true, index: true },
        status: { type: String, enum: ['pending', 'completed', 'failed'], default: 'pending' },
        recordsProcessed: { type: Number, default: 0 },
        errorMessage: { type: String },
    },
    { timestamps: true }
);

const ConsentGrantSchema = new Schema(
    {
        consentId: { type: String, required: true, unique: true },
        patientId: { type: String, required: true, index: true },
        grantedByFacility: { type: String, required: true },
        grantedToFacility: { type: String, required: true },
        purpose: { type: String, required: true },
        status: { type: String, enum: ['active', 'revoked', 'expired'], default: 'active' },
        expiresAt: { type: Date, required: true },
    },
    { timestamps: true }
);

const IntegrationAuditSchema = new Schema(
    {
        providerId: { type: String, required: true, index: true },
        action: { type: String, required: true },
        outcome: { type: String, enum: ['success', 'error', 'denied'], required: true },
        latencyMs: { type: Number },
        details: { type: String },
        recordedAt: { type: Date, default: Date.now, index: true },
    },
    { timestamps: true }
);

export const HospitalFacility =
    mongoose.models.HospitalFacility || mongoose.model('HospitalFacility', HospitalFacilitySchema);
export const CapacitySnapshot =
    mongoose.models.CapacitySnapshot || mongoose.model('CapacitySnapshot', CapacitySnapshotSchema);
export const AmbulanceLocation =
    mongoose.models.AmbulanceLocation || mongoose.model('AmbulanceLocation', AmbulanceLocationSchema);
export const RouteEstimate =
    mongoose.models.RouteEstimate || mongoose.model('RouteEstimate', RouteEstimateSchema);
export const IntegrationProvider =
    mongoose.models.IntegrationProvider || mongoose.model('IntegrationProvider', IntegrationProviderSchema);
export const SyncJob =
    mongoose.models.SyncJob || mongoose.model('SyncJob', SyncJobSchema);
export const ConsentGrant =
    mongoose.models.ConsentGrant || mongoose.model('ConsentGrant', ConsentGrantSchema);
export const IntegrationAudit =
    mongoose.models.IntegrationAudit || mongoose.model('IntegrationAudit', IntegrationAuditSchema);
