import crypto from 'node:crypto';
import { PoolClient } from 'pg';
import { dbQuery, withTransaction } from './db.js';
import { MASTER_PRODUCTS_CATALOG } from '../data/catalogData.js';
import { BEAUTY_PERSONAL_CARE_CATALOG } from '../data/beautyPersonalCareData.js';
import { Order, Product, ShippingAddress } from '../types/index.js';

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

const DUMMY_SALT_HEX = '0123456789abcdef0123456789abcdef';
const DUMMY_HASH_HEX = crypto.scryptSync('timing-equalizer-placeholder-secret', DUMMY_SALT_HEX, 64).toString('hex');

export interface DbUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: 'customer' | 'superadmin' | 'catalog_manager' | 'order_manager' | 'support_agent';
  rewardPoints: number;
  loyaltyTier: 'Glow' | 'Luxe' | 'Elite';
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

function mapDbUser(row: Record<string, unknown>): DbUser {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    phone: row.phone ? String(row.phone) : null,
    role: row.role as DbUser['role'],
    rewardPoints: Number(row.reward_points || 0),
    loyaltyTier: (row.loyalty_tier || 'Glow') as DbUser['loyaltyTier'],
    emailVerified: Boolean(row.email_verified),
    createdAt: new Date(String(row.created_at)).toISOString(),
    lastLoginAt: row.last_login_at ? new Date(String(row.last_login_at)).toISOString() : null,
  };
}

// ==========================================
// SEEDING (explicit, authorized, idempotent — never overwrites user edits)
// ==========================================
const SEED_LOCK_NS = 1296917313; // 'MMIG'
const SEED_LOCK_ID = 2;

export interface SeedCatalogOptions {
  /** Must be explicitly true; prevents accidental automatic seeding from HTTP routes or scripts. */
  authorized?: boolean;
  /** Defaults to false: a non-empty (partially populated) products table is NEVER treated as empty. */
  allowPartialInsert?: boolean;
}

export interface SeedCatalogResult {
  productsSeeded: number;
  skipped: boolean;
  reason?: 'explicit_authorization_required' | 'catalog_not_empty';
  existingCount?: number;
}

export async function seedCatalogIfEmpty(options: SeedCatalogOptions = {}): Promise<SeedCatalogResult> {
  if (options.authorized !== true) {
    return {
      productsSeeded: 0,
      skipped: true,
      reason: 'explicit_authorization_required',
    };
  }

  let productsSeeded = 0;
  let skipped = false;
  let reason: SeedCatalogResult['reason'];
  let existingCount = 0;

  await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [SEED_LOCK_NS, SEED_LOCK_ID]);

    const existingCountRes = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM products`);
    existingCount = Number(existingCountRes.rows[0]?.cnt || 0);
    if (existingCount > 0 && options.allowPartialInsert !== true) {
      skipped = true;
      reason = 'catalog_not_empty';
      return;
    }

    const insertProduct = async (p: Product, source: 'main' | 'bpc') => {
      const isQuarantined = p.catalogAuditStatus === 'Quarantined Synthetic';
      const price = source === 'bpc' ? (p.b2cPrice ?? p.price) : p.price;
      const mrp = p.mrp ?? 0;
      const publishStatus =
        source === 'bpc' || isQuarantined ? 'Draft' : p.publishStatus || 'Published';
      const stockKnown = source === 'bpc' ? Boolean(p.stockKnown) : !isQuarantined;
      const safeStockCount = isQuarantined ? 0 : Math.max(0, Math.floor(Number(p.stockCount || 0)));
      const inStock = source === 'bpc' || isQuarantined ? false : Boolean(p.inStock) && safeStockCount > 0;
      const res = await client.query(
        `INSERT INTO products (
          id, sku, slug, catalog_source, name, brand, department, subcategory,
          price_inr, b2b_price_inr, mrp_inr, stock_count, stock_known, in_stock,
          publish_status, catalog_audit_status, variant_verification_status,
          image_rights_status, metadata
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb)
        ON CONFLICT DO NOTHING`,
        [
          p.id,
          p.sku,
          p.slug || p.sku.toLowerCase(),
          source,
          p.name,
          p.brand,
          p.department || 'Makeup',
          p.subcategory || null,
          Number.isFinite(Number(price)) ? Number(price) : 0,
          p.b2bPrice !== undefined && Number.isFinite(Number(p.b2bPrice)) ? Number(p.b2bPrice) : null,
          Number.isFinite(Number(mrp)) ? Number(mrp) : 0,
          safeStockCount,
          stockKnown,
          inStock,
          publishStatus,
          p.catalogAuditStatus || null,
          p.variantVerificationStatus || null,
          p.imageRightsStatus || null,
          JSON.stringify({ images: p.images || [], shades: p.shades || [] }),
        ]
      );
      if ((res.rowCount || 0) > 0) {
        productsSeeded++;
        const central = Math.round(safeStockCount * 0.6);
        const bengaluru = Math.round(safeStockCount * 0.25);
        const bhopal = Math.max(0, safeStockCount - central - bengaluru);
        await client.query(
          `INSERT INTO warehouse_inventory (product_id, sku, central, bengaluru, bhopal, low_stock_threshold)
           VALUES ($1,$2,$3,$4,$5,15)
           ON CONFLICT DO NOTHING`,
          [p.id, p.sku, central, bengaluru, bhopal]
        );
      }
    };

    for (const p of MASTER_PRODUCTS_CATALOG) {
      await insertProduct(p, 'main');
    }
    for (const p of BEAUTY_PERSONAL_CARE_CATALOG) {
      await insertProduct(p, 'bpc');
    }
  });

  return { productsSeeded, skipped, reason, existingCount };
}

// ==========================================
// CUSTOMER ACCOUNTS & SESSIONS
// ==========================================
export async function registerUserInDb(input: {
  email: string;
  password: string;
  name: string;
  phone?: string;
}): Promise<{ ok: true; user: DbUser; sessionToken: string } | { ok: false; status: number; error: string }> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const phone = input.phone ? input.phone.trim().slice(0, 24) : null;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, status: 400, error: 'Enter a valid email address.' };
  }
  if (name.length < 2 || name.length > 120) {
    return { ok: false, status: 400, error: 'Name must be between 2 and 120 characters.' };
  }
  if (input.password.length < 8) {
    return { ok: false, status: 400, error: 'Password must be at least 8 characters.' };
  }

  const saltHex = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(input.password, saltHex);

  try {
    return await withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO users (email, password_hash, password_salt, name, phone, role, reward_points, loyalty_tier, email_verified)
         VALUES ($1,$2,$3,$4,$5,'customer',100,'Glow',FALSE)
         RETURNING id, email, name, phone, role, reward_points, loyalty_tier, email_verified, created_at, last_login_at`,
        [email, passwordHash, saltHex, name, phone]
      );
      const user = mapDbUser(res.rows[0]);
      await client.query(
        `INSERT INTO loyalty_ledger (user_id, points_delta, reason) VALUES ($1, 100, 'Welcome bonus')`,
        [user.id]
      );
      const sessionToken = await createSessionWithClient(client, user.id);
      return { ok: true as const, user, sessionToken };
    });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === '23505') {
      return { ok: false, status: 409, error: 'An account with this email already exists.' };
    }
    throw err;
  }
}

async function createSessionWithClient(client: PoolClient, userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await client.query(`DELETE FROM user_sessions WHERE user_id = $1 AND expires_at <= NOW()`, [userId]);
  await client.query(
    `INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES ($1,$2,$3)`,
    [userId, tokenHash, expiresAt]
  );
  return token;
}

export async function loginUserInDb(input: {
  email: string;
  password: string;
}): Promise<{ ok: true; user: DbUser; sessionToken: string } | { ok: false; status: number; error: string }> {
  const email = input.email.trim().toLowerCase();
  const res = await dbQuery(
    `SELECT id, email, name, phone, role, reward_points, loyalty_tier, email_verified, created_at, last_login_at, password_hash, password_salt
     FROM users WHERE email = $1`,
    [email]
  );
  if (res.rows.length === 0) {
    // Equalize scrypt work on unknown email to mitigate timing-based account enumeration
    const dummyCandidate = Buffer.from(hashPassword(input.password, DUMMY_SALT_HEX), 'hex');
    const dummyExpected = Buffer.from(DUMMY_HASH_HEX, 'hex');
    crypto.timingSafeEqual(dummyCandidate, dummyExpected);
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }
  const row = res.rows[0];
  const candidate = Buffer.from(hashPassword(input.password, String(row.password_salt)), 'hex');
  const expected = Buffer.from(String(row.password_hash), 'hex');
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }
  const sessionToken = await withTransaction(async (client) => {
    await client.query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [row.id]);
    return createSessionWithClient(client, String(row.id));
  });
  const user = mapDbUser({ ...row, last_login_at: new Date().toISOString() });
  return { ok: true, user, sessionToken };
}

export async function getUserBySessionToken(token: string): Promise<DbUser | null> {
  if (!token || token.length < 16) return null;
  const res = await dbQuery(
    `SELECT u.id, u.email, u.name, u.phone, u.role, u.reward_points, u.loyalty_tier, u.email_verified, u.created_at, u.last_login_at
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
    [hashToken(token)]
  );
  return res.rows.length > 0 ? mapDbUser(res.rows[0]) : null;
}

export async function revokeSessionInDb(token: string): Promise<void> {
  if (!token) return;
  await dbQuery(`DELETE FROM user_sessions WHERE token_hash = $1`, [hashToken(token)]);
}

export async function updateUserProfileInDb(
  userId: string,
  updates: { name?: string; phone?: string | null }
): Promise<{ ok: true; user: DbUser } | { ok: false; status: number; error: string }> {
  const name = typeof updates.name === 'string' ? updates.name.trim() : undefined;
  if (name !== undefined && (name.length < 2 || name.length > 120)) {
    return { ok: false, status: 400, error: 'Name must be between 2 and 120 characters.' };
  }
  const phone = updates.phone === null ? null : typeof updates.phone === 'string' ? updates.phone.trim().slice(0, 24) : undefined;
  if (phone !== undefined && phone !== null && phone.length > 0) {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      return { ok: false, status: 400, error: 'Enter a valid 10-digit Indian phone number.' };
    }
  }
  const res = await dbQuery(
    `UPDATE users
     SET name = COALESCE($2, name),
         phone = CASE WHEN $3::boolean THEN $4 ELSE phone END
     WHERE id = $1
     RETURNING id, email, name, phone, role, reward_points, loyalty_tier, email_verified, created_at, last_login_at`,
    [userId, name ?? null, phone !== undefined, phone || null]
  );
  if (res.rows.length === 0) {
    return { ok: false, status: 404, error: 'Account not found.' };
  }
  return { ok: true, user: mapDbUser(res.rows[0]) };
}

export async function changePasswordInDb(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true; sessionToken: string } | { ok: false; status: number; error: string }> {
  if (input.newPassword.length < 8) {
    return { ok: false, status: 400, error: 'New password must be at least 8 characters.' };
  }
  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT password_hash, password_salt FROM users WHERE id = $1 FOR UPDATE`,
      [input.userId]
    );
    if (res.rows.length === 0) {
      return { ok: false as const, status: 404, error: 'Account not found.' };
    }
    const row = res.rows[0];
    const candidate = Buffer.from(hashPassword(input.currentPassword, String(row.password_salt)), 'hex');
    const expected = Buffer.from(String(row.password_hash), 'hex');
    if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
      return { ok: false as const, status: 401, error: 'Current password is incorrect.' };
    }
    const newSalt = crypto.randomBytes(16).toString('hex');
    const newHash = hashPassword(input.newPassword, newSalt);
    await client.query(`UPDATE users SET password_hash = $2, password_salt = $3 WHERE id = $1`, [input.userId, newHash, newSalt]);
    await client.query(`DELETE FROM user_sessions WHERE user_id = $1`, [input.userId]);
    const sessionToken = await createSessionWithClient(client, input.userId);
    return { ok: true as const, sessionToken };
  });
}

export async function createPasswordResetTokenInDb(emailInput: string): Promise<{ created: boolean }> {
  const email = emailInput.trim().toLowerCase();
  const userRes = await dbQuery<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [email]);
  if (userRes.rows.length === 0) {
    return { created: false };
  }
  const userId = String(userRes.rows[0].id);
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await withTransaction(async (client) => {
    await client.query(`DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL`, [userId]);
    await client.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)`,
      [userId, tokenHash, expiresAt]
    );
  });
  return { created: true };
}

export async function consumePasswordResetTokenInDb(input: {
  token: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!input.token || input.token.length < 16) {
    return { ok: false, status: 400, error: 'Invalid or expired reset token.' };
  }
  if (input.newPassword.length < 8) {
    return { ok: false, status: 400, error: 'Password must be at least 8 characters.' };
  }
  const tokenHash = hashToken(input.token);
  return withTransaction(async (client) => {
    const res = await client.query<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM password_reset_tokens
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [tokenHash]
    );
    if (res.rows.length === 0) {
      return { ok: false as const, status: 400, error: 'Invalid or expired reset token.' };
    }
    const { id: tokenId, user_id: userId } = res.rows[0];
    const newSalt = crypto.randomBytes(16).toString('hex');
    const newHash = hashPassword(input.newPassword, newSalt);
    await client.query(`UPDATE users SET password_hash = $2, password_salt = $3 WHERE id = $1`, [userId, newHash, newSalt]);
    await client.query(`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1`, [tokenId]);
    await client.query(`DELETE FROM user_sessions WHERE user_id = $1`, [userId]);
    return { ok: true as const };
  });
}

export async function createEmailVerificationTokenInDb(userId: string): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await withTransaction(async (client) => {
    await client.query(`DELETE FROM email_verification_tokens WHERE user_id = $1 AND used_at IS NULL`, [userId]);
    await client.query(
      `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)`,
      [userId, tokenHash, expiresAt]
    );
  });
}

export async function consumeEmailVerificationTokenInDb(token: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!token || token.length < 16) {
    return { ok: false, status: 400, error: 'Invalid or expired verification token.' };
  }
  const tokenHash = hashToken(token);
  return withTransaction(async (client) => {
    const res = await client.query<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM email_verification_tokens
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [tokenHash]
    );
    if (res.rows.length === 0) {
      return { ok: false as const, status: 400, error: 'Invalid or expired verification token.' };
    }
    const { id: tokenId, user_id: userId } = res.rows[0];
    await client.query(`UPDATE users SET email_verified = TRUE, email_verified_at = NOW() WHERE id = $1`, [userId]);
    await client.query(`UPDATE email_verification_tokens SET used_at = NOW() WHERE id = $1`, [tokenId]);
    return { ok: true as const };
  });
}

// ==========================================
// CUSTOMER ADDRESSES, CART, WISHLIST & BEAUTY PROFILE
// (Strictly scoped to authenticated user_id)
// ==========================================
export async function listUserAddressesFromDb(userId: string): Promise<Array<Record<string, unknown>>> {
  const res = await dbQuery(
    `SELECT id, full_name, phone, address_line1, address_line2, city, state, postal_code, country, is_default, created_at, updated_at
     FROM user_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return res.rows;
}

export async function createUserAddressInDb(
  userId: string,
  addr: ShippingAddress & { isDefault?: boolean }
): Promise<Record<string, unknown>> {
  return withTransaction(async (client) => {
    if (addr.isDefault) {
      await client.query(`UPDATE user_addresses SET is_default = FALSE WHERE user_id = $1`, [userId]);
    }
    const res = await client.query(
      `INSERT INTO user_addresses (user_id, full_name, phone, address_line1, address_line2, city, state, postal_code, country, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id, full_name, phone, address_line1, address_line2, city, state, postal_code, country, is_default, created_at, updated_at`,
      [
        userId,
        addr.fullName,
        addr.phone,
        addr.addressLine1,
        addr.addressLine2 || null,
        addr.city,
        addr.state,
        addr.postalCode,
        addr.country || 'India',
        Boolean(addr.isDefault),
      ]
    );
    return res.rows[0];
  });
}

export async function updateUserAddressInDb(
  userId: string,
  addressId: string,
  addr: ShippingAddress & { isDefault?: boolean }
): Promise<Record<string, unknown> | null> {
  return withTransaction(async (client) => {
    if (addr.isDefault) {
      await client.query(`UPDATE user_addresses SET is_default = FALSE WHERE user_id = $1`, [userId]);
    }
    const res = await client.query(
      `UPDATE user_addresses
       SET full_name = $3, phone = $4, address_line1 = $5, address_line2 = $6,
           city = $7, state = $8, postal_code = $9, country = $10, is_default = $11
       WHERE id = $1 AND user_id = $2
       RETURNING id, full_name, phone, address_line1, address_line2, city, state, postal_code, country, is_default, created_at, updated_at`,
      [
        addressId,
        userId,
        addr.fullName,
        addr.phone,
        addr.addressLine1,
        addr.addressLine2 || null,
        addr.city,
        addr.state,
        addr.postalCode,
        addr.country || 'India',
        Boolean(addr.isDefault),
      ]
    );
    return res.rows[0] || null;
  });
}

export async function deleteUserAddressInDb(userId: string, addressId: string): Promise<boolean> {
  const res = await dbQuery(`DELETE FROM user_addresses WHERE id = $1 AND user_id = $2`, [addressId, userId]);
  return (res.rowCount || 0) > 0;
}

export async function getUserCartFromDb(userId: string): Promise<Array<Record<string, unknown>>> {
  const res = await dbQuery(
    `SELECT c.product_id, c.shade_id, c.quantity, p.sku, p.name, p.brand, p.price_inr, p.mrp_inr, p.stock_count, p.in_stock, p.publish_status
     FROM cart_items c
     JOIN products p ON p.id = c.product_id
     WHERE c.user_id = $1
     ORDER BY c.updated_at DESC`,
    [userId]
  );
  return res.rows;
}

export async function replaceUserCartInDb(
  userId: string,
  items: Array<{ productId: string; shadeId?: string; quantity: number }>
): Promise<{ ok: true; count: number } | { ok: false; status: number; error: string }> {
  return withTransaction(async (client) => {
    await client.query(`DELETE FROM cart_items WHERE user_id = $1`, [userId]);
    let saved = 0;
    for (const item of items.slice(0, 50)) {
      const qty = Math.floor(Number(item.quantity));
      if (!item.productId || !Number.isInteger(qty) || qty < 1 || qty > 50) continue;
      const prodRes = await client.query(
        `SELECT id, catalog_source, publish_status, catalog_audit_status, price_inr FROM products WHERE id = $1`,
        [item.productId]
      );
      if (prodRes.rows.length === 0) continue;
      const p = prodRes.rows[0];
      if (p.catalog_audit_status === 'Quarantined Synthetic') continue;
      if (p.catalog_source === 'bpc' && p.publish_status !== 'Published') continue;
      if (Number(p.price_inr) <= 0) continue;
      await client.query(
        `INSERT INTO cart_items (user_id, product_id, shade_id, quantity)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (user_id, product_id, shade_id) DO UPDATE SET quantity = LEAST(50, EXCLUDED.quantity)`,
        [userId, String(p.id), (item.shadeId || '').trim().slice(0, 80), qty]
      );
      saved++;
    }
    return { ok: true as const, count: saved };
  });
}

export async function listUserWishlistFromDb(userId: string): Promise<string[]> {
  const res = await dbQuery<{ product_id: string }>(
    `SELECT product_id FROM wishlist_items WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId]
  );
  return res.rows.map((r) => String(r.product_id));
}

export async function addUserWishlistItemInDb(userId: string, productId: string): Promise<boolean> {
  const p = await dbQuery(
    `SELECT id FROM products WHERE id = $1 AND COALESCE(catalog_audit_status, '') <> 'Quarantined Synthetic'`,
    [productId]
  );
  if (p.rows.length === 0) return false;
  await dbQuery(
    `INSERT INTO wishlist_items (user_id, product_id) VALUES ($1,$2) ON CONFLICT (user_id, product_id) DO NOTHING`,
    [userId, productId]
  );
  return true;
}

export async function removeUserWishlistItemInDb(userId: string, productId: string): Promise<void> {
  await dbQuery(`DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2`, [userId, productId]);
}

export async function getBeautyProfileFromDb(userId: string): Promise<Record<string, unknown> | null> {
  const res = await dbQuery(
    `SELECT skin_type, skin_tone, undertone, concerns, preferred_style, budget_range, profile_json, updated_at
     FROM beauty_profiles WHERE user_id = $1`,
    [userId]
  );
  return res.rows[0] || null;
}

export async function upsertBeautyProfileInDb(userId: string, profile: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await dbQuery(
    `INSERT INTO beauty_profiles (user_id, skin_type, skin_tone, undertone, concerns, preferred_style, budget_range, profile_json)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8::jsonb)
     ON CONFLICT (user_id) DO UPDATE SET
       skin_type = EXCLUDED.skin_type,
       skin_tone = EXCLUDED.skin_tone,
       undertone = EXCLUDED.undertone,
       concerns = EXCLUDED.concerns,
       preferred_style = EXCLUDED.preferred_style,
       budget_range = EXCLUDED.budget_range,
       profile_json = EXCLUDED.profile_json
     RETURNING skin_type, skin_tone, undertone, concerns, preferred_style, budget_range, profile_json, updated_at`,
    [
      userId,
      typeof profile.skinType === 'string' ? profile.skinType.slice(0, 40) : null,
      typeof profile.skinTone === 'string' ? profile.skinTone.slice(0, 40) : null,
      typeof profile.undertone === 'string' ? profile.undertone.slice(0, 40) : null,
      JSON.stringify(Array.isArray(profile.concerns) ? profile.concerns.slice(0, 20) : []),
      typeof profile.preferredStyle === 'string' ? profile.preferredStyle.slice(0, 60) : null,
      typeof profile.budgetRange === 'string' ? profile.budgetRange.slice(0, 60) : null,
      JSON.stringify(profile),
    ]
  );
  return res.rows[0];
}

// ==========================================
// TRANSACTIONAL IDEMPOTENT ORDER CREATION
// WITH CONCURRENT STOCK LOCKING (SELECT ... FOR UPDATE)
// ==========================================
export interface DbOrderInput {
  userId?: string | null;
  idempotencyKey?: string;
  items: Array<{ productId: string; quantity: number; shadeId?: string }>;
  shippingAddress: ShippingAddress;
  paymentMethod: Order['paymentMethod'];
  promoCode?: string;
  subtotal: number;
  shipping: number;
  discount: number;
  tax: number;
  total: number;
  city: string;
  pincode: string;
  courierName: string;
  estimatedDelivery: string;
}

export async function createOrderInDbTransactional(input: DbOrderInput): Promise<
  | { ok: true; duplicate: boolean; orderId: string; orderNumber: string; total: number; status: string; paymentStatus: string }
  | { ok: false; status: number; error: string }
> {
  const idemKey = input.idempotencyKey?.trim().slice(0, 128) || null;

  try {
    return await withTransaction(async (client) => {
      if (idemKey) {
        const existing = await client.query(
          `SELECT id, order_number, total_inr, status, payment_status FROM orders WHERE idempotency_key = $1`,
          [idemKey]
        );
        if (existing.rows.length > 0) {
          const row = existing.rows[0];
          return {
            ok: true as const,
            duplicate: true,
            orderId: String(row.id),
            orderNumber: String(row.order_number),
            total: Number(row.total_inr),
            status: String(row.status),
            paymentStatus: String(row.payment_status),
          };
        }
      }

      // Aggregate quantities by productId in sorted order to avoid deadlocks across concurrent transactions
      const qtyMap = new Map<string, number>();
      for (const item of input.items) {
        qtyMap.set(item.productId, (qtyMap.get(item.productId) || 0) + item.quantity);
      }
      const sortedIds = Array.from(qtyMap.keys()).sort();

      const productSnapshots = new Map<string, Record<string, unknown>>();
      for (const productId of sortedIds) {
        const needed = qtyMap.get(productId)!;
        const locked = await client.query(
          `SELECT id, sku, name, brand, catalog_source, price_inr, mrp_inr, stock_count, stock_known,
                  in_stock, publish_status, catalog_audit_status
           FROM products WHERE id = $1 FOR UPDATE`,
          [productId]
        );
        if (locked.rows.length === 0) {
          return { ok: false as const, status: 400, error: `Product "${productId}" not found.` };
        }
        const p = locked.rows[0];
        if (p.catalog_audit_status === 'Quarantined Synthetic') {
          return { ok: false as const, status: 400, error: `Product "${p.name}" is quarantined and cannot be ordered.` };
        }
        if (p.publish_status !== 'Published') {
          return { ok: false as const, status: 400, error: `Product "${p.name}" is unpublished and cannot be ordered.` };
        }
        const lockedPrice = Number(p.price_inr);
        const lockedMrp = Number(p.mrp_inr || 0);
        if (!Number.isFinite(lockedPrice) || lockedPrice <= 0) {
          return { ok: false as const, status: 400, error: `Product "${p.name}" does not have a verified selling price.` };
        }
        if (lockedMrp > 0 && lockedPrice > lockedMrp) {
          return { ok: false as const, status: 400, error: `Product "${p.name}" selling price exceeds verified MRP.` };
        }
        const available = Number(p.stock_count || 0);
        if (!p.in_stock || available < needed) {
          return {
            ok: false as const,
            status: 409,
            error: `Insufficient stock for "${p.name}" (available: ${available}, requested: ${needed}).`,
          };
        }
        productSnapshots.set(productId, p);
      }

      // Authoritative subtotal recomputed strictly from locked DB rows
      let lockedSubtotal = 0;
      for (const item of input.items) {
        const p = productSnapshots.get(item.productId)!;
        lockedSubtotal += Number(p.price_inr) * item.quantity;
      }
      const safeDiscount = Math.min(Math.max(0, input.discount), lockedSubtotal);
      const safeShipping = Math.max(0, Number.isFinite(input.shipping) ? input.shipping : 0);
      const lockedTotal = Math.max(0, lockedSubtotal - safeDiscount + safeShipping);
      const lockedTax = Math.round((lockedSubtotal * 18) / 118);

      // Decrement product & central warehouse stock atomically inside the same transaction
      for (const productId of sortedIds) {
        const needed = qtyMap.get(productId)!;
        await client.query(
          `UPDATE products
           SET stock_count = stock_count - $2,
               in_stock = (stock_count - $2) > 0
           WHERE id = $1`,
          [productId, needed]
        );
        await client.query(
          `UPDATE warehouse_inventory
           SET central = GREATEST(0, central - $2)
           WHERE product_id = $1`,
          [productId, needed]
        );
      }

      const isCOD = input.paymentMethod === 'Cash on Delivery';
      // COD orders are never marked prepaid ('Paid'). Online orders remain 'Pending Payment' until server signature verify.
      const initialStatus = isCOD ? 'Confirmed' : 'Pending Payment';
      const initialPaymentStatus = isCOD ? 'Pending COD' : 'Pending';
      const orderNumber = `MM-IN-${crypto.randomInt(100000, 1000000)}`;
      const trackingNumber = `TRK-${crypto.randomInt(10000000, 100000000)}IN`;

      const trackingSteps = [
        {
          title: isCOD ? 'Awaiting COD Confirmation & Collection' : 'Awaiting Payment Verification',
          date: 'Just now',
          completed: isCOD,
          description: isCOD
            ? 'Cash on Delivery order recorded. Not prepaid — payable upon delivery.'
            : 'Stock reserved while awaiting server payment signature verification.',
        },
        {
          title: 'Fulfillment Processing',
          date: 'Scheduled',
          completed: false,
          description: `Reserved from warehouse for ${input.city} (${input.pincode}).`,
        },
      ];

      const inserted = await client.query(
        `INSERT INTO orders (
          order_number, idempotency_key, user_id, status, payment_method, payment_status,
          subtotal_inr, shipping_inr, discount_inr, tax_inr, total_inr, promo_code,
          city, pincode, courier_name, tracking_number, estimated_delivery,
          shipping_address, tracking_steps
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::jsonb)
        RETURNING id, order_number, total_inr, status, payment_status`,
        [
          orderNumber,
          idemKey,
          input.userId || null,
          initialStatus,
          input.paymentMethod,
          initialPaymentStatus,
          lockedSubtotal,
          safeShipping,
          safeDiscount,
          lockedTax,
          lockedTotal,
          input.promoCode || null,
          input.city,
          input.pincode,
          input.courierName,
          trackingNumber,
          input.estimatedDelivery,
          JSON.stringify(input.shippingAddress),
          JSON.stringify(trackingSteps),
        ]
      );

      const orderRow = inserted.rows[0];
      const orderId = String(orderRow.id);

      for (const item of input.items) {
        const p = productSnapshots.get(item.productId)!;
        const unitPrice = Number(p.price_inr);
        await client.query(
          `INSERT INTO order_items (
            order_id, product_id, sku, product_name, brand, selected_shade,
            quantity, unit_price_inr, mrp_inr, line_total_inr, catalog_source
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            orderId,
            String(p.id),
            String(p.sku),
            String(p.name),
            String(p.brand),
            item.shadeId || null,
            item.quantity,
            unitPrice,
            Number(p.mrp_inr || unitPrice),
            unitPrice * item.quantity,
            String(p.catalog_source),
          ]
        );
      }

      // Loyalty points are awarded only once payment is verified ('Paid'), never prematurely on uncollected COD orders.

      return {
        ok: true as const,
        duplicate: false,
        orderId,
        orderNumber: String(orderRow.order_number),
        total: Number(orderRow.total_inr),
        status: String(orderRow.status),
        paymentStatus: String(orderRow.payment_status),
      };
    });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === '23505' && idemKey) {
      const existing = await dbQuery(
        `SELECT id, order_number, total_inr, status, payment_status FROM orders WHERE idempotency_key = $1`,
        [idemKey]
      );
      if (existing.rows.length > 0) {
        const row = existing.rows[0];
        return {
          ok: true,
          duplicate: true,
          orderId: String(row.id),
          orderNumber: String(row.order_number),
          total: Number(row.total_inr),
          status: String(row.status),
          paymentStatus: String(row.payment_status),
        };
      }
    }
    throw err;
  }
}

export async function linkRazorpayOrderIdInDb(orderId: string, razorpayOrderId: string): Promise<boolean> {
  return withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE orders SET razorpay_order_id = $2
       WHERE (id::text = $1 OR order_number = $1)
         AND status = 'Pending Payment'
         AND payment_method <> 'Cash on Delivery'
       RETURNING id, total_inr`,
      [orderId, razorpayOrderId]
    );
    if (res.rows.length === 0) return false;
    await client.query(
      `INSERT INTO payment_records (order_id, gateway, gateway_order_id, signature_verified, is_sandbox, amount_inr, status)
       VALUES ($1,'Razorpay',$2,FALSE,$3,$4,'created')`,
      [
        res.rows[0].id,
        razorpayOrderId,
        (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_'),
        Number(res.rows[0].total_inr),
      ]
    );
    return true;
  });
}

export async function recordPaymentVerificationInDb(input: {
  orderId: string;
  gateway: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  verified: boolean;
  isSandbox: boolean;
  rawMeta?: Record<string, unknown>;
}): Promise<boolean> {
  return withTransaction(async (client) => {
    const orderRes = await client.query(
      `SELECT id, total_inr, user_id, order_number, status, payment_method, payment_status
       FROM orders WHERE id::text = $1 OR order_number = $1 FOR UPDATE`,
      [input.orderId]
    );
    if (orderRes.rows.length === 0) return false;
    const orderRow = orderRes.rows[0];
    const orderUuid = String(orderRow.id);
    const currentStatus = String(orderRow.status);
    const alreadyPaid = orderRow.payment_status === 'Paid';

    // Strict server-side state machine:
    // - COD orders must never be marked prepaid via online payment verification.
    // - Cancelled/Refunded orders must never be resurrected as Confirmed/Paid.
    if (orderRow.payment_method === 'Cash on Delivery') {
      return false;
    }
    if (currentStatus === 'Cancelled' || currentStatus === 'Refunded') {
      return false;
    }

    const insertRes = await client.query(
      `INSERT INTO payment_records (
        order_id, gateway, gateway_order_id, gateway_payment_id,
        signature_verified, is_sandbox, amount_inr, status, raw_meta
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
      ON CONFLICT (gateway_payment_id) WHERE gateway_payment_id IS NOT NULL DO NOTHING
      RETURNING id`,
      [
        orderUuid,
        input.gateway,
        input.gatewayOrderId || null,
        input.gatewayPaymentId || null,
        input.verified,
        input.isSandbox,
        Number(orderRow.total_inr),
        input.verified ? 'verified' : 'failed',
        JSON.stringify(input.rawMeta || {}),
      ]
    );

    const insertedNewRecord = insertRes.rows.length > 0;

    // Never credit loyalty points twice or downgrade an already-Paid order
    if (input.verified) {
      if (!alreadyPaid) {
        await client.query(
          `UPDATE orders SET status = 'Confirmed', payment_status = 'Paid' WHERE id = $1`,
          [orderUuid]
        );
        if (orderRow.user_id && insertedNewRecord) {
          const pts = Math.max(10, Math.floor(Number(orderRow.total_inr) / 50));
          await client.query(`UPDATE users SET reward_points = reward_points + $2 WHERE id = $1`, [orderRow.user_id, pts]);
          await client.query(
            `INSERT INTO loyalty_ledger (user_id, order_id, points_delta, reason) VALUES ($1,$2,$3,$4)`,
            [orderRow.user_id, orderUuid, pts, `Payment verified for ${orderRow.order_number}`]
          );
        }
      }
    } else if (!alreadyPaid && currentStatus === 'Pending Payment' && (orderRow.payment_status === 'Pending' || orderRow.payment_status === 'Failed')) {
      await client.query(`UPDATE orders SET payment_status = 'Failed' WHERE id = $1`, [orderUuid]);
    }
    return true;
  });
}

export async function claimWebhookEventInDb(input: {
  provider: string;
  eventId: string;
  eventType: string;
  payloadHash: string;
}): Promise<{ duplicate: boolean }> {
  const res = await dbQuery(
    `INSERT INTO webhook_events (provider, event_id, event_type, payload_hash, status)
     VALUES ($1,$2,$3,$4,'received')
     ON CONFLICT (provider, event_id) DO NOTHING
     RETURNING id`,
    [input.provider, input.eventId, input.eventType, input.payloadHash]
  );
  return { duplicate: res.rows.length === 0 };
}

export async function finalizeWebhookEventInDb(input: {
  provider: string;
  eventId: string;
  status: 'processed' | 'ignored' | 'failed';
  errorMessage?: string;
}): Promise<void> {
  await dbQuery(
    `UPDATE webhook_events
     SET status = $3, error_message = $4, processed_at = NOW()
     WHERE provider = $1 AND event_id = $2`,
    [input.provider, input.eventId, input.status, input.errorMessage || null]
  );
}

export async function findOrderByRazorpayOrderId(razorpayOrderId: string): Promise<{
  id: string;
  orderNumber: string;
  totalInr: number;
  status: string;
  paymentStatus: string;
} | null> {
  const res = await dbQuery(
    `SELECT id, order_number, total_inr, status, payment_status FROM orders WHERE razorpay_order_id = $1`,
    [razorpayOrderId]
  );
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return {
    id: String(r.id),
    orderNumber: String(r.order_number),
    totalInr: Number(r.total_inr),
    status: String(r.status),
    paymentStatus: String(r.payment_status),
  };
}

export async function listOrdersForUserFromDb(userId: string): Promise<Array<Record<string, unknown>>> {
  const res = await dbQuery(
    `SELECT o.id, o.order_number, o.status, o.payment_method, o.payment_status,
            o.subtotal_inr, o.shipping_inr, o.discount_inr, o.tax_inr, o.total_inr,
            o.city, o.pincode, o.tracking_number, o.estimated_delivery, o.created_at, o.cancelled_at
     FROM orders o
     WHERE o.user_id = $1
     ORDER BY o.created_at DESC
     LIMIT 100`,
    [userId]
  );
  return res.rows;
}

export async function getOrderDetailForUserFromDb(
  orderIdOrNumber: string,
  userId?: string
): Promise<Record<string, unknown> | null> {
  const params: unknown[] = [orderIdOrNumber];
  let whereOwner = '';
  if (userId) {
    params.push(userId);
    whereOwner = `AND o.user_id = $2`;
  }
  const res = await dbQuery(
    `SELECT o.id, o.order_number, o.user_id, o.status, o.payment_method, o.payment_status,
            o.subtotal_inr, o.shipping_inr, o.discount_inr, o.tax_inr, o.total_inr,
            o.promo_code, o.city, o.pincode, o.courier_name, o.tracking_number,
            o.estimated_delivery, o.shipping_address, o.tracking_steps,
            o.cancellation_reason, o.cancelled_at, o.razorpay_order_id, o.created_at, o.updated_at
     FROM orders o
     WHERE (o.id::text = $1 OR o.order_number = $1) ${whereOwner}`,
    params
  );
  if (res.rows.length === 0) return null;
  const order = res.rows[0];
  const itemsRes = await dbQuery(
    `SELECT id, product_id, sku, product_name, brand, selected_shade, quantity, unit_price_inr, mrp_inr, line_total_inr
     FROM order_items WHERE order_id = $1 ORDER BY id ASC`,
    [order.id]
  );
  return { ...order, items: itemsRes.rows };
}

const CANCELLABLE_STATUSES = new Set(['Pending Payment', 'Confirmed', 'Processing']);

export async function cancelOrderInDbTransactional(input: {
  orderIdOrNumber: string;
  userId?: string;
  reason?: string;
  actor: string;
}): Promise<{ ok: true; orderNumber: string; restoredUnits: number } | { ok: false; status: number; error: string }> {
  return withTransaction(async (client) => {
    const params: unknown[] = [input.orderIdOrNumber];
    let ownerClause = '';
    if (input.userId) {
      params.push(input.userId);
      ownerClause = `AND user_id = $2`;
    }
    const locked = await client.query(
      `SELECT id, order_number, status, tracking_steps FROM orders WHERE (id::text = $1 OR order_number = $1) ${ownerClause} FOR UPDATE`,
      params
    );
    if (locked.rows.length === 0) {
      return { ok: false as const, status: 404, error: 'Order not found.' };
    }
    const order = locked.rows[0];
    const currentStatus = String(order.status);
    if (!CANCELLABLE_STATUSES.has(currentStatus)) {
      return {
        ok: false as const,
        status: 409,
        error: `Order in status "${currentStatus}" cannot be cancelled.`,
      };
    }

    const items = await client.query<{ product_id: string; quantity: number }>(
      `SELECT product_id, quantity FROM order_items WHERE order_id = $1`,
      [order.id]
    );
    let restoredUnits = 0;
    for (const item of items.rows) {
      const qty = Math.max(0, Number(item.quantity));
      restoredUnits += qty;
      await client.query(
        `UPDATE products SET stock_count = stock_count + $2, in_stock = TRUE WHERE id = $1`,
        [item.product_id, qty]
      );
      await client.query(
        `UPDATE warehouse_inventory SET central = central + $2 WHERE product_id = $1`,
        [item.product_id, qty]
      );
    }

    const steps = Array.isArray(order.tracking_steps) ? [...order.tracking_steps] : [];
    steps.push({
      title: 'Order Cancelled',
      date: new Date().toISOString(),
      completed: true,
      description: input.reason ? `Cancelled: ${input.reason.slice(0, 180)}` : `Cancelled by ${input.actor}. Stock restored.`,
    });

    await client.query(
      `UPDATE orders
       SET status = 'Cancelled', cancellation_reason = $2, cancelled_at = NOW(), tracking_steps = $3::jsonb
       WHERE id = $1`,
      [order.id, input.reason ? input.reason.slice(0, 400) : null, JSON.stringify(steps)]
    );

    return { ok: true as const, orderNumber: String(order.order_number), restoredUnits };
  });
}

export async function createRefundRequestInDb(input: {
  orderIdOrNumber: string;
  userId: string;
  reason: string;
  idempotencyKey?: string;
}): Promise<{ ok: true; refund: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const reason = input.reason.trim();
  if (reason.length < 5) {
    return { ok: false, status: 400, error: 'Please provide a brief reason for your refund request.' };
  }
  const orderRes = await dbQuery(
    `SELECT id, total_inr, status, payment_status FROM orders WHERE (id::text = $1 OR order_number = $1) AND user_id = $2`,
    [input.orderIdOrNumber, input.userId]
  );
  if (orderRes.rows.length === 0) {
    return { ok: false, status: 404, error: 'Order not found.' };
  }
  const order = orderRes.rows[0];
  if (order.payment_status !== 'Paid' && order.status !== 'Delivered') {
    return {
      ok: false,
      status: 409,
      error: 'Refund requests are only available for paid or delivered orders.',
    };
  }
  const idem = input.idempotencyKey?.trim().slice(0, 128) || null;
  if (idem) {
    const existing = await dbQuery(`SELECT * FROM returns_refunds WHERE idempotency_key = $1`, [idem]);
    if (existing.rows.length > 0) {
      return { ok: true, refund: existing.rows[0] };
    }
  }
  const ins = await dbQuery(
    `INSERT INTO returns_refunds (order_id, user_id, reason, status, refund_amount_inr, idempotency_key)
     VALUES ($1,$2,$3,'requested',$4,$5)
     RETURNING *`,
    [order.id, input.userId, reason.slice(0, 500), Number(order.total_inr), idem]
  );
  return { ok: true, refund: ins.rows[0] };
}

const ALLOWED_ORDER_TRANSITIONS: Record<string, string[]> = {
  'Pending Payment': ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Out for Delivery', 'Delivered'],
  'Out for Delivery': ['Delivered'],
  Delivered: ['Refunded'],
  Cancelled: [],
  Refunded: [],
};

export async function listAllOrdersForAdminFromDb(filters: { status?: string; limit?: number }): Promise<Array<Record<string, unknown>>> {
  const safeLimit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
  if (filters.status) {
    const res = await dbQuery(
      `SELECT o.id, o.order_number, o.user_id, o.status, o.payment_method, o.payment_status,
              o.total_inr, o.city, o.pincode, o.tracking_number, o.created_at, o.updated_at
       FROM orders o WHERE o.status = $1 ORDER BY o.created_at DESC LIMIT $2`,
      [filters.status, safeLimit]
    );
    return res.rows;
  }
  const res = await dbQuery(
    `SELECT o.id, o.order_number, o.user_id, o.status, o.payment_method, o.payment_status,
            o.total_inr, o.city, o.pincode, o.tracking_number, o.created_at, o.updated_at
     FROM orders o ORDER BY o.created_at DESC LIMIT $1`,
    [safeLimit]
  );
  return res.rows;
}

export async function updateOrderStatusByAdminInDb(input: {
  orderIdOrNumber: string;
  nextStatus: string;
  actor: string;
  reason?: string;
}): Promise<{ ok: true; order: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  if (input.nextStatus === 'Cancelled') {
    const cancelled = await cancelOrderInDbTransactional({
      orderIdOrNumber: input.orderIdOrNumber,
      reason: input.reason,
      actor: input.actor,
    });
    if (!cancelled.ok) return cancelled;
    await writeAdminAuditLogToDb({
      actor: input.actor,
      role: 'order_manager',
      action: 'ORDER_CANCELLED',
      entity: 'Order',
      entityId: cancelled.orderNumber,
      details: `Order cancelled; restored ${cancelled.restoredUnits} units to inventory.`,
    });
    const detail = await getOrderDetailForUserFromDb(cancelled.orderNumber);
    return { ok: true, order: detail || { order_number: cancelled.orderNumber, status: 'Cancelled' } };
  }

  return withTransaction(async (client) => {
    const locked = await client.query(
      `SELECT id, order_number, status, payment_status, tracking_steps
       FROM orders WHERE id::text = $1 OR order_number = $1 FOR UPDATE`,
      [input.orderIdOrNumber]
    );
    if (locked.rows.length === 0) {
      return { ok: false as const, status: 404, error: 'Order not found.' };
    }
    const order = locked.rows[0];
    const current = String(order.status);
    const allowed = ALLOWED_ORDER_TRANSITIONS[current] || [];
    if (!allowed.includes(input.nextStatus)) {
      return {
        ok: false as const,
        status: 409,
        error: `Cannot transition order from "${current}" to "${input.nextStatus}".`,
      };
    }
    const steps = Array.isArray(order.tracking_steps) ? [...order.tracking_steps] : [];
    steps.push({
      title: `Status updated to ${input.nextStatus}`,
      date: new Date().toISOString(),
      completed: true,
      description: `Updated by ${input.actor}.`,
    });
    const updated = await client.query(
      `UPDATE orders SET status = $2, tracking_steps = $3::jsonb WHERE id = $1 RETURNING *`,
      [order.id, input.nextStatus, JSON.stringify(steps)]
    );
    await client.query(
      `INSERT INTO admin_audit_logs (actor, role, action, entity, entity_id, details)
       VALUES ($1,'order_manager','ORDER_STATUS_UPDATE','Order',$2,$3)`,
      [input.actor, String(order.order_number), `${current} -> ${input.nextStatus}`]
    );
    return { ok: true as const, order: updated.rows[0] };
  });
}

export async function writeAdminAuditLogToDb(entry: {
  actor: string;
  role: string;
  action: string;
  entity: string;
  entityId: string;
  details: string;
}): Promise<void> {
  await dbQuery(
    `INSERT INTO admin_audit_logs (actor, role, action, entity, entity_id, details)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [entry.actor, entry.role, entry.action, entry.entity, entry.entityId, entry.details]
  );
}
