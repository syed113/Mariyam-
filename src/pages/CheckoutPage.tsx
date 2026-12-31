import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Grid,
  Card,
  TextField,
  Button,
  RadioGroup,
  FormControlLabel,
  Radio,
  Divider,
  Paper,
  Alert,
  Chip,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import PaymentsIcon from '@mui/icons-material/Payments';
import { useStore } from '../context/StoreContext';
import { ShippingAddress, Order } from '../types';
import { formatCurrency } from '../utils/format';

type PaymentOption = 'Credit/Debit Card' | 'UPI / Netbanking' | 'Cash on Delivery';

interface CheckoutConfig {
  environment: string;
  databaseConfigured: boolean;
  paymentsEnabled: boolean;
  onlinePaymentsEnabled: boolean;
  codEnabled: boolean;
  checkoutEnabled: boolean;
  paymentMethods: {
    card: boolean;
    upiNetbanking: boolean;
    cod: boolean;
  };
  reachable: boolean;
}

interface PincodeStatus {
  serviceable: boolean;
  codAvailable: boolean;
  isExpressAvailable: boolean;
  city?: string;
}

const EXPRESS_FEE = 150;
const FREE_SHIPPING_THRESHOLD = 999;
const FLAT_SHIPPING_FEE = 99;

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const { cart, cartSubtotal, cartDiscount, appliedPromo, createOrder, user } = useStore();

  const [address, setAddress] = useState<ShippingAddress>(
    user.address || {
      fullName: '',
      phone: '',
      addressLine1: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'India',
    }
  );

  const [shippingMethod, setShippingMethod] = useState<'standard' | 'express'>('standard');
  const [paymentMethod, setPaymentMethod] = useState<PaymentOption>('Cash on Delivery');

  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Fail closed until the backend explicitly confirms which payment methods are enabled.
  const [backendStatus, setBackendStatus] = useState<CheckoutConfig>({
    environment: 'preview',
    databaseConfigured: false,
    paymentsEnabled: false,
    onlinePaymentsEnabled: false,
    codEnabled: false,
    checkoutEnabled: false,
    paymentMethods: { card: false, upiNetbanking: false, cod: false },
    reachable: false,
  });
  const [configLoaded, setConfigLoaded] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState<PincodeStatus | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  // Stable idempotency key per cart + checkout snapshot to prevent duplicate submissions.
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);

  useEffect(() => {
    fetch('/api/config/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          const onlineEnabled = Boolean(data.onlinePaymentsEnabled ?? data.paymentsEnabled);
          const codEnabled = Boolean(data.codEnabled);
          const methods = {
            card: Boolean(data.paymentMethods?.card ?? onlineEnabled),
            upiNetbanking: Boolean(data.paymentMethods?.upiNetbanking ?? onlineEnabled),
            cod: Boolean(data.paymentMethods?.cod ?? codEnabled),
          };
          setBackendStatus({
            environment: typeof data.environment === 'string' ? data.environment : 'preview',
            databaseConfigured: Boolean(data.databaseConfigured),
            paymentsEnabled: onlineEnabled,
            onlinePaymentsEnabled: onlineEnabled,
            codEnabled,
            checkoutEnabled: Boolean(data.checkoutEnabled ?? (onlineEnabled || codEnabled)),
            paymentMethods: methods,
            reachable: true,
          });
          if (methods.cod) setPaymentMethod('Cash on Delivery');
          else if (methods.card) setPaymentMethod('Credit/Debit Card');
          else if (methods.upiNetbanking) setPaymentMethod('UPI / Netbanking');
        }
      })
      .catch(() => {
        // Keep fail-closed defaults when backend is unreachable
      })
      .finally(() => setConfigLoaded(true));
  }, []);

  useEffect(() => {
    const cleanPin = (address.postalCode || '').replace(/\D/g, '');
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      setPincodeStatus(null);
      return;
    }
    const timer = setTimeout(() => {
      fetch('/api/pincode/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pincode: cleanPin }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && typeof data.serviceable === 'boolean') {
            setPincodeStatus({
              serviceable: Boolean(data.serviceable),
              codAvailable: Boolean(data.codAvailable),
              isExpressAvailable: Boolean(data.isExpressAvailable),
              city: typeof data.city === 'string' ? data.city : undefined,
            });
            if (!data.isExpressAvailable) {
              setShippingMethod('standard');
            }
          }
        })
        .catch(() => setPincodeStatus(null));
    }, 250);
    return () => clearTimeout(timer);
  }, [address.postalCode]);

  const expressAllowed = pincodeStatus ? pincodeStatus.isExpressAvailable : true;
  const effectiveShippingMethod = shippingMethod === 'express' && expressAllowed ? 'express' : 'standard';

  const baseShipping = cartSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : cartSubtotal > 0 ? FLAT_SHIPPING_FEE : 0;
  const expressSurcharge = effectiveShippingMethod === 'express' && cartSubtotal > 0 ? EXPRESS_FEE : 0;
  const displayShipping = baseShipping + expressSurcharge;
  const displayTotal = Math.max(0, cartSubtotal - cartDiscount + displayShipping);

  const selectedMethodEnabled =
    paymentMethod === 'Cash on Delivery'
      ? backendStatus.paymentMethods.cod
      : paymentMethod === 'Credit/Debit Card'
      ? backendStatus.paymentMethods.card
      : backendStatus.paymentMethods.upiNetbanking;

  const canSubmit =
    configLoaded &&
    backendStatus.reachable &&
    backendStatus.checkoutEnabled &&
    selectedMethodEnabled &&
    !submitting &&
    !(pincodeStatus && !pincodeStatus.serviceable) &&
    !(paymentMethod === 'Cash on Delivery' && pincodeStatus && !pincodeStatus.codAvailable);

  const snapshotSignature = useMemo(
    () =>
      JSON.stringify({
        items: cart.map((c) => [c.productId, c.quantity, c.selectedShade?.id || '']),
        promo: appliedPromo?.code || '',
        shipping: effectiveShippingMethod,
        payment: paymentMethod,
        pin: (address.postalCode || '').replace(/\D/g, ''),
      }),
    [cart, appliedPromo?.code, effectiveShippingMethod, paymentMethod, address.postalCode]
  );

  if (cart.length === 0 && !confirmedOrder) {
    return (
      <Box sx={{ py: 12, textAlign: 'center', minHeight: '70vh', bgcolor: '#FAF8F5' }}>
        <Container maxWidth="sm">
          <Typography variant="h4" sx={{ fontWeight: 700, mb: 2 }}>
            Your shopping bag is empty
          </Typography>
          <Typography variant="body2" sx={{ color: '#666', mb: 3 }}>
            Add luxury items from our collection before proceeding to checkout.
          </Typography>
          <Button component={Link} to="/shop" variant="contained" sx={{ borderRadius: 2, fontWeight: 700 }}>
            Return to Shop
          </Button>
        </Container>
      </Box>
    );
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    // Fail closed if checkout or the chosen payment method is disabled on the server.
    if (!configLoaded || !backendStatus.reachable || !backendStatus.checkoutEnabled || !selectedMethodEnabled) {
      setErrorMsg(
        'Checkout payments are currently disabled in this preview environment. No order has been placed and no payment has been charged.'
      );
      return;
    }

    const cleanPhone = (address.phone || '').replace(/\D/g, '');
    const cleanPin = (address.postalCode || '').replace(/\D/g, '');
    if (
      !address.fullName.trim() ||
      address.fullName.trim().length < 2 ||
      cleanPhone.length < 10 ||
      cleanPhone.length > 13 ||
      address.addressLine1.trim().length < 5 ||
      !address.city.trim() ||
      !address.state.trim() ||
      !/^[1-9][0-9]{5}$/.test(cleanPin)
    ) {
      setErrorMsg('Please complete all required shipping fields with a valid 10-digit Indian phone number and 6-digit PIN code.');
      return;
    }

    if (pincodeStatus && !pincodeStatus.serviceable) {
      setErrorMsg('Delivery is not currently serviceable for this PIN code.');
      return;
    }
    if (paymentMethod === 'Cash on Delivery' && pincodeStatus && !pincodeStatus.codAvailable) {
      setErrorMsg('Cash on Delivery is not available for this PIN code.');
      return;
    }

    if (!idempotencyRef.current || idempotencyRef.current.signature !== snapshotSignature) {
      const key =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `mm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      idempotencyRef.current = { signature: snapshotSignature, key };
    }

    setSubmitting(true);
    try {
      const token = sessionStorage.getItem('mm_customer_token') || '';
      const res = await fetch('/api/checkout/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyRef.current.key,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.productId,
            quantity: c.quantity,
            shadeId: c.selectedShade?.id,
          })),
          promoCode: appliedPromo?.code,
          pincode: cleanPin,
          city: address.city.trim(),
          deliveryMethod: effectiveShippingMethod,
          shippingAddress: {
            ...address,
            postalCode: cleanPin,
          },
          paymentMethod,
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        id?: string;
        orderNumber?: string;
        subtotal?: number;
        shipping?: number;
        discount?: number;
        total?: number;
        status?: Order['status'];
        paymentStatus?: Order['paymentStatus'];
        persistedTo?: string;
      };

      // Never fall back to fabricating local orders or clearing the cart on any non-2xx response.
      if (!res.ok || !body.id || !body.orderNumber) {
        setErrorMsg(
          body.error || 'Checkout could not be completed. Your shopping bag has been kept intact and nothing was charged.'
        );
        return;
      }

      const newOrder = createOrder({
        shippingAddress: { ...address, postalCode: cleanPin },
        paymentMethod,
        shippingMethod: effectiveShippingMethod,
        serverOrder: body,
      });
      idempotencyRef.current = null;
      setConfirmedOrder(newOrder);
      navigate(`/order/${newOrder.id}`);
    } catch {
      setErrorMsg(
        'Unable to reach the checkout server. Your shopping bag has been kept intact and no payment has been charged.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <Box sx={{ py: 10, bgcolor: '#FAF8F5', minHeight: '80vh', display: 'flex', alignItems: 'center' }}>
        <Container maxWidth="md">
          <Paper
            sx={{
              p: { xs: 4, md: 6 },
              borderRadius: 4,
              textAlign: 'center',
              bgcolor: '#ffffff',
              border: '1px solid rgba(183, 110, 121, 0.25)',
              boxShadow: '0 16px 50px rgba(183, 110, 121, 0.1)',
            }}
          >
            <CheckCircleIcon sx={{ fontSize: 72, color: '#B76E79', mb: 1.5 }} />
            <Typography variant="overline" sx={{ color: '#8C4852', fontWeight: 700, letterSpacing: '0.2em' }}>
              {confirmedOrder.paymentStatus === 'Paid'
                ? 'Payment Verified'
                : confirmedOrder.paymentStatus === 'Pending COD'
                ? 'Order Recorded — Cash on Delivery Pending'
                : 'Order Saved — Payment Pending'}
            </Typography>
            <Typography variant="h3" sx={{ fontWeight: 700, color: '#1a1a1a', mt: 0.5, mb: 1 }}>
              Order #{confirmedOrder.orderNumber}
            </Typography>
            <Typography variant="body1" sx={{ color: '#666', maxWidth: 560, mx: 'auto', mb: 4, lineHeight: 1.7 }}>
              {confirmedOrder.paymentStatus === 'Paid'
                ? 'Your server-verified payment has been confirmed.'
                : confirmedOrder.paymentStatus === 'Pending COD'
                ? 'No online payment was taken. Payment will be collected upon delivery.'
                : 'No payment has been charged yet.'}
            </Typography>
            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, flexWrap: 'wrap' }}>
              <Button variant="contained" onClick={() => navigate('/account?tab=orders')} sx={{ borderRadius: 2, px: 4, py: 1.3, fontWeight: 700 }}>
                View Orders In My Account
              </Button>
              <Button component={Link} to="/shop" variant="outlined" sx={{ borderRadius: 2, px: 3, py: 1.3, fontWeight: 700 }}>
                Continue Shopping
              </Button>
            </Box>
          </Paper>
        </Container>
      </Box>
    );
  }

  return (
    <Box sx={{ py: { xs: 4, md: 8 }, bgcolor: '#FAF8F5', minHeight: '85vh' }}>
      <Container maxWidth="xl">
        <Box sx={{ mb: 4, textAlign: 'center' }}>
          <Typography variant="overline" sx={{ color: '#B76E79', fontWeight: 700, letterSpacing: '0.2em' }}>
            {backendStatus.checkoutEnabled ? 'Secure Checkout' : 'Preview Testing Mode'}
          </Typography>
          <Typography variant="h2" sx={{ fontSize: { xs: '2.2rem', md: '3.2rem' }, fontWeight: 700, color: '#1a1a1a', mt: 0.5 }}>
            Checkout
          </Typography>
        </Box>

        <Alert severity={backendStatus.checkoutEnabled ? 'info' : 'warning'} sx={{ mb: 4, maxWidth: 960, mx: 'auto' }}>
          {!configLoaded ? (
            <>Checking payment gateway availability...</>
          ) : !backendStatus.reachable ? (
            <>
              <strong>Payments Unavailable:</strong> Unable to verify checkout status with the server. Order submission is disabled so no false orders or charges can occur.
            </>
          ) : !backendStatus.checkoutEnabled ? (
            <>
              <strong>Preview Testing Mode — Payments Unavailable:</strong> Live and test payments (Card, UPI, Net Banking, and Cash on Delivery) are intentionally disabled in this preview environment. You can review shipping and totals, but no order can be submitted and nothing will be charged.
            </>
          ) : !backendStatus.onlinePaymentsEnabled && backendStatus.codEnabled ? (
            <>
              <strong>Online Payments Disabled:</strong> Card, UPI, and Net Banking are unavailable in this environment. Only verified Cash on Delivery orders (payable upon delivery) are enabled for eligible PIN codes.
            </>
          ) : (
            <>
              <strong>{backendStatus.environment === 'preview' ? 'Test Mode:' : 'Checkout:'}</strong>{' '}
              Orders and pricing are validated server-side. No raw card details are collected on this page.
            </>
          )}
        </Alert>

        {errorMsg && (
          <Alert severity="error" sx={{ mb: 4, maxWidth: 960, mx: 'auto' }}>
            {errorMsg}
          </Alert>
        )}

        <Grid container spacing={{ xs: 3, md: 5 }}>
          {/* Left Form: Shipping & Payment */}
          <Grid item xs={12} md={7}>
            <Card sx={{ p: { xs: 2.5, sm: 3, md: 5 }, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid rgba(183, 110, 121, 0.2)' }}>
              <Box component="form" onSubmit={handlePlaceOrder} noValidate>
                {/* 1. Shipping Details */}
                <Typography variant="h5" sx={{ fontWeight: 700, color: '#1a1a1a', mb: 3 }}>
                  1. Shipping & Contact Details
                </Typography>

                <Grid container spacing={2.5} sx={{ mb: 4 }}>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Full Legal Name"
                      value={address.fullName}
                      onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                      required
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Phone Number"
                      value={address.phone}
                      onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                      required
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Street Address / Suite"
                      value={address.addressLine1}
                      onChange={(e) => setAddress({ ...address, addressLine1: e.target.value })}
                      required
                    />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField
                      fullWidth
                      size="small"
                      label="City"
                      value={address.city}
                      onChange={(e) => setAddress({ ...address, city: e.target.value })}
                      required
                    />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField
                      fullWidth
                      size="small"
                      label="State"
                      value={address.state}
                      onChange={(e) => setAddress({ ...address, state: e.target.value })}
                      required
                    />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Postal / ZIP Code"
                      value={address.postalCode}
                      onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                      helperText={
                        pincodeStatus
                          ? pincodeStatus.serviceable
                            ? pincodeStatus.isExpressAvailable
                              ? 'Serviceable · Express eligible'
                              : 'Serviceable · Standard only'
                            : 'Not serviceable'
                          : undefined
                      }
                      error={Boolean(pincodeStatus && !pincodeStatus.serviceable)}
                      required
                    />
                  </Grid>
                </Grid>

                <Divider sx={{ mb: 4 }} />

                {/* 2. Delivery Speed */}
                <Typography variant="h5" sx={{ fontWeight: 700, color: '#1a1a1a', mb: 2 }}>
                  2. Delivery Speed
                </Typography>

                <RadioGroup
                  value={effectiveShippingMethod}
                  onChange={(e) => setShippingMethod(e.target.value as 'standard' | 'express')}
                  sx={{ mb: 4 }}
                >
                  <Paper
                    sx={{
                      p: 1.5,
                      mb: 1.5,
                      borderRadius: 2,
                      border: effectiveShippingMethod === 'standard' ? '2px solid #B76E79' : '1px solid #ddd',
                      bgcolor: effectiveShippingMethod === 'standard' ? 'rgba(183, 110, 121, 0.05)' : '#fff',
                    }}
                  >
                    <FormControlLabel
                      value="standard"
                      control={<Radio sx={{ color: '#B76E79', '&.Mui-checked': { color: '#B76E79' } }} />}
                      label={
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', gap: 1 }}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                              {cartSubtotal >= FREE_SHIPPING_THRESHOLD ? 'Complimentary Standard Delivery' : 'Standard Delivery'} (3–4 Business Days)
                            </Typography>
                            <Typography sx={{ color: '#777', fontSize: '0.78rem' }}>
                              {cartSubtotal >= FREE_SHIPPING_THRESHOLD ? 'Thermal insulated packaging' : 'Free on orders ₹999+ · Thermal insulated packaging'}
                            </Typography>
                          </Box>
                          <Typography sx={{ fontWeight: 700, color: cartSubtotal >= FREE_SHIPPING_THRESHOLD ? '#2E7D32' : '#1a1a1a', whiteSpace: 'nowrap' }}>
                            {cartSubtotal >= FREE_SHIPPING_THRESHOLD ? 'FREE' : formatCurrency(FLAT_SHIPPING_FEE)}
                          </Typography>
                        </Box>
                      }
                      sx={{ width: '100%', m: 0, '& .MuiFormControlLabel-label': { flex: 1, minWidth: 0 } }}
                    />
                  </Paper>
                  <Paper
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      opacity: expressAllowed ? 1 : 0.6,
                      border: effectiveShippingMethod === 'express' ? '2px solid #B76E79' : '1px solid #ddd',
                      bgcolor: effectiveShippingMethod === 'express' ? 'rgba(183, 110, 121, 0.05)' : '#fff',
                    }}
                  >
                    <FormControlLabel
                      value="express"
                      disabled={!expressAllowed}
                      control={<Radio sx={{ color: '#B76E79', '&.Mui-checked': { color: '#B76E79' } }} />}
                      label={
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', gap: 1 }}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                              VIP Next-Day Priority Courier (1 Business Day)
                            </Typography>
                            <Typography sx={{ color: '#777', fontSize: '0.78rem' }}>
                              {expressAllowed
                                ? 'Direct dispatch from Bengaluru / Bhopal Fulfilment Center'
                                : 'Not available for this PIN code'}
                            </Typography>
                          </Box>
                          <Typography sx={{ fontWeight: 700, color: '#1a1a1a', whiteSpace: 'nowrap' }}>
                            {expressAllowed ? `+₹${EXPRESS_FEE}` : 'N/A'}
                          </Typography>
                        </Box>
                      }
                      sx={{ width: '100%', m: 0, '& .MuiFormControlLabel-label': { flex: 1, minWidth: 0 } }}
                    />
                  </Paper>
                </RadioGroup>

                <Divider sx={{ mb: 4 }} />

                {/* 3. Payment Method */}
                <Typography variant="h5" sx={{ fontWeight: 700, color: '#1a1a1a', mb: 2 }}>
                  3. Payment Method
                </Typography>

                <RadioGroup
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentOption)}
                  sx={{ mb: 3 }}
                >
                  <Paper
                    sx={{
                      p: 1.5,
                      mb: 1.5,
                      borderRadius: 2,
                      opacity: backendStatus.paymentMethods.card ? 1 : 0.65,
                      border: paymentMethod === 'Credit/Debit Card' && backendStatus.paymentMethods.card ? '2px solid #B76E79' : '1px solid #ddd',
                      bgcolor: paymentMethod === 'Credit/Debit Card' && backendStatus.paymentMethods.card ? 'rgba(183, 110, 121, 0.05)' : '#fafafa',
                    }}
                  >
                    <FormControlLabel
                      value="Credit/Debit Card"
                      disabled={!backendStatus.paymentMethods.card}
                      control={<Radio sx={{ color: '#B76E79', '&.Mui-checked': { color: '#B76E79' } }} />}
                      label={
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, width: '100%' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <CreditCardIcon sx={{ color: backendStatus.paymentMethods.card ? '#B76E79' : '#999' }} />
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                              Credit or Debit Card (Visa, Mastercard, Amex)
                            </Typography>
                          </Box>
                          {!backendStatus.paymentMethods.card && (
                            <Chip label="Unavailable in Preview" size="small" variant="outlined" sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                          )}
                        </Box>
                      }
                      sx={{ width: '100%', m: 0, '& .MuiFormControlLabel-label': { flex: 1, minWidth: 0 } }}
                    />
                  </Paper>

                  <Paper
                    sx={{
                      p: 1.5,
                      mb: 1.5,
                      borderRadius: 2,
                      opacity: backendStatus.paymentMethods.upiNetbanking ? 1 : 0.65,
                      border: paymentMethod === 'UPI / Netbanking' && backendStatus.paymentMethods.upiNetbanking ? '2px solid #B76E79' : '1px solid #ddd',
                      bgcolor: paymentMethod === 'UPI / Netbanking' && backendStatus.paymentMethods.upiNetbanking ? 'rgba(183, 110, 121, 0.05)' : '#fafafa',
                    }}
                  >
                    <FormControlLabel
                      value="UPI / Netbanking"
                      disabled={!backendStatus.paymentMethods.upiNetbanking}
                      control={<Radio sx={{ color: '#B76E79', '&.Mui-checked': { color: '#B76E79' } }} />}
                      label={
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, width: '100%' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <AccountBalanceIcon sx={{ color: backendStatus.paymentMethods.upiNetbanking ? '#B76E79' : '#999' }} />
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                              UPI / Net Banking / Digital Wallets
                            </Typography>
                          </Box>
                          {!backendStatus.paymentMethods.upiNetbanking && (
                            <Chip label="Unavailable in Preview" size="small" variant="outlined" sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                          )}
                        </Box>
                      }
                      sx={{ width: '100%', m: 0, '& .MuiFormControlLabel-label': { flex: 1, minWidth: 0 } }}
                    />
                  </Paper>

                  <Paper
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      opacity: backendStatus.paymentMethods.cod ? 1 : 0.65,
                      border: paymentMethod === 'Cash on Delivery' && backendStatus.paymentMethods.cod ? '2px solid #B76E79' : '1px solid #ddd',
                      bgcolor: paymentMethod === 'Cash on Delivery' && backendStatus.paymentMethods.cod ? 'rgba(183, 110, 121, 0.05)' : '#fafafa',
                    }}
                  >
                    <FormControlLabel
                      value="Cash on Delivery"
                      disabled={!backendStatus.paymentMethods.cod}
                      control={<Radio sx={{ color: '#B76E79', '&.Mui-checked': { color: '#B76E79' } }} />}
                      label={
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, width: '100%' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <PaymentsIcon sx={{ color: backendStatus.paymentMethods.cod ? '#B76E79' : '#999' }} />
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                              Cash on Delivery (Pay upon arrival)
                            </Typography>
                          </Box>
                          {!backendStatus.paymentMethods.cod && (
                            <Chip label="Disabled in Preview" size="small" variant="outlined" sx={{ fontSize: '0.7rem', fontWeight: 700 }} />
                          )}
                        </Box>
                      }
                      sx={{ width: '100%', m: 0, '& .MuiFormControlLabel-label': { flex: 1, minWidth: 0 } }}
                    />
                  </Paper>
                </RadioGroup>

                {/* Raw card number, expiry, and CVC inputs are intentionally NEVER rendered or collected here. */}
                <Box sx={{ p: 2, bgcolor: '#FAF8F5', borderRadius: 2, mb: 4, border: '1px solid #e8e0d7' }}>
                  <Typography variant="body2" sx={{ color: '#555', fontSize: '0.82rem' }}>
                    {backendStatus.onlinePaymentsEnabled
                      ? 'Online payments are processed exclusively through Razorpay\'s PCI-compliant hosted checkout. Mariyam Maquillage never collects or stores your card number, expiry, or CVC.'
                      : 'No card number, expiry date, or CVC is collected on this page. Payments are disabled in this preview release — nothing will be charged.'}
                  </Typography>
                </Box>

                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  size="large"
                  fullWidth
                  disabled={!canSubmit}
                  startIcon={<LockOutlinedIcon />}
                  sx={{
                    py: 1.8,
                    borderRadius: 2,
                    fontWeight: 700,
                    fontSize: { xs: '0.85rem', sm: '1rem' },
                    letterSpacing: '0.06em',
                    '&.Mui-disabled': {
                      background: '#EAE4DE',
                      color: '#5A4E48',
                      border: '1px solid #CFC6BE',
                    },
                  }}
                >
                  {submitting
                    ? 'Validating Order...'
                    : !configLoaded
                    ? 'Checking Payment Status...'
                    : !backendStatus.reachable || !backendStatus.checkoutEnabled
                    ? 'Payments Unavailable in Preview'
                    : paymentMethod === 'Cash on Delivery'
                    ? `Place COD Order · ${formatCurrency(displayTotal)}`
                    : `Continue to Payment · ${formatCurrency(displayTotal)}`}
                </Button>
              </Box>
            </Card>
          </Grid>

          {/* Right Summary Sidebar */}
          <Grid item xs={12} md={5}>
            <Box sx={{ position: { md: 'sticky' }, top: { md: 100 } }}>
              <Card sx={{ p: { xs: 2.5, sm: 3.5 }, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid rgba(183, 110, 121, 0.2)' }}>
                <Typography variant="h5" sx={{ fontWeight: 700, mb: 2.5 }}>
                  Order Summary ({cart.length} {cart.length === 1 ? 'item' : 'items'})
                </Typography>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 3, maxHeight: 280, overflowY: 'auto', pr: 1 }}>
                  {cart.map((item) => (
                    <Box key={item.id} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                        <Box component="img" src={item.image} alt={item.name} sx={{ width: 48, height: 48, borderRadius: 1.5, objectFit: 'contain', bgcolor: '#fff', p: 0.5, border: '1px solid rgba(0,0,0,0.08)', flexShrink: 0 }} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>
                            {item.name}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#777' }}>
                            Qty: {item.quantity} {item.selectedShade ? `· ${item.selectedShade.name}` : ''}
                          </Typography>
                        </Box>
                      </Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {formatCurrency(item.price * item.quantity)}
                      </Typography>
                    </Box>
                  ))}
                </Box>

                <Divider sx={{ mb: 2 }} />

                {appliedPromo && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1, color: '#2E7D32' }}>
                    <Typography variant="body2">Promo Code ({appliedPromo.code})</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>-{formatCurrency(cartDiscount)}</Typography>
                  </Box>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2" sx={{ color: '#666' }}>Subtotal</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatCurrency(cartSubtotal)}</Typography>
                </Box>

                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                  <Typography variant="body2" sx={{ color: '#666' }}>
                    {effectiveShippingMethod === 'express' ? 'VIP Next-Day Shipping' : 'Standard Shipping'}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {displayShipping === 0 ? 'FREE' : formatCurrency(displayShipping)}
                  </Typography>
                </Box>

                <Divider sx={{ mb: 2 }} />

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    {backendStatus.checkoutEnabled ? 'Estimated Total' : 'Preview Total'}
                  </Typography>
                  <Typography variant="h4" sx={{ fontWeight: 700, color: '#B76E79', fontSize: { xs: '1.6rem', sm: '2rem' } }}>
                    {formatCurrency(displayTotal)}
                  </Typography>
                </Box>
              </Card>
            </Box>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
};
