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

export interface DbUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: 'customer' | 'superadmin' | 'catalog_manager' | 'order_manager' | 'support_agent';
  rewardPoints: number;
  loyaltyTier: 'Glow' | 'Luxe' | 'Elite';
  createdAt: string;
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
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

// ==========================================
// SEEDING (idempotent — never overwrites user edits)
// ==========================================
export async function seedCatalogIfEmpty(): Promise<{ productsSeeded: number }> {
  let productsSeeded = 0;
  const expectedBaseline = MASTER_PRODUCTS_CATALOG.length + BEAUTY_PERSONAL_CARE_CATALOG.length;

  await withTransaction(async (client) => {
    const existingCountRes = await client.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM products`);
    if (Number(existingCountRes.rows[0]?.cnt || 0) >= expectedBaseline) {
      return;
    }

    const insertProduct = async (p: Product, source: 'main' | 'bpc') => {
      const price = source === 'bpc' ? (p.b2cPrice ?? p.price) : p.price;
      const mrp = p.mrp ?? 0;
      const publishStatus = p.publishStatus || (source === 'bpc' ? 'Draft' : 'Published');
      const stockKnown = source === 'bpc' ? Boolean(p.stockKnown) : true;
      const res = await client.query(
        `INSERT INTO products (
          id, sku, slug, catalog_source, name, brand, department, subcategory,
          price_inr, b2b_price_inr, mrp_inr, stock_count, stock_known, in_stock,
          publish_status, catalog_audit_status, variant_verification_status,
          image_rights_status, metadata
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb)
        ON CONFLICT (id) DO NOTHING`,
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
          Math.max(0, Math.floor(Number(p.stockCount || 0))),
          stockKnown,
          Boolean(p.inStock) && Number(p.stockCount || 0) > 0,
          publishStatus,
          p.catalogAuditStatus || null,
          p.variantVerificationStatus || null,
          p.imageRightsStatus || null,
          JSON.stringify({ images: p.images || [], shades: p.shades || [] }),
        ]
      );
      if ((res.rowCount || 0) > 0) {
        productsSeeded++;
        const total = Math.max(0, Math.floor(Number(p.stockCount || 0)));
        const central = Math.round(total * 0.6);
        const bengaluru = Math.round(total * 0.25);
        const bhopal = Math.max(0, total - central - bengaluru);
        await client.query(
          `INSERT INTO warehouse_inventory (product_id, sku, central, bengaluru, bhopal, low_stock_threshold)
           VALUES ($1,$2,$3,$4,$5,15)
           ON CONFLICT (product_id) DO NOTHING`,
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

  return { productsSeeded };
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
        `INSERT INTO users (email, password_hash, password_salt, name, phone, role, reward_points, loyalty_tier)
         VALUES ($1,$2,$3,$4,$5,'customer',100,'Glow')
         RETURNING id, email, name, phone, role, reward_points, loyalty_tier, created_at`,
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
    `SELECT id, email, name, phone, role, reward_points, loyalty_tier, created_at, password_hash, password_salt
     FROM users WHERE email = $1`,
    [email]
  );
  if (res.rows.length === 0) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }
  const row = res.rows[0];
  const candidate = Buffer.from(hashPassword(input.password, String(row.password_salt)), 'hex');
  const expected = Buffer.from(String(row.password_hash), 'hex');
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }
  const user = mapDbUser(row);
  const sessionToken = await withTransaction((client) => createSessionWithClient(client, user.id));
  return { ok: true, user, sessionToken };
}

export async function getUserBySessionToken(token: string): Promise<DbUser | null> {
  if (!token || token.length < 16) return null;
  const res = await dbQuery(
    `SELECT u.id, u.email, u.name, u.phone, u.role, u.reward_points, u.loyalty_tier, u.created_at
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
        if (p.catalog_source === 'bpc' && p.publish_status !== 'Published') {
          return { ok: false as const, status: 400, error: `Product "${p.name}" is unpublished and cannot be ordered.` };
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
      const initialStatus = isCOD ? 'Confirmed' : 'Pending Payment';
      const initialPaymentStatus = isCOD ? 'Pending COD' : 'Pending';
      const orderNumber = `MM-IN-${crypto.randomInt(100000, 1000000)}`;
      const trackingNumber = `TRK-${crypto.randomInt(10000000, 100000000)}IN`;

      const trackingSteps = [
        {
          title: isCOD ? 'Order Confirmed (Cash on Delivery)' : 'Awaiting Payment Verification',
          date: 'Just now',
          completed: isCOD,
          description: isCOD
            ? 'Order confirmed. Payable upon delivery.'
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
          input.subtotal,
          input.shipping,
          input.discount,
          input.tax,
          input.total,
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

      if (input.userId && isCOD) {
        const pts = Math.max(10, Math.floor(input.total / 50));
        await client.query(`UPDATE users SET reward_points = reward_points + $2 WHERE id = $1`, [input.userId, pts]);
        await client.query(
          `INSERT INTO loyalty_ledger (user_id, order_id, points_delta, reason) VALUES ($1,$2,$3,$4)`,
          [input.userId, orderId, pts, `Order ${orderNumber} placed`]
        );
      }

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
    // Handle concurrent duplicate idempotency_key race cleanly via UNIQUE constraint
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
      `SELECT id, total_inr, user_id, order_number FROM orders WHERE id::text = $1 OR order_number = $1 FOR UPDATE`,
      [input.orderId]
    );
    if (orderRes.rows.length === 0) return false;
    const orderRow = orderRes.rows[0];
    const orderUuid = String(orderRow.id);

    await client.query(
      `INSERT INTO payment_records (
        order_id, gateway, gateway_order_id, gateway_payment_id,
        signature_verified, is_sandbox, amount_inr, status, raw_meta
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
      ON CONFLICT (gateway_payment_id) WHERE gateway_payment_id IS NOT NULL DO NOTHING`,
      [
        orderUuid,
        input.gateway,
        input.gatewayOrderId || null,
        input.gatewayPaymentId || null,
        input.verified && !input.isSandbox,
        input.isSandbox,
        Number(orderRow.total_inr),
        input.verified ? 'verified' : 'failed',
        JSON.stringify(input.rawMeta || {}),
      ]
    );

    if (input.verified) {
      await client.query(
        `UPDATE orders SET status = 'Confirmed', payment_status = 'Paid' WHERE id = $1`,
        [orderUuid]
      );
      if (orderRow.user_id) {
        const pts = Math.max(10, Math.floor(Number(orderRow.total_inr) / 50));
        await client.query(`UPDATE users SET reward_points = reward_points + $2 WHERE id = $1`, [orderRow.user_id, pts]);
        await client.query(
          `INSERT INTO loyalty_ledger (user_id, order_id, points_delta, reason) VALUES ($1,$2,$3,$4)`,
          [orderRow.user_id, orderUuid, pts, `Payment verified for ${orderRow.order_number}`]
        );
      }
    } else {
      await client.query(`UPDATE orders SET payment_status = 'Failed' WHERE id = $1`, [orderUuid]);
    }
    return true;
  });
}

export async function listOrdersForUserFromDb(userId: string): Promise<Array<Record<string, unknown>>> {
  const res = await dbQuery(
    `SELECT o.id, o.order_number, o.status, o.payment_method, o.payment_status,
            o.subtotal_inr, o.shipping_inr, o.discount_inr, o.tax_inr, o.total_inr,
            o.city, o.pincode, o.tracking_number, o.estimated_delivery, o.created_at
     FROM orders o
     WHERE o.user_id = $1
     ORDER BY o.created_at DESC
     LIMIT 100`,
    [userId]
  );
  return res.rows;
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
