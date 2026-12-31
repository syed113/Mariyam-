import crypto from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import { resolveDeploymentEnvironment } from './envPolicy.js';
import { MASTER_PRODUCTS_CATALOG } from '../data/catalogData.js';
import { getBpcProductByIdOrSku } from './bpcService.js';
import { lookupPincode } from './pincodeService.js';
import { ShippingAddress, Order, PaymentVerificationResult } from '../types/index.js';

export interface CartCalculationItem {
  productId: string;
  quantity: number;
  shadeId?: string;
}

export interface CalculationRequest {
  items: CartCalculationItem[];
  promoCode?: string;
  pincode?: string;
  city?: string;
  deliveryMethod?: 'standard' | 'express';
}

export interface CalculationResult {
  valid: boolean;
  errors: string[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number; // Included GST
  total: number;
  savings: number;
  freeShippingQualified: boolean;
  amountNeededForFreeShipping: number;
  verifiedItems: {
    productId: string;
    sku: string;
    productName: string;
    brand: string;
    unitPrice: number;
    mrp: number;
    quantity: number;
    itemTotal: number;
    shadeId?: string;
    image: string;
    inStock: boolean;
    catalogSource: 'main' | 'bpc';
  }[];
  appliedCoupon?: {
    code: string;
    discountPercent: number;
    description: string;
    discountAmount: number;
  };
  pincodeDetails: {
    pincode: string;
    city: string;
    serviceable: boolean;
    codAvailable: boolean;
    estimatedDays: number;
    isExpressAvailable: boolean;
  };
}

const SERVER_PROMO_CODES: Record<string, { percent: number; minOrder: number; description: string }> = {
  LUXE20: { percent: 20, minOrder: 999, description: '20% Off Launch Celebration' },
  GLAM15: { percent: 15, minOrder: 499, description: '15% Off Beauty Lover Code' },
  MARIYAM10: { percent: 10, minOrder: 0, description: '10% Welcome VIP Code' },
  REWARD200: { percent: 15, minOrder: 1500, description: '₹200 Loyalty Voucher Equivalent' },
  REWARD500: { percent: 25, minOrder: 2500, description: '₹500 VIP Loyalty Voucher' },
};

const FREE_SHIPPING_THRESHOLD = 999;
const FLAT_SHIPPING_FEE = 99;
const EXPRESS_SURCHARGE = 150;

export function calculateCheckout(req: CalculationRequest): CalculationResult {
  const errors: string[] = [];
  let subtotal = 0;
  let totalMrp = 0;

  const verifiedItems: CalculationResult['verifiedItems'] = [];
  const requestedQtyByProduct = new Map<string, number>();

  for (const item of req.items) {
    if (!item || typeof item.productId !== 'string' || !item.productId.trim()) {
      errors.push('Invalid cart item payload.');
      continue;
    }

    const mainProduct = MASTER_PRODUCTS_CATALOG.find(
      (p) => p.id === item.productId || p.sku.toUpperCase() === item.productId.trim().toUpperCase()
    );
    const bpcProduct = mainProduct ? undefined : getBpcProductByIdOrSku(item.productId);
    const product = mainProduct || bpcProduct;
    const catalogSource: 'main' | 'bpc' = bpcProduct ? 'bpc' : 'main';

    if (!product) {
      errors.push(`Product with ID "${item.productId}" not found in catalog.`);
      continue;
    }

    // Explicitly block quarantined synthetic / procedural catalog items
    if (product.catalogAuditStatus === 'Quarantined Synthetic') {
      errors.push(`Item "${product.name}" (${product.sku}) is quarantined pending verified supplier records and cannot be ordered.`);
      continue;
    }

    // Explicitly block Draft / Archived / unpublished items across ALL catalogs
    if (
      product.publishStatus === 'Draft' ||
      product.publishStatus === 'Archived' ||
      product.isPublished === false ||
      (catalogSource === 'bpc' && (product.publishStatus !== 'Published' || !product.isPublished))
    ) {
      errors.push(`Item "${product.name}" (${product.sku}) is currently unpublished and cannot be ordered.`);
      continue;
    }

    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      errors.push(`Invalid quantity ${item.quantity} for product "${product.name}".`);
      continue;
    }

    // Validate shade / variant if provided and product defines shades
    if (item.shadeId && product.shades && product.shades.length > 0) {
      const shadeMatch = product.shades.find(
        (sh) => sh.id === item.shadeId || sh.name.toLowerCase() === item.shadeId!.toLowerCase()
      );
      if (!shadeMatch) {
        errors.push(`Selected variant "${item.shadeId}" is invalid for "${product.name}".`);
        continue;
      }
      if (shadeMatch.isAvailable === false) {
        errors.push(`Selected variant "${shadeMatch.name}" for "${product.name}" is out of stock.`);
      }
    }

    // Aggregate quantities across duplicate cart lines so stock checks cannot be bypassed
    const cumulativeQty = (requestedQtyByProduct.get(product.id) || 0) + quantity;
    requestedQtyByProduct.set(product.id, cumulativeQty);

    // Check inventory authoritatively against cumulative requested quantity
    const inStock = Boolean(product.inStock) && product.stockCount >= cumulativeQty;
    if (!inStock) {
      errors.push(`Item "${product.name}" only has ${product.stockCount} units available in inventory.`);
    }

    // Authoritative server-side unit price (ignores any client-submitted price)
    const authoritativeUnitPrice = catalogSource === 'bpc' ? (product.b2cPrice ?? product.price) : product.price;
    if (!Number.isFinite(authoritativeUnitPrice) || authoritativeUnitPrice <= 0) {
      errors.push(`Item "${product.name}" does not have a valid selling price.`);
      continue;
    }

    const authoritativeMrp = product.mrp && product.mrp > 0 ? product.mrp : authoritativeUnitPrice;
    const itemTotal = authoritativeUnitPrice * quantity;
    subtotal += itemTotal;
    totalMrp += authoritativeMrp * quantity;

    verifiedItems.push({
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      brand: product.brand,
      unitPrice: authoritativeUnitPrice,
      mrp: authoritativeMrp,
      quantity,
      itemTotal,
      shadeId: item.shadeId,
      image: product.images[0] || '',
      inStock,
      catalogSource,
    });
  }

  // Pincode validation & delivery fee calculation
  const pinLookup = lookupPincode(req.pincode || '560038');
  let shipping = 0;

  if (subtotal > 0) {
    if (subtotal >= FREE_SHIPPING_THRESHOLD) {
      shipping = 0;
    } else {
      shipping = FLAT_SHIPPING_FEE;
    }

    if (req.deliveryMethod === 'express' && pinLookup.isExpressAvailable) {
      shipping += EXPRESS_SURCHARGE;
    }
  }

  // Coupon calculation
  let discountAmount = 0;
  let appliedCoupon: CalculationResult['appliedCoupon'] = undefined;

  if (req.promoCode) {
    const codeKey = req.promoCode.trim().toUpperCase();
    const rule = SERVER_PROMO_CODES[codeKey];
    if (rule) {
      if (subtotal >= rule.minOrder) {
        discountAmount = Math.round((subtotal * rule.percent) / 100);
        appliedCoupon = {
          code: codeKey,
          discountPercent: rule.percent,
          description: rule.description,
          discountAmount,
        };
      } else {
        errors.push(`Promo code ${codeKey} requires a minimum order of ₹${rule.minOrder}.`);
      }
    } else {
      errors.push(`Invalid promo code "${req.promoCode}".`);
    }
  }

  const finalTotal = Math.max(0, subtotal - discountAmount + shipping);
  const tax = Math.round((subtotal * 18) / 118); // 18% GST included in retail price per Indian regulations
  const savings = Math.max(0, totalMrp - subtotal + discountAmount);

  return {
    valid: errors.length === 0,
    errors,
    subtotal,
    discount: discountAmount,
    shipping,
    tax,
    total: finalTotal,
    savings,
    freeShippingQualified: subtotal >= FREE_SHIPPING_THRESHOLD,
    amountNeededForFreeShipping: Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal),
    verifiedItems,
    appliedCoupon,
    pincodeDetails: pinLookup,
  };
}

interface PersistedOrdersStore {
  version: 1;
  updatedAt: string;
  orders: Order[];
  idempotencyMap: Record<string, string>;
}

export function validatePromoCode(code: string, subtotal: number): {
  valid: boolean;
  code?: string;
  discountPercent?: number;
  discountAmount?: number;
  minOrder?: number;
  description?: string;
  error?: string;
} {
  const codeKey = (code || '').trim().toUpperCase();
  const rule = SERVER_PROMO_CODES[codeKey];
  if (!rule) {
    return { valid: false, error: `Promo code "${codeKey}" is invalid or expired.` };
  }
  const safeSubtotal = Number.isFinite(subtotal) && subtotal >= 0 ? subtotal : 0;
  if (safeSubtotal < rule.minOrder) {
    return {
      valid: false,
      code: codeKey,
      minOrder: rule.minOrder,
      error: `Promo code ${codeKey} requires a minimum order of ₹${rule.minOrder}.`,
    };
  }
  const discountAmount = Math.round((safeSubtotal * rule.percent) / 100);
  return {
    valid: true,
    code: codeKey,
    discountPercent: rule.percent,
    discountAmount,
    minOrder: rule.minOrder,
    description: rule.description,
  };
}

const ORDERS_STORE_DIR = process.env.VERCEL
  ? path.join('/tmp', 'mm-data')
  : path.resolve(process.cwd(), 'data');
const ORDERS_STORE_FILE = path.join(ORDERS_STORE_DIR, 'orders_store.json');

function cloneOrder(order: Order): Order {
  return JSON.parse(JSON.stringify(order)) as Order;
}

function loadOrdersStore(): { orders: Order[]; idempotencyMap: Record<string, string> } {
  try {
    if (fs.existsSync(ORDERS_STORE_FILE)) {
      const raw = fs.readFileSync(ORDERS_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedOrdersStore>;
      if (Array.isArray(parsed.orders)) {
        return {
          orders: parsed.orders.map(cloneOrder),
          idempotencyMap:
            parsed.idempotencyMap && typeof parsed.idempotencyMap === 'object'
              ? { ...parsed.idempotencyMap }
              : {},
        };
      }
    }
  } catch (err) {
    console.warn('[checkoutService] Failed to read persisted orders store, starting fresh:', err);
  }
  return { orders: [], idempotencyMap: {} };
}

function persistOrdersStore(): void {
  try {
    fs.mkdirSync(ORDERS_STORE_DIR, { recursive: true });
    const payload: PersistedOrdersStore = {
      version: 1,
      updatedAt: new Date().toISOString(),
      orders: ordersStore,
      idempotencyMap,
    };
    const tmpFile = `${ORDERS_STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpFile, ORDERS_STORE_FILE);
  } catch (err) {
    console.error('[checkoutService] Failed to persist orders store:', err);
  }
}

const initialOrdersState = loadOrdersStore();
let ordersStore: Order[] = initialOrdersState.orders;
let idempotencyMap: Record<string, string> = initialOrdersState.idempotencyMap;

export function getOrdersStoreFilePath(): string {
  return ORDERS_STORE_FILE;
}

export function reloadOrdersFromDisk(): number {
  const loaded = loadOrdersStore();
  ordersStore = loaded.orders;
  idempotencyMap = loaded.idempotencyMap;
  return ordersStore.length;
}

export function getPersistedOrders(): Order[] {
  return ordersStore.map(cloneOrder);
}

export function getPersistedOrderById(idOrOrderNumber: string): Order | undefined {
  const needle = idOrOrderNumber.trim();
  if (!needle) return undefined;
  const found = ordersStore.find((o) => o.id === needle || o.orderNumber === needle);
  return found ? cloneOrder(found) : undefined;
}

export function resetOrdersStoreForTesting(): void {
  ordersStore = [];
  idempotencyMap = {};
  try {
    if (fs.existsSync(ORDERS_STORE_FILE)) {
      fs.unlinkSync(ORDERS_STORE_FILE);
    }
  } catch {
    // Ignore cleanup errors in tests
  }
}

export interface CreateOrderInput {
  calculation: CalculationResult;
  shippingAddress: ShippingAddress;
  paymentMethod: 'UPI' | 'Credit/Debit Card' | 'Net Banking' | 'Cash on Delivery';
  city?: string;
  pincode?: string;
  idempotencyKey?: string;
}

export function createOrderWithIdempotency(data: CreateOrderInput): { order: Order; duplicate: boolean } {
  const normalizedKey =
    typeof data.idempotencyKey === 'string' && data.idempotencyKey.trim().length > 0
      ? data.idempotencyKey.trim().slice(0, 128)
      : undefined;

  if (normalizedKey) {
    const existingOrderId = idempotencyMap[normalizedKey];
    if (existingOrderId) {
      const existing = ordersStore.find((o) => o.id === existingOrderId);
      if (existing) {
        return { order: cloneOrder(existing), duplicate: true };
      }
    }
  }

  const orderNumber = `MM-IN-${crypto.randomInt(100000, 1000000)}`;
  const dateStr = new Date().toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const city = data.city || data.shippingAddress.city || 'Bengaluru';
  const pincode = data.pincode || data.shippingAddress.postalCode || '560038';

  const isBhopal = pincode.startsWith('462') || city.toLowerCase().includes('bhopal');
  const isBengaluru = pincode.startsWith('560') || city.toLowerCase().includes('bengaluru');

  const courier = isBengaluru
    ? 'Delhivery Express Indiranagar Hub'
    : isBhopal
    ? 'BlueDart Air MP Nagar Hub'
    : 'Shadowfax Express Surface';

  const estimatedDelivery = isBengaluru || isBhopal ? 'Tomorrow by 8:00 PM' : '3-4 Business Days';

  const isCOD = data.paymentMethod === 'Cash on Delivery';

  const order: Order = {
    id: `ord-${crypto.randomUUID()}`,
    orderNumber,
    date: dateStr,
    status: isCOD ? 'Confirmed' : 'Processing',
    items: data.calculation.verifiedItems.map((item) => ({
      productId: item.productId,
      sku: item.sku,
      productName: item.productName,
      brand: item.brand,
      price: item.unitPrice,
      mrp: item.mrp,
      quantity: item.quantity,
      image: item.image,
      selectedShade: item.shadeId,
    })),
    subtotal: data.calculation.subtotal,
    shippingCost: data.calculation.shipping,
    discount: data.calculation.discount,
    total: data.calculation.total,
    paymentMethod: data.paymentMethod,
    paymentStatus: isCOD ? 'Pending COD' : 'Pending',
    shippingAddress: data.shippingAddress,
    trackingNumber: `TRK-${crypto.randomInt(10000000, 100000000)}IN`,
    courierName: courier,
    estimatedDelivery,
    city,
    pincode,
    trackingSteps: [
      {
        title: isCOD ? 'Order Confirmed' : 'Order Received — Awaiting Payment Verification',
        date: `${dateStr}, Just now`,
        completed: isCOD,
        description: isCOD
          ? 'Cash on Delivery order confirmed in atelier database.'
          : 'Awaiting server payment signature verification before dispatch.',
      },
      {
        title: 'Fulfillment Processing',
        date: 'Scheduled today',
        completed: false,
        description: `Hand-selected from ${isBengaluru ? 'Bengaluru Central Hub' : isBhopal ? 'Bhopal Hub' : 'Central Warehouse'} with climate-controlled packaging.`,
      },
      {
        title: 'Dispatched with Courier',
        date: 'Pending dispatch',
        completed: false,
        description: `Tracking code activated via ${courier}.`,
      },
      {
        title: 'Out for Delivery',
        date: estimatedDelivery,
        completed: false,
        description: 'Assigned to verified field executive with contactless delivery OTP.',
      },
      {
        title: 'Delivered',
        date: estimatedDelivery,
        completed: false,
        description: 'Handed over at customer address.',
      },
    ],
  };

  ordersStore.unshift(cloneOrder(order));
  if (normalizedKey) {
    idempotencyMap[normalizedKey] = order.id;
  }
  persistOrdersStore();

  return { order, duplicate: false };
}

export function markOrderPaymentVerified(orderId: string, verified: boolean): Order | null {
  const needle = String(orderId || '').trim();
  const target = ordersStore.find((o) => o.id === needle || o.orderNumber === needle);
  if (!target) return null;
  if (target.paymentMethod === 'Cash on Delivery') return null;
  if (target.status === 'Cancelled' || target.status === 'Refunded') return null;
  if (verified) {
    if (target.paymentStatus !== 'Paid') {
      target.status = 'Confirmed';
      target.paymentStatus = 'Paid';
      if (target.trackingSteps?.[0]) {
        target.trackingSteps[0].completed = true;
        target.trackingSteps[0].title = 'Order Confirmed & Payment Verified';
      }
    }
  } else if (target.paymentStatus !== 'Paid') {
    target.paymentStatus = 'Failed';
  }
  persistOrdersStore();
  return cloneOrder(target);
}

export function createOrderOnServer(data: CreateOrderInput): Order {
  return createOrderWithIdempotency(data).order;
}

export function verifyPaymentServer(req: {
  orderId: string;
  paymentMethod: string;
  razorpayPaymentId?: string;
  razorpayOrderId?: string;
  razorpaySignature?: string;
}): PaymentVerificationResult {
  // If Razorpay credentials are configured in production:
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (keySecret) {
    if (!req.razorpayPaymentId || !req.razorpayOrderId || !req.razorpaySignature) {
      return {
        verified: false,
        orderId: req.orderId,
        paymentId: req.razorpayPaymentId || '',
        gateway: 'Razorpay',
        isSandbox: false,
        message: 'Missing required Razorpay verification fields.',
      };
    }

    const expectedHex = crypto
      .createHmac('sha256', keySecret)
      .update(`${req.razorpayOrderId}|${req.razorpayPaymentId}`)
      .digest('hex');

    const providedHex = req.razorpaySignature.trim().toLowerCase();
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const isValidHex = /^[0-9a-f]{64}$/.test(providedHex);
    const providedBuf = isValidHex ? Buffer.from(providedHex, 'hex') : Buffer.alloc(0);
    const signatureValid =
      isValidHex &&
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!signatureValid) {
      return {
        verified: false,
        orderId: req.orderId,
        paymentId: req.razorpayPaymentId,
        gateway: 'Razorpay',
        isSandbox: false,
        message: 'Razorpay payment signature verification failed.',
      };
    }

    return {
      verified: true,
      orderId: req.orderId,
      paymentId: req.razorpayPaymentId,
      gateway: 'Razorpay',
      isSandbox: false,
      message: 'Razorpay payment signature cryptographically verified by server.',
    };
  }

  // In production, preview, or ambiguous environments without Razorpay secrets,
  // never mark orders as Paid unless explicitly allowed for sandbox testing.
  const envInfo = resolveDeploymentEnvironment();
  if (envInfo.isStrictSecurity && process.env.ALLOW_SANDBOX_PAYMENTS !== 'true') {
    return {
      verified: false,
      orderId: req.orderId,
      paymentId: '',
      gateway: 'Razorpay',
      isSandbox: true,
      message: 'Live payment verification is disabled until RAZORPAY_KEY_SECRET is configured.',
    };
  }

  // Sandbox fallback for local development / explicit test environments
  return {
    verified: true,
    orderId: req.orderId,
    paymentId: req.razorpayPaymentId || `pay_sim_${Date.now()}`,
    gateway: (req.paymentMethod as any) || 'UPI_Direct',
    isSandbox: true,
    message: 'Payment processed in development sandbox mode (configure RAZORPAY_KEY_SECRET for live verification).',
  };
}

export function validateShippingAddress(addr: unknown): { ok: true; value: ShippingAddress } | { ok: false; error: string } {
  if (!addr || typeof addr !== 'object') {
    return { ok: false, error: 'Shipping address is required.' };
  }
  const raw = addr as Record<string, unknown>;
  const fullName = typeof raw.fullName === 'string' ? raw.fullName.trim() : '';
  const phone = typeof raw.phone === 'string' ? raw.phone.trim() : '';
  const addressLine1 = typeof raw.addressLine1 === 'string' ? raw.addressLine1.trim() : '';
  const addressLine2 = typeof raw.addressLine2 === 'string' ? raw.addressLine2.trim() : undefined;
  const city = typeof raw.city === 'string' ? raw.city.trim() : '';
  const state = typeof raw.state === 'string' ? raw.state.trim() : '';
  const postalCode = typeof raw.postalCode === 'string' ? raw.postalCode.replace(/\D/g, '') : '';
  const country = typeof raw.country === 'string' && raw.country.trim() ? raw.country.trim() : 'India';

  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, error: 'Full name must be between 2 and 120 characters.' };
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 13) {
    return { ok: false, error: 'Enter a valid 10-digit Indian phone number.' };
  }
  if (addressLine1.length < 5 || addressLine1.length > 240) {
    return { ok: false, error: 'Street address must be at least 5 characters.' };
  }
  if (city.length < 2 || city.length > 100 || state.length < 2 || state.length > 100) {
    return { ok: false, error: 'City and state are required.' };
  }
  if (!/^[1-9][0-9]{5}$/.test(postalCode)) {
    return { ok: false, error: 'Enter a valid 6-digit Indian PIN code.' };
  }

  return {
    ok: true,
    value: {
      fullName,
      phone,
      addressLine1,
      ...(addressLine2 ? { addressLine2: addressLine2.slice(0, 240) } : {}),
      city,
      state,
      postalCode,
      country: country.slice(0, 60),
    },
  };
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  webhookSecret?: string
): { ok: boolean; reason?: string } {
  const secret = (webhookSecret ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim();
  if (!secret) {
    return { ok: false, reason: 'secret-missing' };
  }
  const providedHex = (signatureHeader || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) {
    return { ok: false, reason: 'invalid-signature' };
  }
  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(providedHex, 'hex');
  const match = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
  return match ? { ok: true } : { ok: false, reason: 'signature-mismatch' };
}

export function checkRazorpayKeyMode(): {
  configured: boolean;
  isLiveKey: boolean;
  isTestKey: boolean;
  livePaymentsEnabled: boolean;
} {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const configured = Boolean(keyId && keySecret);
  return {
    configured,
    isLiveKey: keyId.startsWith('rzp_live_'),
    isTestKey: keyId.startsWith('rzp_test_'),
    livePaymentsEnabled: process.env.ENABLE_LIVE_PAYMENTS === 'true',
  };
}

export interface CheckoutPaymentPolicy {
  onlinePaymentsEnabled: boolean;
  codEnabled: boolean;
  checkoutEnabled: boolean;
  razorpayConfigured: boolean;
  razorpayMode: 'disabled' | 'test' | 'live' | 'live-locked';
  livePaymentsEnabled: boolean;
  paymentMethods: {
    card: boolean;
    upiNetbanking: boolean;
    cod: boolean;
  };
}

export function getCheckoutPaymentPolicy(): CheckoutPaymentPolicy {
  const keyMode = checkRazorpayKeyMode();
  const razorpayMode: CheckoutPaymentPolicy['razorpayMode'] = !keyMode.configured
    ? 'disabled'
    : keyMode.isTestKey
    ? 'test'
    : keyMode.livePaymentsEnabled
    ? 'live'
    : 'live-locked';
  const onlinePaymentsEnabled =
    keyMode.configured && (keyMode.isTestKey || (keyMode.isLiveKey && keyMode.livePaymentsEnabled));
  // Cash on Delivery is disabled by default until explicitly enabled via ENABLE_COD=true.
  const codEnabled = process.env.ENABLE_COD === 'true';

  return {
    onlinePaymentsEnabled,
    codEnabled,
    checkoutEnabled: onlinePaymentsEnabled || codEnabled,
    razorpayConfigured: keyMode.configured,
    razorpayMode,
    livePaymentsEnabled: keyMode.livePaymentsEnabled,
    paymentMethods: {
      card: onlinePaymentsEnabled,
      upiNetbanking: onlinePaymentsEnabled,
      cod: codEnabled,
    },
  };
}

export async function createRazorpayOrderOnServer(input: {
  orderNumber: string;
  amountInr: number;
  notes?: Record<string, string>;
}): Promise<
  | { ok: true; razorpayOrderId: string; keyId: string; amountPaise: number; currency: 'INR'; mode: 'test' | 'live' }
  | { ok: false; status: number; error: string }
> {
  const modeInfo = checkRazorpayKeyMode();
  if (!modeInfo.configured) {
    return { ok: false, status: 503, error: 'Razorpay credentials are not configured on this environment.' };
  }
  if (!modeInfo.livePaymentsEnabled && !modeInfo.isTestKey) {
    return {
      ok: false,
      status: 403,
      error: 'Live Razorpay payments are locked because ENABLE_LIVE_PAYMENTS is false. Use rzp_test_ credentials for test mode.',
    };
  }
  const amountPaise = Math.round(Number(input.amountInr) * 100);
  if (!Number.isInteger(amountPaise) || amountPaise < 100) {
    return { ok: false, status: 400, error: 'Order amount must be at least ₹1.00 for Razorpay order creation.' };
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const auth = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');

  try {
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: input.orderNumber.slice(0, 40),
        notes: input.notes || {},
      }),
    });
    if (!res.ok) {
      return { ok: false, status: 502, error: 'Failed to create payment order with Razorpay.' };
    }
    const data = (await res.json()) as { id?: string; amount?: number };
    if (!data.id) {
      return { ok: false, status: 502, error: 'Invalid response received from Razorpay order API.' };
    }
    return {
      ok: true,
      razorpayOrderId: data.id,
      keyId,
      amountPaise: typeof data.amount === 'number' ? data.amount : amountPaise,
      currency: 'INR',
      mode: modeInfo.isTestKey ? 'test' : 'live',
    };
  } catch {
    return { ok: false, status: 502, error: 'Unable to reach Razorpay API.' };
  }
}
