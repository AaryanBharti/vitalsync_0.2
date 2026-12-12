'use client';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useRef } from 'react';
import Link from 'next/link';
import {
  Activity, Shield, Clock, Globe, ArrowRight,
  Radio, Database, Lock, ChevronRight, Cpu, FileCheck
} from 'lucide-react';

const CAPABILITIES = [
  { value: '2-Stage', label: 'Eligibility Gate + Weighted Ranking' },
  { value: 'FHIR R4', label: 'Validated Bundle & OperationOutcome' },
  { value: 'AES-256-GCM', label: 'Encrypted Packet + SHA-256 Audit' },
  { value: '3s Polling', label: 'REST Sync + Cross-Tab Broadcast' },
];

const FEATURES = [
  {
    icon: Cpu,
    title: 'Two-Stage Hospital Matching',
    desc: 'Stage 1 enforces hard eligibility (bed & ICU availability, on-duty specialist, helipad, and <120m capacity freshness). Stage 2 ranks eligible facilities by specialty fit, distance, and capacity.',
    color: '#0d9488',
  },
  {
    icon: Radio,
    title: 'Honest Persistent Sync & Offline Outbox',
    desc: 'REST HTTP polling (3s) paired with BroadcastChannel cross-tab sync, MongoDB + local fallback persistence, and an automatic localStorage outbox when offline.',
    color: '#0284c7',
  },
  {
    icon: Shield,
    title: 'Facility RBAC & Audit Trail',
    desc: 'HMAC-signed HTTP-only facility sessions enforce sender vs. receiver permissions. Every login, referral handshake, acceptance, rejection, and validation failure is SHA-256 audited.',
    color: '#dc2626',
  },
  {
    icon: Database,
    title: 'HL7 FHIR R4 Bundle Validation',
    desc: 'Every outgoing referral constructs and validates Patient, LOINC-coded Vital Observation, and ServiceRequest resources, rejecting malformed clinical payloads with OperationOutcome.',
    color: '#d97706',
  },
  {
    icon: FileCheck,
    title: 'DICOM Part-10 Header Inspector',
    desc: 'In-browser binary parser inspects real .dcm Part-10 headers (DICM magic bytes, Modality, PatientName, StudyInstanceUID) without fabricating PACS connectivity.',
    color: '#7c3aed',
  },
  {
    icon: Clock,
    title: 'Clinician-in-the-Loop Governance',
    desc: 'Assistive decision support only. Receiving hospitals explicitly Accept or Reject referrals with documented reasons, and overrides require clinical sign-off.',
    color: '#059669',
  },
];

const FLOW_STEPS = [
  { step: '01', title: 'AUTHENTICATE', desc: 'Facility signs in with scoped sender/receiver role', color: '#0284c7' },
  { step: '02', title: 'ELIGIBILITY GATE', desc: 'Filter out full, stale, or mismatched hospitals', color: '#d97706' },
  { step: '03', title: 'FHIR HANDSHAKE', desc: 'Validate Bundle, encrypt packet, persist & audit', color: '#0d9488' },
  { step: '04', title: 'RECEIVER DECISION', desc: 'Hospital B explicitly Accepts or Rejects transfer', color: '#7c3aed' },
  { step: '05', title: 'PRE-ARRIVAL READY', desc: 'Track status transitions and readiness checklist', color: '#059669' },
];

export default function LandingPage() {
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef });
  const opacity = useTransform(scrollYProgress, [0, 0.5], [1, 0]);
  const y = useTransform(scrollYProgress, [0, 1], [0, -80]);

  return (
    <main className="min-h-screen grid-bg overflow-x-hidden">
      <nav className="relative z-10 border-b border-slate-200 bg-white/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity size={24} className="text-teal-600" />
            <span className="text-xl font-black tracking-tight text-slate-900">
              Vital<span className="text-teal-600">Sync</span>
            </span>
            <span className="text-xs text-slate-600 border border-slate-300 px-2 py-0.5 rounded-full font-semibold">
              v0.2 Prototype
            </span>
          </div>

          <div className="hidden md:flex items-center gap-6 text-sm text-slate-600 font-medium">
            <a href="#features" className="hover:text-teal-700 transition-colors">Capabilities</a>
            <a href="#algorithm" className="hover:text-teal-700 transition-colors">Matching Engine</a>
            <a href="#flow" className="hover:text-teal-700 transition-colors">Workflow</a>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/login">
              <button className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-teal-600 hover:bg-teal-700 transition-colors shadow-sm">
                Facility Login →
              </button>
            </Link>
          </div>
        </div>
      </nav>

      <section ref={heroRef} className="relative z-10 py-20 px-6">
        <motion.div style={{ opacity, y }} className="text-center max-w-5xl mx-auto">
          <div className="inline-flex items-center gap-2 border border-teal-200 bg-teal-50 rounded-full px-4 py-1.5 text-xs text-teal-800 mb-6 font-semibold">
            CLINICAL DECISION SUPPORT PROTOTYPE · HL7 FHIR R4 · RBAC + AUDIT TRAIL
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold leading-tight tracking-tight mb-6 text-slate-900">
            Emergency Interoperability,{' '}
            <span className="gradient-text">Built Transparently</span>
          </h1>

          <p className="text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            VitalSync coordinates inter-facility emergency transfers with two-stage hospital eligibility filtering,
            HL7 FHIR R4 Bundle validation, authenticated sender/receiver handshakes, and explicit clinical acceptance workflows.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 mt-10">
            <Link href="/login">
              <button className="flex items-center gap-2 px-7 py-3.5 rounded-2xl text-base font-bold text-white bg-teal-600 hover:bg-teal-700 shadow-md transition-all">
                <Lock size={18} />
                Sign In to Facility Portal
                <ArrowRight size={16} />
              </button>
            </Link>
            <Link href="/dashboard">
              <button className="flex items-center gap-2 px-7 py-3.5 rounded-2xl text-base font-bold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 transition-all">
                Sender Dashboard
              </button>
            </Link>
            <Link href="/receiver">
              <button className="flex items-center gap-2 px-7 py-3.5 rounded-2xl text-base font-bold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 transition-all">
                Receiver Console
              </button>
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-14 max-w-4xl mx-auto">
            {CAPABILITIES.map((c) => (
              <div key={c.value} className="glass-card p-4 text-center border border-slate-200">
                <div className="text-lg font-black font-mono text-teal-700">{c.value}</div>
                <div className="text-xs text-slate-600 mt-1">{c.label}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      <section id="features" className="relative z-10 py-16 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-black text-slate-900 mb-3">Implemented Engineering Architecture</h2>
            <p className="text-slate-600 text-sm">
              Demo seed fixtures are visibly separated from persistent live referrals; synthetic ML endpoints are labeled experimental.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <div key={f.title} className="glass-card p-6 border border-slate-200">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                  style={{ background: `${f.color}15`, border: `1px solid ${f.color}40` }}
                >
                  <f.icon size={20} style={{ color: f.color }} />
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-2">{f.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="algorithm" className="relative z-10 py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="glass-card p-8 border border-slate-200">
            <h2 className="text-2xl font-black text-slate-900 mb-2">
              Two-Stage Matching: <span className="text-teal-700 font-mono">evaluateHospitals()</span>
            </h2>
            <p className="text-sm text-slate-600 mb-6">
              Hospitals with 0 beds, 0 ICU beds when required, missing on-duty specialists, transfer diversion, or capacity feeds older than 120 minutes are excluded in Stage 1 before ranking.
            </p>
            <div className="grid md:grid-cols-2 gap-6">
              {[
                { label: 'Specialization & On-Duty Match', score: 40, color: '#0d9488' },
                { label: 'Haversine Distance / ETA', score: 30, color: '#6366f1' },
                { label: 'Bed & ICU Headroom + Freshness', score: 20, color: '#10b981' },
                { label: 'Trauma Level, Verification & Outcomes', score: 10, color: '#d97706' },
              ].map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="font-bold text-slate-800">{item.label}</span>
                    <span className="font-mono text-slate-600">{item.score} pts</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${item.score * 2}%`, background: item.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="flow" className="relative z-10 py-16 px-6">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-black text-slate-900 text-center mb-10">Inter-Facility Transfer Protocol</h2>
          <div className="flex flex-col md:flex-row items-center justify-center gap-2">
            {FLOW_STEPS.map((step, i) => (
              <div key={step.step} className="flex items-center gap-2 flex-col md:flex-row w-full md:w-auto">
                <div
                  className="flex flex-col items-center text-center p-5 rounded-2xl w-full md:w-44 border bg-white"
                  style={{ borderColor: `${step.color}50` }}
                >
                  <div className="text-xl font-black font-mono mb-1" style={{ color: step.color }}>{step.step}</div>
                  <div className="text-xs font-bold text-slate-900">{step.title}</div>
                  <div className="text-xs text-slate-600 mt-1">{step.desc}</div>
                </div>
                {i < FLOW_STEPS.length - 1 && (
                  <ChevronRight size={20} className="text-slate-400 flex-shrink-0 md:block hidden" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-slate-200 bg-white/60 py-6 text-center text-slate-600 text-xs">
        <p>VitalSync v0.2 · Assistive Clinical Coordination Prototype · Not an Autonomous Medical Device</p>
        <p className="mt-1">Next.js 14 · TypeScript · HL7 FHIR R4 Validation · Mongoose / Local Fallback · FastAPI (Experimental ML)</p>
      </footer>
    </main>
  );
}
