import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Grid,
  Paper,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Button,
  TextField,
  Chip,
  Card,
  Alert,
  Stepper,
  Step,
  StepLabel,
  CircularProgress,
} from '@mui/material';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import FaceRetouchingNaturalOutlinedIcon from '@mui/icons-material/FaceRetouchingNaturalOutlined';
import FavoriteBorderOutlinedIcon from '@mui/icons-material/FavoriteBorderOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import StarsOutlinedIcon from '@mui/icons-material/StarsOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/product/ProductCard';
import { formatCurrency } from '../utils/format';

interface LiveUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  rewardPoints: number;
  loyaltyTier: 'Glow' | 'Luxe' | 'Elite';
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

interface LiveOrderSummary {
  id: string;
  order_number: string;
  status: string;
  payment_method: string;
  payment_status: string;
  total_inr: number;
  tracking_number?: string | null;
  estimated_delivery?: string | null;
  created_at?: string;
}

interface LiveOrderDetail extends LiveOrderSummary {
  items?: Array<{
    id: string;
    product_id: string;
    product_name: string;
    selected_shade?: string | null;
    quantity: number;
    unit_price_inr: number;
  }>;
  tracking_steps?: Array<{
    title: string;
    date: string;
    completed: boolean;
    description?: string;
  }>;
}

interface LiveAddress {
  id: string;
  full_name: string;
  phone: string;
  address_line1: string;
  address_line2?: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  is_default: boolean;
}

interface LiveBeautyProfile {
  skin_type?: string | null;
  skin_tone?: string | null;
  undertone?: string | null;
  concerns?: string[] | null;
  preferred_style?: string | null;
  budget_range?: string | null;
}

const EMPTY_ADDRESS_FORM = {
  fullName: '',
  phone: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
  isDefault: true,
};

const REAL_PROMO_VOUCHERS = [
  { min: 'No minimum', reward: '10% Welcome Code', code: 'MARIYAM10' },
  { min: 'Min. ₹499', reward: '15% Off Beauty Lover Code', code: 'GLAM15' },
  { min: 'Min. ₹999', reward: '20% Off Launch Special', code: 'LUXE20' },
  { min: 'Min. ₹1,500', reward: '15% Loyalty Voucher', code: 'REWARD200' },
  { min: 'Min. ₹2,500', reward: '25% VIP Loyalty Voucher', code: 'REWARD500' },
];

export const AccountPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'dashboard';
  const [activeTab, setActiveTab] = useState(initialTab);

  const { products, replaceWishlistFromServer, resetCustomerLocalState } = useStore();

  const [authMode, setAuthMode] = useState<'none' | 'login' | 'register'>('none');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authMsg, setAuthMsg] = useState<{ severity: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [sessionChecked, setSessionChecked] = useState(false);
  const [dbConfigured, setDbConfigured] = useState<boolean | null>(null);
  const [liveUser, setLiveUser] = useState<LiveUser | null>(null);

  const [dataLoading, setDataLoading] = useState(false);
  const [dataErrors, setDataErrors] = useState<{
    orders?: string;
    wishlist?: string;
    addresses?: string;
    beauty?: string;
  }>({});

  const [liveOrders, setLiveOrders] = useState<LiveOrderSummary[]>([]);
  const [expandedOrder, setExpandedOrder] = useState<Record<string, LiveOrderDetail>>({});
  const [liveWishlistIds, setLiveWishlistIds] = useState<string[]>([]);
  const [liveAddresses, setLiveAddresses] = useState<LiveAddress[]>([]);
  const [liveBeautyProfile, setLiveBeautyProfile] = useState<LiveBeautyProfile | null>(null);

  const [profileForm, setProfileForm] = useState({ name: '', phone: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS_FORM);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressMsg, setAddressMsg] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab) setActiveTab(tab);
  }, [searchParams]);

  const handleTabChange = (tabKey: string) => {
    setActiveTab(tabKey);
    setSearchParams({ tab: tabKey });
  };

  const clearAuthenticatedState = useCallback(() => {
    setLiveUser(null);
    setLiveOrders([]);
    setExpandedOrder({});
    setLiveWishlistIds([]);
    setLiveAddresses([]);
    setLiveBeautyProfile(null);
    setDataErrors({});
    setProfileForm({ name: '', phone: '' });
    setAddressForm(EMPTY_ADDRESS_FORM);
    setEditingAddressId(null);
    resetCustomerLocalState();
  }, [resetCustomerLocalState]);

  const fetchAuthenticatedAccountData = useCallback(async (token: string) => {
    setDataLoading(true);
    const headers = { Authorization: `Bearer ${token}` };
    const nextErrors: {
      orders?: string;
      wishlist?: string;
      addresses?: string;
      beauty?: string;
    } = {};

    const [ordersRes, wishlistRes, addressesRes, beautyRes] = await Promise.allSettled([
      fetch('/api/orders/me', { headers }),
      fetch('/api/wishlist', { headers }),
      fetch('/api/addresses', { headers }),
      fetch('/api/profile/beauty', { headers }),
    ]);

    let unauthorized = false;

    if (ordersRes.status === 'fulfilled') {
      if (ordersRes.value.status === 401) unauthorized = true;
      else if (ordersRes.value.ok) {
        const body = (await ordersRes.value.json()) as { orders?: LiveOrderSummary[] };
        setLiveOrders(Array.isArray(body.orders) ? body.orders : []);
      } else {
        setLiveOrders([]);
        nextErrors.orders = 'Unable to load orders from the server right now.';
      }
    } else {
      setLiveOrders([]);
      nextErrors.orders = 'Network error while loading orders.';
    }

    if (wishlistRes.status === 'fulfilled') {
      if (wishlistRes.value.status === 401) unauthorized = true;
      else if (wishlistRes.value.ok) {
        const body = (await wishlistRes.value.json()) as { productIds?: string[] };
        const ids = Array.isArray(body.productIds) ? body.productIds : [];
        setLiveWishlistIds(ids);
        replaceWishlistFromServer(ids);
      } else {
        setLiveWishlistIds([]);
        replaceWishlistFromServer([]);
        nextErrors.wishlist = 'Unable to load wishlist from the server right now.';
      }
    } else {
      setLiveWishlistIds([]);
      replaceWishlistFromServer([]);
      nextErrors.wishlist = 'Network error while loading wishlist.';
    }

    if (addressesRes.status === 'fulfilled') {
      if (addressesRes.value.status === 401) unauthorized = true;
      else if (addressesRes.value.ok) {
        const body = (await addressesRes.value.json()) as { addresses?: LiveAddress[] };
        setLiveAddresses(Array.isArray(body.addresses) ? body.addresses : []);
      } else {
        setLiveAddresses([]);
        nextErrors.addresses = 'Unable to load saved addresses right now.';
      }
    } else {
      setLiveAddresses([]);
      nextErrors.addresses = 'Network error while loading saved addresses.';
    }

    if (beautyRes.status === 'fulfilled') {
      if (beautyRes.value.status === 401) unauthorized = true;
      else if (beautyRes.value.ok) {
        const body = (await beautyRes.value.json()) as { profile?: LiveBeautyProfile | null };
        setLiveBeautyProfile(body.profile || null);
      } else {
        setLiveBeautyProfile(null);
        nextErrors.beauty = 'Unable to load beauty profile right now.';
      }
    } else {
      setLiveBeautyProfile(null);
      nextErrors.beauty = 'Network error while loading beauty profile.';
    }

    if (unauthorized) {
      sessionStorage.removeItem('mm_customer_token');
      clearAuthenticatedState();
      setAuthMsg({ severity: 'info', text: 'Your session expired. Please sign in again.' });
    } else {
      setDataErrors(nextErrors);
    }
    setDataLoading(false);
  }, [clearAuthenticatedState, replaceWishlistFromServer]);

  // Verify backend config and active server-side session on mount
  useEffect(() => {
    let active = true;
    fetch('/api/config/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: { databaseConfigured?: boolean } | null) => {
        if (active && cfg && typeof cfg.databaseConfigured === 'boolean') {
          setDbConfigured(cfg.databaseConfigured);
        }
      })
      .catch(() => {});

    const token = sessionStorage.getItem('mm_customer_token');
    if (!token) {
      setSessionChecked(true);
      return;
    }

    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          sessionStorage.removeItem('mm_customer_token');
          clearAuthenticatedState();
          if (res.status === 503) {
            setAuthMsg({ severity: 'error', text: 'Account database is currently unavailable.' });
          }
          setSessionChecked(true);
          return;
        }
        const data = (await res.json()) as { user?: LiveUser };
        if (data.user) {
          setLiveUser(data.user);
          setProfileForm({ name: data.user.name, phone: data.user.phone || '' });
          await fetchAuthenticatedAccountData(token);
        } else {
          sessionStorage.removeItem('mm_customer_token');
          clearAuthenticatedState();
        }
        setSessionChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setAuthMsg({ severity: 'error', text: 'Unable to verify your session. Please retry.' });
        setSessionChecked(true);
      });

    return () => {
      active = false;
    };
  }, [clearAuthenticatedState, fetchAuthenticatedAccountData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    setAuthSubmitting(true);
    const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          authMode === 'register'
            ? { name: authName, email: authEmail, password: authPassword }
            : { email: authEmail, password: authPassword }
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; user?: LiveUser; token?: string };
      if (!res.ok) {
        setAuthMsg({
          severity: 'error',
          text:
            res.status === 503
              ? 'Customer accounts require the database to be connected. Please try again later.'
              : data.error || 'Authentication failed.',
        });
        setAuthSubmitting(false);
        return;
      }
      if (data.token && data.user) {
        resetCustomerLocalState();
        sessionStorage.setItem('mm_customer_token', data.token);
        setLiveUser(data.user);
        setProfileForm({ name: data.user.name, phone: data.user.phone || '' });
        setAuthMode('none');
        setAuthPassword('');
        setAuthName('');
        setAuthMsg({ severity: 'success', text: `Signed in as ${data.user.email}.` });
        await fetchAuthenticatedAccountData(data.token);
      }
    } catch {
      setAuthMsg({ severity: 'error', text: 'Unable to reach the authentication server.' });
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    const token = sessionStorage.getItem('mm_customer_token');
    if (token) {
      await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
      sessionStorage.removeItem('mm_customer_token');
    }
    clearAuthenticatedState();
    setAuthMode('login');
    setAuthMsg({ severity: 'info', text: 'You have been signed out and your session was revoked.' });
  };

  const handleRefreshAccount = async () => {
    const token = sessionStorage.getItem('mm_customer_token');
    if (!token) return;
    const meRes = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    if (meRes && meRes.ok) {
      const data = (await meRes.json()) as { user?: LiveUser };
      if (data.user) {
        setLiveUser(data.user);
        setProfileForm({ name: data.user.name, phone: data.user.phone || '' });
      }
    }
    await fetchAuthenticatedAccountData(token);
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = sessionStorage.getItem('mm_customer_token');
    if (!token) return;
    setProfileSaving(true);
    setAuthMsg(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: profileForm.name, phone: profileForm.phone.trim() || null }),
      });
      const body = (await res.json().catch(() => ({}))) as { user?: LiveUser; error?: string };
      if (!res.ok) {
        setAuthMsg({ severity: 'error', text: body.error || 'Failed to update profile.' });
      } else if (body.user) {
        setLiveUser(body.user);
        setProfileForm({ name: body.user.name, phone: body.user.phone || '' });
        setAuthMsg({ severity: 'success', text: 'Profile updated in database.' });
      }
    } catch {
      setAuthMsg({ severity: 'error', text: 'Network error while updating profile.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleAddressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = sessionStorage.getItem('mm_customer_token');
    if (!token) return;
    setAddressSaving(true);
    setAddressMsg(null);
    try {
      const url = editingAddressId ? `/api/addresses/${encodeURIComponent(editingAddressId)}` : '/api/addresses';
      const method = editingAddressId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(addressForm),
      });
      const body = (await res.json().catch(() => ({}))) as { address?: LiveAddress; error?: string };
      if (!res.ok) {
        setAddressMsg({ severity: 'error', text: body.error || 'Failed to save address.' });
      } else {
        setAddressMsg({ severity: 'success', text: editingAddressId ? 'Address updated.' : 'Address saved to your account.' });
        setAddressForm(EMPTY_ADDRESS_FORM);
        setEditingAddressId(null);
        await fetchAuthenticatedAccountData(token);
      }
    } catch {
      setAddressMsg({ severity: 'error', text: 'Network error while saving address.' });
    } finally {
      setAddressSaving(false);
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    const token = sessionStorage.getItem('mm_customer_token');
    if (!token) return;
    setAddressMsg(null);
    try {
      const res = await fetch(`/api/addresses/${encodeURIComponent(addressId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setAddressMsg({ severity: 'error', text: 'Failed to delete address.' });
        return;
      }
      setLiveAddresses((prev) => prev.filter((a) => a.id !== addressId));
      setAddressMsg({ severity: 'success', text: 'Address removed.' });
    } catch {
      setAddressMsg({ severity: 'error', text: 'Network error while removing address.' });
    }
  };

  const handleExpandOrder = async (orderId: string) => {
    if (expandedOrder[orderId]) {
      setExpandedOrder((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      return;
    }
    const token = sessionStorage.getItem('mm_customer_token');
    if (!token) return;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { order?: LiveOrderDetail };
      if (data.order) {
        setExpandedOrder((prev) => ({ ...prev, [orderId]: data.order! }));
      }
    } catch {
      // Leave collapsed on error without fabricating order details
    }
  };

  const handleRemoveWishlistItem = async (productId: string) => {
    const token = sessionStorage.getItem('mm_customer_token');
    if (!token) return;
    try {
      const res = await fetch(`/api/wishlist/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      setLiveWishlistIds((prev) => {
        const next = prev.filter((id) => id !== productId);
        replaceWishlistFromServer(next);
        return next;
      });
    } catch {
      // Keep current list on failure
    }
  };

  const wishlistedProducts = products.filter((p) => liveWishlistIds.includes(p.id));
  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    const dt = new Date(iso);
    return Number.isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <Box sx={{ py: { xs: 4, md: 8 }, bgcolor: '#FAF8F5', minHeight: '85vh' }}>
      <Container maxWidth="xl">
        {/* Header Greeting */}
        <Box sx={{ mb: 4 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Typography variant="overline" sx={{ color: '#B76E79', fontWeight: 700, letterSpacing: '0.15em' }}>
                My Atelier Portal
              </Typography>
              <Chip
                label={liveUser ? 'Verified Session' : 'Sign In Required'}
                size="small"
                sx={{
                  bgcolor: liveUser ? '#2E7D32' : '#1a1a1a',
                  color: liveUser ? '#fff' : '#D4A373',
                  fontWeight: 700,
                  fontSize: '0.7rem',
                }}
              />
            </Box>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {liveUser ? (
                <>
                  <Button size="small" variant="text" onClick={handleRefreshAccount} disabled={dataLoading}>
                    Refresh
                  </Button>
                  <Button size="small" variant="outlined" onClick={handleSignOut}>
                    Sign Out
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    size="small"
                    variant={authMode === 'login' ? 'contained' : 'outlined'}
                    onClick={() => setAuthMode(authMode === 'login' ? 'none' : 'login')}
                  >
                    Sign In
                  </Button>
                  <Button
                    size="small"
                    variant={authMode === 'register' ? 'contained' : 'outlined'}
                    onClick={() => setAuthMode(authMode === 'register' ? 'none' : 'register')}
                  >
                    Create Account
                  </Button>
                </>
              )}
            </Box>
          </Box>
          <Typography variant="h3" sx={{ fontWeight: 700, color: '#1a1a1a', fontSize: { xs: '1.75rem', md: '2.5rem' } }}>
            {liveUser ? `Welcome back, ${liveUser.name}` : 'Customer Account'}
          </Typography>
          <Typography variant="body2" sx={{ color: '#666' }}>
            {liveUser
              ? 'Viewing live records loaded exclusively from your authenticated account.'
              : 'Sign in or create an account to view your orders, saved addresses, wishlist, beauty profile, and loyalty rewards.'}
          </Typography>
        </Box>

        {authMsg && (
          <Alert severity={authMsg.severity} sx={{ mb: 3 }} onClose={() => setAuthMsg(null)}>
            {authMsg.text}
          </Alert>
        )}

        {!sessionChecked ? (
          <Paper sx={{ p: 6, textAlign: 'center', borderRadius: 3, bgcolor: '#fff' }}>
            <CircularProgress size={30} sx={{ color: '#B76E79', mb: 2 }} />
            <Typography variant="body2" sx={{ color: '#666' }}>
              Verifying account session...
            </Typography>
          </Paper>
        ) : !liveUser ? (
          <Paper sx={{ p: { xs: 3, md: 4 }, borderRadius: 3, bgcolor: '#fff', border: '1px solid rgba(183, 110, 121, 0.2)', maxWidth: 520 }}>
            <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
              {authMode === 'register' ? 'Create Customer Account' : 'Sign In to Your Account'}
            </Typography>
            <Typography variant="body2" sx={{ color: '#666', mb: 3 }}>
              {dbConfigured === false
                ? 'Customer accounts are temporarily unavailable until the database is connected.'
                : authMode === 'register'
                ? 'New accounts start on the Glow tier with 100 welcome loyalty points.'
                : 'Enter your registered email and password to access your private account.'}
            </Typography>
            <Box component="form" onSubmit={handleAuthSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {authMode === 'register' && (
                <TextField size="small" label="Full Name" required value={authName} onChange={(e) => setAuthName(e.target.value)} />
              )}
              <TextField size="small" label="Email" type="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} />
              <TextField
                size="small"
                label="Password"
                type="password"
                required
                inputProps={{ minLength: 8 }}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
              />
              <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={authSubmitting}
                  sx={{ fontWeight: 700 }}
                  onClick={() => {
                    if (authMode === 'none') setAuthMode('login');
                  }}
                >
                  {authSubmitting ? 'Please wait...' : authMode === 'register' ? 'Register' : 'Sign In'}
                </Button>
                <Button
                  variant="text"
                  onClick={() => {
                    setAuthMsg(null);
                    setAuthMode(authMode === 'register' ? 'login' : 'register');
                  }}
                >
                  {authMode === 'register' ? 'Already have an account? Sign In' : 'Need an account? Register'}
                </Button>
              </Box>
            </Box>
          </Paper>
        ) : (
          <Grid container spacing={4}>
            {/* Sidebar Menu */}
            <Grid item xs={12} md={3.5} lg={3}>
              <Paper
                elevation={0}
                sx={{
                  borderRadius: 3,
                  bgcolor: '#ffffff',
                  border: '1px solid rgba(183, 110, 121, 0.15)',
                  overflow: 'hidden',
                }}
              >
                <Box sx={{ p: 2.5, bgcolor: '#FAF8F5', borderBottom: '1px solid #f0eae4' }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {liveUser.name}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#777', wordBreak: 'break-word' }}>
                    {liveUser.email}
                  </Typography>
                </Box>

                <List sx={{ p: 1 }}>
                  {[
                    { key: 'dashboard', label: 'Dashboard Overview', icon: <DashboardOutlinedIcon /> },
                    {
                      key: 'orders',
                      label: `Orders & Tracking (${dataErrors.orders ? '—' : liveOrders.length})`,
                      icon: <ShoppingBagOutlinedIcon />,
                    },
                    { key: 'beauty-profile', label: 'My Beauty Profile', icon: <FaceRetouchingNaturalOutlinedIcon /> },
                    {
                      key: 'wishlist',
                      label: `Saved Wishlist (${dataErrors.wishlist ? '—' : liveWishlistIds.length})`,
                      icon: <FavoriteBorderOutlinedIcon />,
                    },
                    { key: 'addresses', label: 'Saved Addresses', icon: <LocationOnOutlinedIcon /> },
                    { key: 'rewards', label: 'Loyalty & Rewards', icon: <StarsOutlinedIcon /> },
                  ].map((item) => (
                    <ListItemButton
                      key={item.key}
                      selected={activeTab === item.key}
                      onClick={() => handleTabChange(item.key)}
                      sx={{
                        borderRadius: 2,
                        mb: 0.5,
                        '&.Mui-selected': {
                          bgcolor: 'rgba(183, 110, 121, 0.12)',
                          color: '#8C4852',
                          fontWeight: 700,
                          '& .MuiListItemIcon-root': { color: '#B76E79' },
                        },
                      }}
                    >
                      <ListItemIcon sx={{ minWidth: 38, color: '#666' }}>{item.icon}</ListItemIcon>
                      <ListItemText primary={item.label} primaryTypographyProps={{ fontSize: '0.88rem', fontWeight: 600 }} />
                    </ListItemButton>
                  ))}
                </List>
              </Paper>
            </Grid>

            {/* Tab Content Display */}
            <Grid item xs={12} md={8.5} lg={9}>
              {dataLoading && (
                <Alert severity="info" sx={{ mb: 3 }}>
                  Syncing your latest account data from the database...
                </Alert>
              )}

              {/* 1. Dashboard Tab */}
              {activeTab === 'dashboard' && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <Grid container spacing={3}>
                    <Grid item xs={12} sm={4}>
                      <Paper sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                        <Typography variant="caption" sx={{ color: '#777', fontWeight: 600 }}>
                          Active Orders
                        </Typography>
                        <Typography variant="h4" sx={{ fontWeight: 700, color: '#1a1a1a', mt: 0.5 }}>
                          {dataErrors.orders ? '—' : liveOrders.length}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{ color: dataErrors.orders ? '#c62828' : '#B76E79', cursor: 'pointer', mt: 1, display: 'block' }}
                          onClick={() => handleTabChange('orders')}
                        >
                          {dataErrors.orders ? 'Error loading orders' : 'View Tracking →'}
                        </Typography>
                      </Paper>
                    </Grid>

                    <Grid item xs={12} sm={4}>
                      <Paper sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                        <Typography variant="caption" sx={{ color: '#777', fontWeight: 600 }}>
                          Reward Points
                        </Typography>
                        <Typography variant="h4" sx={{ fontWeight: 700, color: '#B76E79', mt: 0.5 }}>
                          {liveUser.rewardPoints} pts
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#666', mt: 1, display: 'block' }}>
                          Tier: {liveUser.loyaltyTier}
                        </Typography>
                      </Paper>
                    </Grid>

                    <Grid item xs={12} sm={4}>
                      <Paper sx={{ p: 3, borderRadius: 2.5, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                        <Typography variant="caption" sx={{ color: '#777', fontWeight: 600 }}>
                          Wishlist Items
                        </Typography>
                        <Typography variant="h4" sx={{ fontWeight: 700, color: '#1a1a1a', mt: 0.5 }}>
                          {dataErrors.wishlist ? '—' : liveWishlistIds.length}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{ color: dataErrors.wishlist ? '#c62828' : '#B76E79', cursor: 'pointer', mt: 1, display: 'block' }}
                          onClick={() => handleTabChange('wishlist')}
                        >
                          {dataErrors.wishlist ? 'Error loading wishlist' : 'View Saved Items →'}
                        </Typography>
                      </Paper>
                    </Grid>
                  </Grid>

                  {/* Recent Order Preview */}
                  {dataErrors.orders ? (
                    <Alert severity="error" action={<Button color="inherit" size="small" onClick={handleRefreshAccount}>Retry</Button>}>
                      {dataErrors.orders}
                    </Alert>
                  ) : liveOrders.length > 0 ? (
                    <Paper sx={{ p: 3.5, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
                        <Box>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Latest Order: {liveOrders[0].order_number}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#777' }}>
                            Placed on {formatDate(liveOrders[0].created_at)} · Total: {formatCurrency(Number(liveOrders[0].total_inr))}
                          </Typography>
                        </Box>
                        <Chip label={liveOrders[0].status} sx={{ bgcolor: '#E8F5E9', color: '#2E7D32', fontWeight: 700 }} />
                      </Box>
                      <Button variant="outlined" size="small" onClick={() => handleTabChange('orders')}>
                        Track Shipment &amp; Details
                      </Button>
                    </Paper>
                  ) : (
                    <Paper sx={{ p: 3.5, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                        No orders yet
                      </Typography>
                      <Typography variant="body2" sx={{ color: '#666', mb: 2 }}>
                        Once you place an order, its status, tracking number, and history will appear here.
                      </Typography>
                      <Button component={Link} to="/shop" variant="outlined" size="small">
                        Explore Collection
                      </Button>
                    </Paper>
                  )}

                  {/* Quick Profile Editor */}
                  <Paper sx={{ p: 3.5, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                    <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
                      Profile Details
                    </Typography>
                    <Box component="form" onSubmit={handleProfileSave}>
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Full Name"
                            required
                            value={profileForm.name}
                            onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Phone Number"
                            placeholder="+91 98450 12345"
                            value={profileForm.phone}
                            onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                          />
                        </Grid>
                      </Grid>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 2, flexWrap: 'wrap' }}>
                        <Button type="submit" variant="contained" size="small" disabled={profileSaving}>
                          {profileSaving ? 'Saving...' : 'Save Profile'}
                        </Button>
                        <Typography variant="caption" sx={{ color: '#777' }}>
                          Member since {formatDate(liveUser.createdAt)} · Email {liveUser.emailVerified ? 'verified' : 'not yet verified'}
                        </Typography>
                      </Box>
                    </Box>
                  </Paper>
                </Box>
              )}

              {/* 2. Orders & Tracking Tab */}
              {activeTab === 'orders' && (
                <Paper sx={{ p: { xs: 2.5, md: 3.5 }, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                  <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
                    Order History &amp; Tracking ({dataErrors.orders ? '—' : liveOrders.length})
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#666', display: 'block', mb: 3 }}>
                    Authenticated account orders for {liveUser.email}.
                  </Typography>

                  {dataErrors.orders ? (
                    <Alert severity="error" action={<Button color="inherit" size="small" onClick={handleRefreshAccount}>Retry</Button>}>
                      {dataErrors.orders}
                    </Alert>
                  ) : liveOrders.length === 0 ? (
                    <Box sx={{ textAlign: 'center', py: 5 }}>
                      <Typography variant="h6" sx={{ color: '#555', mb: 1 }}>
                        No orders found
                      </Typography>
                      <Typography variant="body2" sx={{ color: '#888', mb: 3 }}>
                        You haven&apos;t placed any orders under this account yet.
                      </Typography>
                      <Button component={Link} to="/shop" variant="contained">
                        Start Shopping
                      </Button>
                    </Box>
                  ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                      {liveOrders.map((ord) => {
                        const detail = expandedOrder[ord.id];
                        return (
                          <Box
                            key={ord.id}
                            sx={{
                              p: 2.5,
                              borderRadius: 2.5,
                              border: '1px solid #eae2db',
                              bgcolor: '#FAF8F5',
                            }}
                          >
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 1.5 }}>
                              <Box>
                                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                                  Order #{ord.order_number}
                                </Typography>
                                <Typography variant="caption" sx={{ color: '#666', display: 'block' }}>
                                  Ordered {formatDate(ord.created_at)} · {ord.payment_method} · {ord.payment_status}
                                  {ord.tracking_number ? ` · Tracking: ${ord.tracking_number}` : ''}
                                </Typography>
                              </Box>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                                  {formatCurrency(Number(ord.total_inr))}
                                </Typography>
                                <Chip label={ord.status} size="small" sx={{ bgcolor: '#E8F5E9', color: '#2E7D32', fontWeight: 700 }} />
                                <Button size="small" variant="text" onClick={() => handleExpandOrder(ord.id)}>
                                  {detail ? 'Hide Details' : 'View Details'}
                                </Button>
                              </Box>
                            </Box>

                            {detail && (
                              <Box sx={{ mt: 2 }}>
                                <Divider sx={{ mb: 2 }} />
                                {Array.isArray(detail.tracking_steps) && detail.tracking_steps.length > 0 && (
                                  <Box sx={{ py: 2, overflowX: 'auto' }}>
                                    <Stepper
                                      activeStep={detail.tracking_steps.filter((s) => s.completed).length}
                                      alternativeLabel
                                    >
                                      {detail.tracking_steps.map((step, i) => (
                                        <Step key={`${step.title}-${i}`} completed={step.completed}>
                                          <StepLabel>
                                            <Typography sx={{ fontSize: '0.78rem', fontWeight: 700 }}>{step.title}</Typography>
                                            <Typography sx={{ fontSize: '0.7rem', color: '#777' }}>{step.date}</Typography>
                                          </StepLabel>
                                        </Step>
                                      ))}
                                    </Stepper>
                                  </Box>
                                )}
                                {Array.isArray(detail.items) && detail.items.length > 0 && (
                                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                    {detail.items.map((item) => (
                                      <Box
                                        key={item.id}
                                        sx={{
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          bgcolor: '#fff',
                                          p: 1.5,
                                          borderRadius: 1.5,
                                        }}
                                      >
                                        <Box>
                                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                            {item.product_name}
                                          </Typography>
                                          {item.selected_shade && (
                                            <Typography variant="caption" sx={{ color: '#666' }}>
                                              Shade: {item.selected_shade}
                                            </Typography>
                                          )}
                                        </Box>
                                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                          {item.quantity} × {formatCurrency(Number(item.unit_price_inr))}
                                        </Typography>
                                      </Box>
                                    ))}
                                  </Box>
                                )}
                              </Box>
                            )}
                          </Box>
                        );
                      })}
                    </Box>
                  )}
                </Paper>
              )}

              {/* 3. Beauty Profile Tab */}
              {activeTab === 'beauty-profile' && (
                <Paper sx={{ p: { xs: 3, md: 4 }, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                  <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
                    Your Saved Beauty Diagnostic Profile
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#666', mb: 4 }}>
                    This profile customizes shade suggestions and routine recommendations for your account.
                  </Typography>

                  {dataErrors.beauty ? (
                    <Alert severity="error" action={<Button color="inherit" size="small" onClick={handleRefreshAccount}>Retry</Button>}>
                      {dataErrors.beauty}
                    </Alert>
                  ) : liveBeautyProfile &&
                    (liveBeautyProfile.skin_type || liveBeautyProfile.skin_tone || liveBeautyProfile.undertone || liveBeautyProfile.preferred_style) ? (
                    <Box>
                      <Grid container spacing={3} sx={{ mb: 4 }}>
                        <Grid item xs={12} sm={6}>
                          <Paper sx={{ p: 2.5, bgcolor: '#FAF8F5', borderRadius: 2 }}>
                            <Typography variant="caption" sx={{ color: '#777' }}>Skin Type</Typography>
                            <Typography variant="h6" sx={{ fontWeight: 700 }}>{liveBeautyProfile.skin_type || 'Not set'}</Typography>
                          </Paper>
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <Paper sx={{ p: 2.5, bgcolor: '#FAF8F5', borderRadius: 2 }}>
                            <Typography variant="caption" sx={{ color: '#777' }}>Complexion Depth</Typography>
                            <Typography variant="h6" sx={{ fontWeight: 700 }}>{liveBeautyProfile.skin_tone || 'Not set'}</Typography>
                          </Paper>
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <Paper sx={{ p: 2.5, bgcolor: '#FAF8F5', borderRadius: 2 }}>
                            <Typography variant="caption" sx={{ color: '#777' }}>Targeted Concerns</Typography>
                            <Typography variant="h6" sx={{ fontWeight: 700 }}>
                              {Array.isArray(liveBeautyProfile.concerns) && liveBeautyProfile.concerns.length > 0
                                ? liveBeautyProfile.concerns.join(', ')
                                : 'None selected'}
                            </Typography>
                          </Paper>
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <Paper sx={{ p: 2.5, bgcolor: '#FAF8F5', borderRadius: 2 }}>
                            <Typography variant="caption" sx={{ color: '#777' }}>Preferred Finish</Typography>
                            <Typography variant="h6" sx={{ fontWeight: 700 }}>{liveBeautyProfile.preferred_style || 'Not set'}</Typography>
                          </Paper>
                        </Grid>
                      </Grid>
                      <Button component={Link} to="/quiz" variant="outlined" sx={{ borderRadius: 2 }}>
                        Retake Beauty Quiz
                      </Button>
                    </Box>
                  ) : (
                    <Box sx={{ textAlign: 'center', py: 4 }}>
                      <Typography variant="body1" sx={{ color: '#666', mb: 2 }}>
                        You haven&apos;t saved a Beauty Diagnostic profile yet.
                      </Typography>
                      <Button component={Link} to="/quiz" variant="contained" sx={{ borderRadius: 2, fontWeight: 700 }}>
                        Take 60-Second Quiz
                      </Button>
                    </Box>
                  )}
                </Paper>
              )}

              {/* 4. Wishlist Tab */}
              {activeTab === 'wishlist' && (
                <Box>
                  <Typography variant="h5" sx={{ fontWeight: 700, mb: 3 }}>
                    My Saved Wishlist ({dataErrors.wishlist ? '—' : liveWishlistIds.length} Items)
                  </Typography>
                  {dataErrors.wishlist ? (
                    <Alert severity="error" action={<Button color="inherit" size="small" onClick={handleRefreshAccount}>Retry</Button>}>
                      {dataErrors.wishlist}
                    </Alert>
                  ) : wishlistedProducts.length === 0 ? (
                    <Paper sx={{ p: 6, textAlign: 'center', borderRadius: 3, bgcolor: '#fff' }}>
                      <Typography variant="h6" sx={{ color: '#666', mb: 1 }}>
                        Your wishlist is empty
                      </Typography>
                      <Typography variant="body2" sx={{ color: '#999', mb: 3 }}>
                        Click the heart icon on any product to save it to your account.
                      </Typography>
                      <Button component={Link} to="/shop" variant="contained">
                        Browse Shop
                      </Button>
                    </Paper>
                  ) : (
                    <Grid container spacing={3}>
                      {wishlistedProducts.map((p) => (
                        <Grid item xs={12} sm={6} lg={4} key={p.id}>
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                            <ProductCard product={p} />
                            <Button
                              size="small"
                              color="error"
                              startIcon={<DeleteOutlineIcon />}
                              onClick={() => handleRemoveWishlistItem(p.id)}
                            >
                              Remove
                            </Button>
                          </Box>
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Box>
              )}

              {/* 5. Saved Addresses Tab */}
              {activeTab === 'addresses' && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <Paper sx={{ p: { xs: 3, md: 4 }, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                    <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
                      Saved Delivery Addresses ({dataErrors.addresses ? '—' : liveAddresses.length})
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#666', mb: 3 }}>
                      Stored securely under your account for faster checkout.
                    </Typography>

                    {dataErrors.addresses ? (
                      <Alert severity="error" action={<Button color="inherit" size="small" onClick={handleRefreshAccount}>Retry</Button>}>
                        {dataErrors.addresses}
                      </Alert>
                    ) : liveAddresses.length === 0 ? (
                      <Typography variant="body2" sx={{ color: '#777', mb: 3 }}>
                        No saved addresses yet. Add your delivery address below.
                      </Typography>
                    ) : (
                      <Grid container spacing={2} sx={{ mb: 3 }}>
                        {liveAddresses.map((addr) => (
                          <Grid item xs={12} sm={6} key={addr.id}>
                            <Card sx={{ p: 2.5, borderRadius: 2, bgcolor: '#FAF8F5', border: '1px solid #e5dcd3' }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                                  {addr.full_name}
                                </Typography>
                                {addr.is_default && <Chip label="Default" size="small" color="success" />}
                              </Box>
                              <Typography variant="body2" sx={{ color: '#555' }}>
                                {addr.address_line1}
                                {addr.address_line2 ? `, ${addr.address_line2}` : ''}
                              </Typography>
                              <Typography variant="body2" sx={{ color: '#555' }}>
                                {addr.city}, {addr.state} — {addr.postal_code}
                              </Typography>
                              <Typography variant="caption" sx={{ color: '#777', display: 'block', mb: 1 }}>
                                {addr.phone}
                              </Typography>
                              <Box sx={{ display: 'flex', gap: 1 }}>
                                <Button
                                  size="small"
                                  onClick={() => {
                                    setEditingAddressId(addr.id);
                                    setAddressForm({
                                      fullName: addr.full_name,
                                      phone: addr.phone,
                                      addressLine1: addr.address_line1,
                                      addressLine2: addr.address_line2 || '',
                                      city: addr.city,
                                      state: addr.state,
                                      postalCode: addr.postal_code,
                                      country: addr.country || 'India',
                                      isDefault: addr.is_default,
                                    });
                                  }}
                                >
                                  Edit
                                </Button>
                                <Button size="small" color="error" onClick={() => handleDeleteAddress(addr.id)}>
                                  Delete
                                </Button>
                              </Box>
                            </Card>
                          </Grid>
                        ))}
                      </Grid>
                    )}

                    <Divider sx={{ my: 3 }} />
                    <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
                      {editingAddressId ? 'Edit Address' : 'Add New Address'}
                    </Typography>

                    {addressMsg && (
                      <Alert severity={addressMsg.severity} sx={{ mb: 2 }} onClose={() => setAddressMsg(null)}>
                        {addressMsg.text}
                      </Alert>
                    )}

                    <Box component="form" onSubmit={handleAddressSubmit}>
                      <Grid container spacing={2.5}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Full Name"
                            value={addressForm.fullName}
                            onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                            required
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Phone Number"
                            placeholder="+91 98450 12345"
                            value={addressForm.phone}
                            onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                            required
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Street Address / Flat / Building"
                            value={addressForm.addressLine1}
                            onChange={(e) => setAddressForm({ ...addressForm, addressLine1: e.target.value })}
                            required
                          />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            fullWidth
                            size="small"
                            label="City"
                            value={addressForm.city}
                            onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                            required
                          />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            fullWidth
                            size="small"
                            label="State"
                            value={addressForm.state}
                            onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                            required
                          />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            fullWidth
                            size="small"
                            label="6-Digit PIN Code"
                            value={addressForm.postalCode}
                            onChange={(e) => setAddressForm({ ...addressForm, postalCode: e.target.value })}
                            required
                          />
                        </Grid>
                      </Grid>

                      <Box sx={{ display: 'flex', gap: 1.5, mt: 3 }}>
                        <Button type="submit" variant="contained" disabled={addressSaving} sx={{ borderRadius: 2, fontWeight: 700 }}>
                          {addressSaving ? 'Saving...' : editingAddressId ? 'Update Address' : 'Save Address'}
                        </Button>
                        {editingAddressId && (
                          <Button
                            variant="text"
                            onClick={() => {
                              setEditingAddressId(null);
                              setAddressForm(EMPTY_ADDRESS_FORM);
                            }}
                          >
                            Cancel
                          </Button>
                        )}
                      </Box>
                    </Box>
                  </Paper>
                </Box>
              )}

              {/* 6. Rewards & Loyalty Tab */}
              {activeTab === 'rewards' && (
                <Paper sx={{ p: { xs: 3, md: 4 }, borderRadius: 3, bgcolor: '#ffffff', border: '1px solid #f0eae4' }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 3 }}>
                    <Box>
                      <Typography variant="overline" sx={{ color: '#B76E79', fontWeight: 700 }}>
                        Atelier VIP Club
                      </Typography>
                      <Typography variant="h4" sx={{ fontWeight: 700 }}>
                        {liveUser.rewardPoints} Loyalty Points
                      </Typography>
                    </Box>
                    <Chip
                      label={`Tier: ${liveUser.loyaltyTier}`}
                      sx={{ bgcolor: '#1a1a1a', color: '#D4A373', fontWeight: 700, px: 1 }}
                    />
                  </Box>

                  <Typography variant="body2" sx={{ color: '#666', mb: 4 }}>
                    New members receive 100 welcome points. Earn 1 loyalty point for every ₹50 spent on eligible verified orders (minimum 10 points per order).
                  </Typography>

                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2 }}>
                    Active Store Promo Codes (Server-Validated)
                  </Typography>
                  <Grid container spacing={2.5}>
                    {REAL_PROMO_VOUCHERS.map((rew) => (
                      <Grid item xs={12} sm={6} lg={4} key={rew.code}>
                        <Card sx={{ p: 2.5, borderRadius: 2, bgcolor: '#FAF8F5', border: '1px solid #e5dcd3' }}>
                          <Typography variant="caption" sx={{ color: '#B76E79', fontWeight: 700 }}>
                            {rew.min}
                          </Typography>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700, my: 0.5 }}>
                            {rew.reward}
                          </Typography>
                          <Chip label={`Code: ${rew.code}`} size="small" sx={{ bgcolor: '#fff', border: '1px solid #ddd', fontSize: '0.7rem' }} />
                        </Card>
                      </Grid>
                    ))}
                  </Grid>
                </Paper>
              )}
            </Grid>
          </Grid>
        )}
      </Container>
    </Box>
  );
};
