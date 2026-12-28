-- =====================================================================
-- Mariyam Maquillage - Production Commerce, Customer & Audit Schema
-- Migration: 002_commerce_schema.sql
-- Target: PostgreSQL 14+ (Neon / Supabase / Cloud SQL / Self-Hosted)
-- Idempotent: Safe to re-run on a fresh or existing database.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION set_row_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Customer & Admin Accounts
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(24),
  role VARCHAR(32) NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'superadmin', 'catalog_manager', 'order_manager', 'support_agent')),
  reward_points INTEGER NOT NULL DEFAULT 0 CHECK (reward_points >= 0),
  loyalty_tier VARCHAR(16) NOT NULL DEFAULT 'Glow'
    CHECK (loyalty_tier IN ('Glow', 'Luxe', 'Elite')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

CREATE TABLE IF NOT EXISTS user_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(24) NOT NULL,
  address_line1 VARCHAR(240) NOT NULL,
  address_line2 VARCHAR(240),
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  postal_code VARCHAR(16) NOT NULL,
  country VARCHAR(60) NOT NULL DEFAULT 'India',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_addresses_user_id ON user_addresses(user_id);

-- 2. Beauty Profiles & Routine Builder
CREATE TABLE IF NOT EXISTS beauty_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  skin_type VARCHAR(40),
  skin_tone VARCHAR(40),
  undertone VARCHAR(40),
  concerns JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_style VARCHAR(60),
  budget_range VARCHAR(60),
  profile_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS routine_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  time_of_day VARCHAR(16) NOT NULL CHECK (time_of_day IN ('AM', 'PM', 'BOTH')),
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_routine_plans_user_id ON routine_plans(user_id);

-- 3. Product Catalogue & Multi-Warehouse Inventory
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(120) PRIMARY KEY,
  sku VARCHAR(80) NOT NULL UNIQUE,
  slug VARCHAR(180) NOT NULL,
  catalog_source VARCHAR(16) NOT NULL DEFAULT 'main'
    CHECK (catalog_source IN ('main', 'bpc', 'lilium')),
  name VARCHAR(240) NOT NULL,
  brand VARCHAR(120) NOT NULL,
  department VARCHAR(64) NOT NULL,
  subcategory VARCHAR(80),
  price_inr NUMERIC(12, 2) NOT NULL CHECK (price_inr >= 0),
  b2b_price_inr NUMERIC(12, 2) CHECK (b2b_price_inr IS NULL OR b2b_price_inr >= 0),
  mrp_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (mrp_inr >= 0),
  stock_count INTEGER NOT NULL DEFAULT 0 CHECK (stock_count >= 0),
  stock_known BOOLEAN NOT NULL DEFAULT TRUE,
  in_stock BOOLEAN NOT NULL DEFAULT FALSE,
  publish_status VARCHAR(24) NOT NULL DEFAULT 'Published'
    CHECK (publish_status IN ('Draft', 'Published', 'Archived')),
  catalog_audit_status VARCHAR(48),
  variant_verification_status VARCHAR(48),
  image_rights_status VARCHAR(48),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_published_bpc_has_price_and_mrp
    CHECK (catalog_source <> 'bpc' OR publish_status <> 'Published' OR (price_inr > 0 AND mrp_inr > 0 AND stock_known = TRUE))
);
CREATE INDEX IF NOT EXISTS idx_products_source_status ON products(catalog_source, publish_status);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand);
CREATE INDEX IF NOT EXISTS idx_products_department ON products(department);

CREATE TABLE IF NOT EXISTS warehouse_inventory (
  product_id VARCHAR(120) PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  sku VARCHAR(80) NOT NULL,
  central INTEGER NOT NULL DEFAULT 0 CHECK (central >= 0),
  bengaluru INTEGER NOT NULL DEFAULT 0 CHECK (bengaluru >= 0),
  bhopal INTEGER NOT NULL DEFAULT 0 CHECK (bhopal >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 15 CHECK (low_stock_threshold >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Shopping Carts & Wishlists
CREATE TABLE IF NOT EXISTS cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id VARCHAR(120) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  shade_id VARCHAR(80) NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id, shade_id)
);

CREATE TABLE IF NOT EXISTS wishlist_items (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id VARCHAR(120) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, product_id)
);

-- 5. Orders, Line Items, Payments & Returns
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(40) NOT NULL UNIQUE,
  idempotency_key VARCHAR(128) UNIQUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Pending Payment'
    CHECK (status IN ('Pending Payment', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Refunded')),
  payment_method VARCHAR(40) NOT NULL,
  payment_status VARCHAR(32) NOT NULL DEFAULT 'Pending'
    CHECK (payment_status IN ('Pending', 'Pending COD', 'Paid', 'Failed', 'Refunded')),
  subtotal_inr NUMERIC(12, 2) NOT NULL CHECK (subtotal_inr >= 0),
  shipping_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shipping_inr >= 0),
  discount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_inr >= 0),
  tax_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_inr >= 0),
  total_inr NUMERIC(12, 2) NOT NULL CHECK (total_inr >= 0),
  promo_code VARCHAR(40),
  city VARCHAR(100) NOT NULL,
  pincode VARCHAR(16) NOT NULL,
  courier_name VARCHAR(120),
  tracking_number VARCHAR(64),
  estimated_delivery VARCHAR(80),
  shipping_address JSONB NOT NULL,
  tracking_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  product_id VARCHAR(120) NOT NULL,
  sku VARCHAR(80) NOT NULL,
  product_name VARCHAR(240) NOT NULL,
  brand VARCHAR(120) NOT NULL,
  selected_shade VARCHAR(120),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_inr NUMERIC(12, 2) NOT NULL CHECK (unit_price_inr >= 0),
  mrp_inr NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (mrp_inr >= 0),
  line_total_inr NUMERIC(12, 2) NOT NULL CHECK (line_total_inr >= 0),
  catalog_source VARCHAR(16) NOT NULL DEFAULT 'main'
);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);

CREATE TABLE IF NOT EXISTS payment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  gateway VARCHAR(40) NOT NULL,
  gateway_order_id VARCHAR(120),
  gateway_payment_id VARCHAR(120),
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_sandbox BOOLEAN NOT NULL DEFAULT FALSE,
  amount_inr NUMERIC(12, 2) NOT NULL CHECK (amount_inr >= 0),
  status VARCHAR(24) NOT NULL CHECK (status IN ('created', 'verified', 'failed', 'refunded')),
  raw_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_records_order_id ON payment_records(order_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_records_gateway_payment_id
  ON payment_records(gateway_payment_id) WHERE gateway_payment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS returns_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'rejected', 'refunded')),
  refund_amount_inr NUMERIC(12, 2) CHECK (refund_amount_inr IS NULL OR refund_amount_inr >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Reviews, Loyalty Ledger & Admin Audit Logs
CREATE TABLE IF NOT EXISTS product_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id VARCHAR(120) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  author_name VARCHAR(120) NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title VARCHAR(160),
  comment TEXT NOT NULL,
  skin_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_product_reviews_product_id ON product_reviews(product_id);

CREATE TABLE IF NOT EXISTS loyalty_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  points_delta INTEGER NOT NULL,
  reason VARCHAR(200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_user_id ON loyalty_ledger(user_id);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor VARCHAR(160) NOT NULL,
  role VARCHAR(32) NOT NULL,
  action VARCHAR(64) NOT NULL,
  entity VARCHAR(64) NOT NULL,
  entity_id VARCHAR(120) NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON admin_audit_logs(created_at DESC);

-- Triggers for updated_at
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'user_addresses', 'beauty_profiles', 'routine_plans',
    'products', 'warehouse_inventory', 'cart_items', 'orders', 'returns_refunds'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();',
      t, t
    );
  END LOOP;
END $$;
