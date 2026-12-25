-- =====================================================================
-- Mariyam Maquillage - Bhopal AI Hub & Field Operations Schema
-- Migration: 001_ai_hub_schema.sql
-- Target: PostgreSQL 14+ (Neon / Supabase / Cloud SQL compatible)
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Participating Barbershops, Salons, Makeup Studios, and Spas
CREATE TABLE IF NOT EXISTS beauty_hubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_code VARCHAR(32) NOT NULL UNIQUE,
  shop_name VARCHAR(160) NOT NULL,
  owner_name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  locality VARCHAR(100) NOT NULL,
  city VARCHAR(60) NOT NULL DEFAULT 'Bhopal',
  trade_type VARCHAR(32) NOT NULL
    CHECK (trade_type IN ('Barber', 'Salon', 'Makeup Studio', 'Spa')),
  chair_count INTEGER NOT NULL CHECK (chair_count >= 1 AND chair_count <= 200),
  smartphone_wifi_available BOOLEAN NOT NULL DEFAULT TRUE,
  camera_ready BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_opportunity VARCHAR(48) NOT NULL
    CHECK (preferred_opportunity IN ('pov_recording', 'ai_training', 'both')),
  stage VARCHAR(24) NOT NULL DEFAULT 'pipeline'
    CHECK (stage IN ('approved', 'pipeline', 'pilot_active', 'paused')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_beauty_hubs_stage ON beauty_hubs(stage);
CREATE INDEX IF NOT EXISTS idx_beauty_hubs_locality ON beauty_hubs(locality);
CREATE INDEX IF NOT EXISTS idx_beauty_hubs_trade_type ON beauty_hubs(trade_type);

-- 2. Immutable DPDP Act Consent Receipts (Append-Only Ledger)
CREATE TABLE IF NOT EXISTS consent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_code VARCHAR(40) NOT NULL UNIQUE,
  hub_id UUID REFERENCES beauty_hubs(id) ON DELETE RESTRICT,
  hub_code VARCHAR(32) NOT NULL,
  action VARCHAR(16) NOT NULL CHECK (action IN ('grant', 'revoke')),
  original_receipt_id UUID REFERENCES consent_logs(id) ON DELETE RESTRICT,
  language VARCHAR(4) NOT NULL CHECK (language IN ('en', 'hi')),
  role VARCHAR(24) NOT NULL CHECK (role IN ('staff', 'customer')),
  purpose VARCHAR(24) NOT NULL CHECK (purpose IN ('pov_data', 'tryon_demo', 'workshop')),
  notice_version VARCHAR(32) NOT NULL DEFAULT 'v1.0-DPDP',
  explicit_consent BOOLEAN NOT NULL DEFAULT FALSE,
  participant_label VARCHAR(120),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consent_logs_hub_code ON consent_logs(hub_code);
CREATE INDEX IF NOT EXISTS idx_consent_logs_action ON consent_logs(action);
CREATE INDEX IF NOT EXISTS idx_consent_logs_recorded_at ON consent_logs(recorded_at DESC);

-- Prevent updates or deletes on immutable consent receipts
CREATE OR REPLACE FUNCTION prevent_consent_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'consent_logs is append-only; append a revoke record instead of modifying or deleting existing rows.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_consent_logs_immutable ON consent_logs;
CREATE TRIGGER trg_consent_logs_immutable
  BEFORE UPDATE OR DELETE ON consent_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_consent_log_mutation();

-- 3. POV Capture Batches & Payout Ledger
CREATE TABLE IF NOT EXISTS capture_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code VARCHAR(40) NOT NULL UNIQUE,
  hub_id UUID NOT NULL REFERENCES beauty_hubs(id) ON DELETE RESTRICT,
  client_organization VARCHAR(160) NOT NULL,
  trade_type VARCHAR(32) NOT NULL
    CHECK (trade_type IN ('Barber', 'Salon', 'Makeup Studio', 'Spa')),
  recorded_hours NUMERIC(8, 2) NOT NULL CHECK (recorded_hours >= 0),
  approved_hours NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (approved_hours >= 0),
  face_blur_verified BOOLEAN NOT NULL DEFAULT FALSE,
  worker_rate_inr NUMERIC(10, 2) NOT NULL DEFAULT 250.00 CHECK (worker_rate_inr >= 0),
  client_rate_inr NUMERIC(10, 2) NOT NULL DEFAULT 400.00 CHECK (client_rate_inr >= 0),
  worker_payout_inr NUMERIC(12, 2) GENERATED ALWAYS AS (approved_hours * worker_rate_inr) STORED,
  gross_margin_inr NUMERIC(12, 2) GENERATED ALWAYS AS (approved_hours * (client_rate_inr - worker_rate_inr)) STORED,
  status VARCHAR(24) NOT NULL DEFAULT 'pending_qa'
    CHECK (status IN ('pending_qa', 'approved', 'paid', 'rejected')),
  qa_notes TEXT,
  captured_on DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_blur_before_approval
    CHECK (status NOT IN ('approved', 'paid') OR face_blur_verified = TRUE),
  CONSTRAINT chk_approved_lte_recorded
    CHECK (approved_hours <= recorded_hours)
);

CREATE INDEX IF NOT EXISTS idx_capture_batches_hub_id ON capture_batches(hub_id);
CREATE INDEX IF NOT EXISTS idx_capture_batches_status ON capture_batches(status);

-- 4. Enterprise Pilot Inquiries from /ai-hub
CREATE TABLE IF NOT EXISTS pilot_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code VARCHAR(40) NOT NULL UNIQUE,
  organization_name VARCHAR(160) NOT NULL,
  contact_email VARCHAR(160) NOT NULL,
  contact_phone VARCHAR(24),
  project_type VARCHAR(48) NOT NULL
    CHECK (project_type IN ('POV Data Collection', 'AI Upskilling', 'B2B Salon Rollout')),
  required_scope VARCHAR(120) NOT NULL,
  target_trade VARCHAR(32) NOT NULL
    CHECK (target_trade IN ('Barber', 'Salon', 'Makeup Studio', 'Spa')),
  notes TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'reviewing', 'scheduled', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pilot_inquiries_status ON pilot_inquiries(status);
CREATE INDEX IF NOT EXISTS idx_pilot_inquiries_created_at ON pilot_inquiries(created_at DESC);
