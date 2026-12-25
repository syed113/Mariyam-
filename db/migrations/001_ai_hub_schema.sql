-- =====================================================================
-- Mariyam Maquillage - Bhopal AI Hub & Vendor Operations Schema
-- Migration: 001_ai_hub_schema.sql
-- Target: PostgreSQL 14+ (Neon / Supabase / Cloud SQL compatible)
-- Idempotent: Safe to re-run on a fresh or existing database.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger for maintaining updated_at on mutable tables (never applied to consent_logs)
CREATE OR REPLACE FUNCTION set_row_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Participating Barbershops, Salons, Makeup Studios, Spas & Skilled Workers
CREATE TABLE IF NOT EXISTS beauty_hubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_code VARCHAR(32) NOT NULL UNIQUE,
  shop_name VARCHAR(160) NOT NULL,
  owner_name VARCHAR(120) NOT NULL,
  phone VARCHAR(24) NOT NULL,
  locality VARCHAR(100) NOT NULL,
  city VARCHAR(60) NOT NULL DEFAULT 'Bhopal',
  trade_type VARCHAR(48) NOT NULL
    CHECK (trade_type IN ('Barbershop', 'Unisex Salon', 'Bridal & Makeup Studio', 'Spa & Wellness', 'Other Skilled Trade')),
  chair_count INTEGER NOT NULL CHECK (chair_count >= 1 AND chair_count <= 200),
  daily_avg_footfall INTEGER NOT NULL DEFAULT 15 CHECK (daily_avg_footfall >= 0 AND daily_avg_footfall <= 2000),
  wifi_status VARCHAR(32) NOT NULL DEFAULT 'Yes - Good Wi-Fi'
    CHECK (wifi_status IN ('Yes - Good Wi-Fi', 'Mobile Data Only', 'No')),
  staff_interested_count INTEGER NOT NULL DEFAULT 2 CHECK (staff_interested_count >= 1 AND staff_interested_count <= 200),
  camera_ready BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_opportunity VARCHAR(32) NOT NULL
    CHECK (preferred_opportunity IN ('pov_recording', 'ai_training', 'both')),
  stage VARCHAR(24) NOT NULL DEFAULT 'pipeline'
    CHECK (stage IN ('approved', 'pipeline', 'pilot_active', 'paused')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotent column upgrades for older deployments
ALTER TABLE beauty_hubs ADD COLUMN IF NOT EXISTS daily_avg_footfall INTEGER NOT NULL DEFAULT 15;
ALTER TABLE beauty_hubs ADD COLUMN IF NOT EXISTS wifi_status VARCHAR(32) NOT NULL DEFAULT 'Yes - Good Wi-Fi';
ALTER TABLE beauty_hubs ADD COLUMN IF NOT EXISTS staff_interested_count INTEGER NOT NULL DEFAULT 2;
ALTER TABLE beauty_hubs ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE INDEX IF NOT EXISTS idx_beauty_hubs_stage ON beauty_hubs(stage);
CREATE INDEX IF NOT EXISTS idx_beauty_hubs_locality ON beauty_hubs(locality);
CREATE INDEX IF NOT EXISTS idx_beauty_hubs_trade_type ON beauty_hubs(trade_type);

DROP TRIGGER IF EXISTS trg_beauty_hubs_updated_at ON beauty_hubs;
CREATE TRIGGER trg_beauty_hubs_updated_at
  BEFORE UPDATE ON beauty_hubs
  FOR EACH ROW
  EXECUTE FUNCTION set_row_updated_at();

-- 2. Direct Vendor & AI Buyer Inquiries (CRM Deal Pipeline)
CREATE TABLE IF NOT EXISTS vendor_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code VARCHAR(40) NOT NULL UNIQUE,
  company_name VARCHAR(160) NOT NULL,
  contact_person VARCHAR(120) NOT NULL,
  work_email VARCHAR(160) NOT NULL,
  phone_whatsapp VARCHAR(24),
  inquiry_type VARCHAR(64) NOT NULL
    CHECK (inquiry_type IN (
      'Physical AI POV Data Collection',
      'AI Salon Upskilling & Workshops',
      'Beauty-Tech / Software Rollout',
      'Wholesale & Brand Partnership'
    )),
  target_trade VARCHAR(32) NOT NULL
    CHECK (target_trade IN ('Barber', 'Salon', 'Makeup Studio', 'All Hubs')),
  target_volume VARCHAR(120) NOT NULL,
  expected_timeline VARCHAR(80),
  project_notes TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'pilot_scoped', 'contract_signed', 'closed')),
  assigned_hub_ids UUID[] NOT NULL DEFAULT '{}',
  quoted_rate_inr NUMERIC(10, 2) CHECK (quoted_rate_inr IS NULL OR quoted_rate_inr >= 0),
  deal_value_inr NUMERIC(12, 2) CHECK (deal_value_inr IS NULL OR deal_value_inr >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotent column upgrades for older deployments
ALTER TABLE vendor_inquiries ADD COLUMN IF NOT EXISTS assigned_hub_ids UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE vendor_inquiries ADD COLUMN IF NOT EXISTS quoted_rate_inr NUMERIC(10, 2);
ALTER TABLE vendor_inquiries ADD COLUMN IF NOT EXISTS deal_value_inr NUMERIC(12, 2);
ALTER TABLE vendor_inquiries ADD COLUMN IF NOT EXISTS expected_timeline VARCHAR(80);
ALTER TABLE vendor_inquiries ADD COLUMN IF NOT EXISTS project_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_vendor_inquiries_status ON vendor_inquiries(status);
CREATE INDEX IF NOT EXISTS idx_vendor_inquiries_created_at ON vendor_inquiries(created_at DESC);

DROP TRIGGER IF EXISTS trg_vendor_inquiries_updated_at ON vendor_inquiries;
CREATE TRIGGER trg_vendor_inquiries_updated_at
  BEFORE UPDATE ON vendor_inquiries
  FOR EACH ROW
  EXECUTE FUNCTION set_row_updated_at();

-- 3. AI Training & POV Capture Batches (Payout & Margin Ledger)
CREATE TABLE IF NOT EXISTS capture_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code VARCHAR(40) NOT NULL UNIQUE,
  hub_id UUID NOT NULL REFERENCES beauty_hubs(id) ON DELETE RESTRICT,
  vendor_name VARCHAR(160) NOT NULL,
  task_type VARCHAR(120) NOT NULL,
  recorded_hours NUMERIC(8, 2) NOT NULL CHECK (recorded_hours >= 0),
  approved_hours NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (approved_hours >= 0),
  face_blur_verified BOOLEAN NOT NULL DEFAULT FALSE,
  worker_rate_inr NUMERIC(10, 2) NOT NULL DEFAULT 250.00 CHECK (worker_rate_inr >= 0),
  vendor_rate_inr NUMERIC(10, 2) NOT NULL DEFAULT 400.00 CHECK (vendor_rate_inr >= 0),
  worker_payout_inr NUMERIC(12, 2) GENERATED ALWAYS AS (approved_hours * worker_rate_inr) STORED,
  net_margin_inr NUMERIC(12, 2) GENERATED ALWAYS AS (approved_hours * (vendor_rate_inr - worker_rate_inr)) STORED,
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

-- Idempotent column upgrades for older deployments
ALTER TABLE capture_batches ADD COLUMN IF NOT EXISTS vendor_name VARCHAR(160) NOT NULL DEFAULT 'Unknown Vendor';
ALTER TABLE capture_batches ADD COLUMN IF NOT EXISTS worker_rate_inr NUMERIC(10, 2) NOT NULL DEFAULT 250.00;
ALTER TABLE capture_batches ADD COLUMN IF NOT EXISTS vendor_rate_inr NUMERIC(10, 2) NOT NULL DEFAULT 400.00;
ALTER TABLE capture_batches ADD COLUMN IF NOT EXISTS qa_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_capture_batches_hub_id ON capture_batches(hub_id);
CREATE INDEX IF NOT EXISTS idx_capture_batches_status ON capture_batches(status);

DROP TRIGGER IF EXISTS trg_capture_batches_updated_at ON capture_batches;
CREATE TRIGGER trg_capture_batches_updated_at
  BEFORE UPDATE ON capture_batches
  FOR EACH ROW
  EXECUTE FUNCTION set_row_updated_at();

-- 4. Immutable DPDP Act 2023 / Rules 2025 Consent Receipts (Append-Only Ledger)
-- Notice: No updated_at column; revocations are appended as new rows with action = 'revoke'.
CREATE TABLE IF NOT EXISTS consent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_code VARCHAR(40) NOT NULL UNIQUE,
  hub_id UUID REFERENCES beauty_hubs(id) ON DELETE RESTRICT,
  hub_code VARCHAR(32) NOT NULL,
  action VARCHAR(16) NOT NULL CHECK (action IN ('grant', 'revoke')),
  original_receipt_code VARCHAR(40),
  language VARCHAR(4) NOT NULL CHECK (language IN ('en', 'hi')),
  role VARCHAR(24) NOT NULL CHECK (role IN ('staff', 'customer', 'bystander')),
  purpose VARCHAR(24) NOT NULL CHECK (purpose IN ('pov_data', 'tryon_demo', 'workshop')),
  notice_version VARCHAR(32) NOT NULL DEFAULT 'v1.0-DPDP',
  explicit_consent BOOLEAN NOT NULL DEFAULT FALSE,
  full_name VARCHAR(120),
  session_ref_hash VARCHAR(64),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_grant_requires_explicit_consent
    CHECK (action <> 'grant' OR explicit_consent = TRUE)
);

-- Idempotent column upgrades for older deployments
ALTER TABLE consent_logs ADD COLUMN IF NOT EXISTS action VARCHAR(16) NOT NULL DEFAULT 'grant';
ALTER TABLE consent_logs ADD COLUMN IF NOT EXISTS original_receipt_code VARCHAR(40);
ALTER TABLE consent_logs ADD COLUMN IF NOT EXISTS full_name VARCHAR(120);
ALTER TABLE consent_logs ADD COLUMN IF NOT EXISTS session_ref_hash VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_consent_logs_hub_code ON consent_logs(hub_code);
CREATE INDEX IF NOT EXISTS idx_consent_logs_action ON consent_logs(action);
CREATE INDEX IF NOT EXISTS idx_consent_logs_recorded_at ON consent_logs(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_consent_logs_original_receipt ON consent_logs(original_receipt_code)
  WHERE original_receipt_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_consent_logs_session_ref_hash ON consent_logs(session_ref_hash)
  WHERE session_ref_hash IS NOT NULL;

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
