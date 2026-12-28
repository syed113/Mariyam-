import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AddIcon from '@mui/icons-material/Add';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ReplayIcon from '@mui/icons-material/Replay';
import SyncIcon from '@mui/icons-material/Sync';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import ImageNotSupportedOutlinedIcon from '@mui/icons-material/ImageNotSupportedOutlined';
import { BEAUTY_PERSONAL_CARE_CATALOG, BPC_SUBCATEGORIES } from '../../data/beautyPersonalCareData';
import { Product } from '../../types';
import { formatCurrency } from '../../utils/format';
import { GoogleDriveSupplierPanel } from './GoogleDriveSupplierPanel';

interface BpcAdminPanelProps {
  adminToken: string | null;
}

type BpcFilter =
  | 'all'
  | 'draft'
  | 'published'
  | 'missing-image'
  | 'incomplete-pricing'
  | 'rights-pending'
  | 'variant-check';

export const BpcAdminPanel: React.FC<BpcAdminPanelProps> = ({ adminToken }) => {
  const [subTab, setSubTab] = useState<'catalog' | 'drive'>('catalog');
  const [items, setItems] = useState<Product[]>(BEAUTY_PERSONAL_CARE_CATALOG);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<BpcFilter>('all');
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newVariantName, setNewVariantName] = useState('');
  const [imgStage, setImgStage] = useState<Record<string, 'thumb' | 'full' | 'error'>>({});
  const [form, setForm] = useState<{
    name: string;
    brand: string;
    subcategory: string;
    packSize: string;
    b2cPrice: string;
    b2bPrice: string;
    mrp: string;
    stockCount: string;
    description: string;
    ingredients: string;
    howToUse: string;
    publishStatus: 'Draft' | 'Published' | 'Archived';
    imageRightsStatus: 'Pending Verification' | 'Approved' | 'Rejected';
    variantVerificationStatus: 'Verified' | 'Needs Shade Verification' | 'Needs Pack Verification' | 'Not Required';
    images: string[];
    shades: { id: string; name: string; hexCode: string }[];
  } | null>(null);

  const loadFromServer = useCallback(async () => {
    if (!adminToken) {
      setItems(BEAUTY_PERSONAL_CARE_CATALOG);
      return;
    }
    try {
      const res = await fetch('/api/admin/bpc-products', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        if (res.status === 401) {
          setNotice({ type: 'error', text: 'Admin session expired or unauthorized. Please unlock Server Ops again.' });
        }
        return;
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.products;
      if (Array.isArray(list)) setItems(list);
    } catch {
      setNotice({ type: 'error', text: 'Could not reach server for live Beauty & Personal Care records; showing baseline preview.' });
    }
  }, [adminToken]);

  useEffect(() => {
    loadFromServer();
  }, [loadFromServer]);

  const counts = useMemo(() => {
    const published = items.filter((p) => p.publishStatus === 'Published' && p.isPublished).length;
    const draft = items.length - published;
    const missingImg = items.filter((p) => p.images.length === 0).length;
    const incompletePricing = items.filter((p) => !p.mrp || p.mrp <= 0 || !p.stockKnown).length;
    const authConfirmed = items.filter(
      (p) => p.authorizationRecord?.authenticityConfirmed && p.authorizationRecord?.supplierAuthorized
    ).length;
    const rightsPending = items.filter((p) => p.images.length > 0 && p.imageRightsStatus !== 'Approved').length;
    const variantCheck = items.filter(
      (p) =>
        p.variantVerificationStatus === 'Needs Shade Verification' ||
        p.variantVerificationStatus === 'Needs Pack Verification'
    ).length;
    return {
      total: items.length,
      published,
      draft,
      missingImg,
      incompletePricing,
      authConfirmed,
      rightsPending,
      variantCheck,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((p) => {
      const matchSearch =
        !q ||
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (filter === 'draft') return p.publishStatus !== 'Published' || !p.isPublished;
      if (filter === 'published') return p.publishStatus === 'Published' && Boolean(p.isPublished);
      if (filter === 'missing-image') return p.images.length === 0;
      if (filter === 'incomplete-pricing') return !p.mrp || p.mrp <= 0 || !p.stockKnown;
      if (filter === 'rights-pending') return p.images.length > 0 && p.imageRightsStatus !== 'Approved';
      if (filter === 'variant-check') {
        return (
          p.variantVerificationStatus === 'Needs Shade Verification' ||
          p.variantVerificationStatus === 'Needs Pack Verification'
        );
      }
      return true;
    });
  }, [items, search, filter]);

  const openEditor = (p: Product) => {
    setEditing(p);
    setNewImageUrl('');
    setNewVariantName('');
    setForm({
      name: p.name,
      brand: p.brand,
      subcategory: p.subcategory,
      packSize: p.packSize || p.sizeVolume,
      b2cPrice: String(p.b2cPrice ?? p.price),
      b2bPrice: String(p.b2bPrice ?? 0),
      mrp: String(p.mrp || 0),
      stockCount: String(p.stockCount || 0),
      description: p.description || '',
      ingredients: p.ingredients || '',
      howToUse: p.howToUse || '',
      publishStatus: p.publishStatus || 'Draft',
      imageRightsStatus: p.imageRightsStatus || 'Pending Verification',
      variantVerificationStatus: p.variantVerificationStatus || 'Not Required',
      images: [...p.images],
      shades: (p.shades || []).map((s) => ({ id: s.id, name: s.name, hexCode: s.hexCode })),
    });
  };

  const handleSave = async () => {
    if (!editing || !form) return;
    if (!adminToken) {
      setNotice({ type: 'error', text: 'Unlock Admin Ops above before saving changes to the server.' });
      return;
    }
    const payload = {
      name: form.name,
      brand: form.brand,
      subcategory: form.subcategory,
      packSize: form.packSize,
      b2cPrice: Number(form.b2cPrice),
      b2bPrice: Number(form.b2bPrice),
      mrp: Number(form.mrp),
      stockCount: Number(form.stockCount),
      description: form.description,
      ingredients: form.ingredients,
      howToUse: form.howToUse,
      publishStatus: form.publishStatus,
      imageRightsStatus: form.imageRightsStatus,
      variantVerificationStatus: form.variantVerificationStatus,
      images: form.images,
      shades: form.shades,
    };

    try {
      const res = await fetch(`/api/admin/bpc-products/${encodeURIComponent(editing.sku)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'error', text: data.error || `Update failed (${res.status}).` });
        return;
      }
      setItems((prev) => prev.map((p) => (p.sku === data.sku ? data : p)));
      setNotice({ type: 'success', text: `Saved ${data.sku} (${data.publishStatus}, B2C ₹${data.price}, stock ${data.stockCount}).` });
      setEditing(null);
      setForm(null);
    } catch {
      setNotice({ type: 'error', text: 'Network error while saving SKU.' });
    }
  };

  const runAction = async (endpoint: string, label: string) => {
    if (!adminToken) {
      setNotice({ type: 'error', text: 'Unlock Admin Ops above before running import/rollback actions.' });
      return;
    }
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'error', text: data.error || `${label} failed (${res.status}).` });
        return;
      }
      await loadFromServer();
      setNotice({
        type: 'success',
        text: endpoint.endsWith('/import')
          ? `Idempotent import complete: ${data.inserted} inserted, ${data.skippedDuplicates} duplicates skipped (total ${data.totalProducts}).`
          : endpoint.endsWith('/confirm-authorizations')
          ? `Confirmed business-authorised supplier & image permissions across ${data.updatedCount} SKUs.`
          : `Rolled back to previous snapshot (${data.restoredCount} SKUs).`,
      });
    } catch {
      setNotice({ type: 'error', text: `${label} failed due to network error.` });
    }
  };

  return (
    <Box>
      {/* Sub-navigation: Catalogue vs Google Drive Supplier Sources */}
      <Paper elevation={0} sx={{ mb: 2.5, border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2, px: 1 }}>
        <Tabs
          value={subTab}
          onChange={(_, next) => setSubTab(next)}
          textColor="primary"
          indicatorColor="primary"
        >
          <Tab value="catalog" label={`Catalogue (${counts.total} SKUs)`} sx={{ fontWeight: 700, textTransform: 'none' }} />
          <Tab
            value="drive"
            icon={<CloudQueueIcon fontSize="small" />}
            iconPosition="start"
            label="Google Drive Supplier Sources"
            sx={{ fontWeight: 700, textTransform: 'none' }}
          />
        </Tabs>
      </Paper>

      {subTab === 'drive' ? (
        <GoogleDriveSupplierPanel
          adminToken={adminToken}
          catalog={items}
          onProductUpdated={(updated) => {
            setItems((prev) => prev.map((p) => (p.sku === updated.sku ? updated : p)));
          }}
        />
      ) : (
        <>
      {!adminToken && (
        <Alert severity="warning" sx={{ mb: 2.5 }}>
          Read-only preview. Unlock Admin Ops with your server admin key to edit, link Drive docs, publish, or run import/rollback on the 50 Beauty &amp; Personal Care SKUs.
        </Alert>
      )}
      {notice && (
        <Alert severity={notice.type} onClose={() => setNotice(null)} sx={{ mb: 2.5 }}>
          {notice.text}
        </Alert>
      )}

      {/* KPI Summary */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { label: 'Total SKUs', value: counts.total, color: '#161616' },
          { label: 'Auth Confirmed', value: counts.authConfirmed, color: '#2E7D32' },
          { label: 'Draft (Preview)', value: counts.draft, color: '#9A5B00' },
          { label: 'Published Live', value: counts.published, color: '#1B5E20' },
          { label: 'Missing Images', value: counts.missingImg, color: '#B71C1C' },
          { label: 'MRP / Stock Pending', value: counts.incompletePricing, color: '#8C4852' },
        ].map((stat) => (
          <Grid item key={stat.label} xs={6} sm={4} md={2}>
            <Paper elevation={0} sx={{ p: 2, border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
              <Typography variant="caption" sx={{ color: '#666', display: 'block' }}>
                {stat.label}
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, color: stat.color }}>
                {stat.value}
              </Typography>
            </Paper>
          </Grid>
        ))}
      </Grid>

      {/* Toolbar */}
      <Paper elevation={0} sx={{ p: 2, mb: 2.5, border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ flex: 1 }}>
            <TextField
              size="small"
              placeholder="Search SKU, brand, product..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              sx={{ minWidth: { xs: 0, sm: 220 }, width: { xs: '100%', sm: 'auto' } }}
            />
            <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 200 }, width: { xs: '100%', sm: 'auto' } }}>
              <InputLabel>Review Filter</InputLabel>
              <Select label="Review Filter" value={filter} onChange={(e) => setFilter(e.target.value as BpcFilter)}>
                <MenuItem value="all">All ({counts.total})</MenuItem>
                <MenuItem value="draft">Draft / Unpublished ({counts.draft})</MenuItem>
                <MenuItem value="published">Published ({counts.published})</MenuItem>
                <MenuItem value="missing-image">Missing Images ({counts.missingImg})</MenuItem>
                <MenuItem value="incomplete-pricing">Incomplete MRP / Stock ({counts.incompletePricing})</MenuItem>
                <MenuItem value="rights-pending">Image Rights Pending ({counts.rightsPending})</MenuItem>
                <MenuItem value="variant-check">Variant Verification ({counts.variantCheck})</MenuItem>
              </Select>
            </FormControl>
          </Stack>
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Button
              component={Link}
              to="/beauty-personal-care"
              size="small"
              variant="outlined"
              startIcon={<OpenInNewIcon />}
            >
              Preview Collection
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="success"
              startIcon={<VerifiedUserOutlinedIcon />}
              disabled={!adminToken}
              onClick={() => runAction('/api/admin/bpc-products/confirm-authorizations', 'Confirm Authorisations')}
            >
              Confirm Auth
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<SyncIcon />}
              disabled={!adminToken}
              onClick={() => runAction('/api/admin/bpc-products/import', 'Idempotent Import')}
            >
              Verify / Re-Import
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="warning"
              startIcon={<ReplayIcon />}
              disabled={!adminToken}
              onClick={() => runAction('/api/admin/bpc-products/rollback', 'Rollback')}
            >
              Rollback
            </Button>
          </Stack>
        </Stack>
      </Paper>

      {/* Table */}
      <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
        <Table size="small">
          <TableHead sx={{ bgcolor: '#FAF8F5' }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Img</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>SKU / Product</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Category</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="right">B2C / B2B</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="right">MRP / Stock</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Rights / Variant</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((p) => (
              <TableRow key={p.sku} hover>
                <TableCell sx={{ width: 58 }}>
                  {(() => {
                    const stage = imgStage[p.sku] || 'thumb';
                    const full = p.primaryImage || p.images[0];
                    const src = stage === 'error' ? undefined : stage === 'full' ? full : p.thumbnail || full;
                    return src ? (
                      <Box
                        component="img"
                        src={src}
                        alt={p.sku}
                        loading="lazy"
                        onError={() =>
                          setImgStage((prev) => ({
                            ...prev,
                            [p.sku]: stage === 'thumb' && full && full !== src ? 'full' : 'error',
                          }))
                        }
                        sx={{ width: 42, height: 42, objectFit: 'contain', bgcolor: '#fff', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 1, display: 'block' }}
                      />
                    ) : (
                      <Box sx={{ width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#FFF3E0', borderRadius: 1 }}>
                        <ImageNotSupportedOutlinedIcon sx={{ fontSize: 18, color: '#9A5B00' }} />
                      </Box>
                    );
                  })()}
                </TableCell>
                <TableCell>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: '#B76E79', display: 'block' }}>
                    {p.sku} · {p.brand}
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {p.name.replace(p.brand, '').trim() || p.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {p.packSize || p.sizeVolume} · {p.images.length} img
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="caption">{p.subcategory}</Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" fontWeight={700}>
                    {formatCurrency(p.b2cPrice ?? p.price)}
                  </Typography>
                  <Typography variant="caption" color="success.main">
                    B2B {formatCurrency(p.b2bPrice ?? 0)}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="caption" display="block" color={p.mrp > 0 ? 'text.primary' : 'warning.main'}>
                    {p.mrp > 0 ? `MRP ${formatCurrency(p.mrp)}` : 'MRP Missing'}
                  </Typography>
                  <Typography variant="caption" display="block" color={p.stockKnown ? 'text.primary' : 'warning.main'}>
                    {p.stockKnown ? `Stock: ${p.stockCount}` : 'Stock Missing'}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Stack spacing={0.5} alignItems="flex-start">
                    <Chip
                      size="small"
                      label={p.images.length === 0 ? 'No Image' : p.imageRightsStatus || 'Pending'}
                      color={p.images.length === 0 ? 'error' : p.imageRightsStatus === 'Approved' ? 'success' : 'warning'}
                      variant="outlined"
                      sx={{ fontSize: '0.68rem', height: 22 }}
                    />
                    {p.variantVerificationStatus && p.variantVerificationStatus !== 'Not Required' && (
                      <Chip
                        size="small"
                        label={p.variantVerificationStatus}
                        color={p.variantVerificationStatus === 'Verified' ? 'success' : 'warning'}
                        variant="outlined"
                        sx={{ fontSize: '0.66rem', height: 20 }}
                      />
                    )}
                  </Stack>
                </TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={p.publishStatus || 'Draft'}
                    color={p.publishStatus === 'Published' ? 'success' : p.publishStatus === 'Archived' ? 'default' : 'warning'}
                    sx={{ fontWeight: 700, fontSize: '0.68rem' }}
                  />
                </TableCell>
                <TableCell align="right">
                  <Tooltip title="Edit SKU">
                    <IconButton size="small" onClick={() => openEditor(p)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Open preview page">
                    <IconButton size="small" component={Link} to={`/beauty-personal-care/${p.sku}`}>
                      <OpenInNewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Edit Modal */}
      <Dialog open={Boolean(editing && form)} onClose={() => { setEditing(null); setForm(null); }} maxWidth="md" fullWidth>
        {editing && form && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              Edit {editing.sku} — {editing.brand}
            </DialogTitle>
            <DialogContent dividers>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={8}>
                  <TextField label="Product Name" fullWidth size="small" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField label="Pack Size" fullWidth size="small" value={form.packSize} onChange={(e) => setForm({ ...form, packSize: e.target.value })} />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Subcategory</InputLabel>
                    <Select label="Subcategory" value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })}>
                      {BPC_SUBCATEGORIES.map((s) => (
                        <MenuItem key={s} value={s}>{s}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Publish Status</InputLabel>
                    <Select label="Publish Status" value={form.publishStatus} onChange={(e) => setForm({ ...form, publishStatus: e.target.value as any })}>
                      <MenuItem value="Draft">Draft (Unpublished)</MenuItem>
                      <MenuItem value="Published">Published (Live)</MenuItem>
                      <MenuItem value="Archived">Archived (Inactive)</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Image Rights</InputLabel>
                    <Select label="Image Rights" value={form.imageRightsStatus} onChange={(e) => setForm({ ...form, imageRightsStatus: e.target.value as any })}>
                      <MenuItem value="Pending Verification">Pending Verification</MenuItem>
                      <MenuItem value="Approved">Approved</MenuItem>
                      <MenuItem value="Rejected">Rejected</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <TextField label="B2C Price (₹)" type="number" fullWidth size="small" value={form.b2cPrice} onChange={(e) => setForm({ ...form, b2cPrice: e.target.value })} />
                </Grid>
                <Grid item xs={6} sm={3}>
                  <TextField label="B2B Price (₹)" type="number" fullWidth size="small" value={form.b2bPrice} onChange={(e) => setForm({ ...form, b2bPrice: e.target.value })} />
                </Grid>
                <Grid item xs={6} sm={3}>
                  <TextField label="MRP (₹)" type="number" fullWidth size="small" value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} />
                </Grid>
                <Grid item xs={6} sm={3}>
                  <TextField label="Stock Count" type="number" fullWidth size="small" value={form.stockCount} onChange={(e) => setForm({ ...form, stockCount: e.target.value })} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Variant Verification</InputLabel>
                    <Select label="Variant Verification" value={form.variantVerificationStatus} onChange={(e) => setForm({ ...form, variantVerificationStatus: e.target.value as any })}>
                      <MenuItem value="Not Required">Not Required</MenuItem>
                      <MenuItem value="Verified">Verified</MenuItem>
                      <MenuItem value="Needs Shade Verification">Needs Shade Verification</MenuItem>
                      <MenuItem value="Needs Pack Verification">Needs Pack Verification</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12}>
                  <TextField label="Description" fullWidth multiline rows={2} size="small" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="Ingredients (leave blank if unverified)" fullWidth multiline rows={2} size="small" value={form.ingredients} onChange={(e) => setForm({ ...form, ingredients: e.target.value })} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="Usage Instructions" fullWidth multiline rows={2} size="small" value={form.howToUse} onChange={(e) => setForm({ ...form, howToUse: e.target.value })} />
                </Grid>

                {/* Manage Images */}
                <Grid item xs={12}>
                  <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                    Product Images ({form.images.length})
                  </Typography>
                  <Stack spacing={1} sx={{ mb: 1.5 }}>
                    {form.images.map((img, i) => (
                      <Stack key={`${img}-${i}`} direction="row" spacing={1} alignItems="center">
                        <Box component="img" src={img} alt={`img-${i}`} sx={{ width: 34, height: 34, objectFit: 'contain', border: '1px solid #ddd', borderRadius: 0.5 }} />
                        <Typography variant="caption" sx={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {img}
                        </Typography>
                        <IconButton size="small" color="error" onClick={() => setForm({ ...form, images: form.images.filter((_, idx) => idx !== i) })}>
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    ))}
                  </Stack>
                  <Stack direction="row" spacing={1}>
                    <TextField size="small" fullWidth placeholder="Add verified image URL or /images/..." value={newImageUrl} onChange={(e) => setNewImageUrl(e.target.value)} />
                    <Button
                      variant="outlined"
                      startIcon={<AddIcon />}
                      onClick={() => {
                        if (!newImageUrl.trim()) return;
                        setForm({ ...form, images: [...form.images, newImageUrl.trim()] });
                        setNewImageUrl('');
                      }}
                    >
                      Add
                    </Button>
                  </Stack>
                </Grid>

                {/* Source Documents & Business Authorisation Record */}
                <Grid item xs={12}>
                  <Paper elevation={0} sx={{ p: 2, bgcolor: '#F6FBF6', border: '1px solid rgba(46,125,50,0.22)', borderRadius: 1.5 }}>
                    <Typography variant="subtitle2" fontWeight={700} sx={{ color: '#1B5E20', mb: 0.75 }}>
                      Business Authorisation &amp; Source Documents
                    </Typography>
                    <Typography variant="caption" display="block" sx={{ color: '#2E7D32', mb: 1 }}>
                      Authenticity: <strong>{editing.authorizationRecord?.authenticityConfirmed ? 'Confirmed' : 'Pending'}</strong>
                      {' · '}Supplier Authorised: <strong>{editing.authorizationRecord?.supplierAuthorized ? 'Confirmed' : 'Pending'}</strong>
                      {' · '}Image Use Permission: <strong>{editing.authorizationRecord?.imageUseConfirmed ? 'Approved' : 'Missing Image'}</strong>
                      {editing.authorizationRecord?.confirmedAt ? ` · ${editing.authorizationRecord.confirmedAt}` : ''}
                    </Typography>
                    <Stack spacing={0.5}>
                      {(editing.supplierDocuments || []).map((doc) => (
                        <Stack key={`${doc.fileId}-${doc.docType}`} direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Chip size="small" label={doc.source === 'google_drive' ? 'Google Drive' : doc.source.replace(/_/g, ' ')} sx={{ height: 19, fontSize: '0.64rem' }} />
                          <Typography variant="caption" fontWeight={600}>
                            {doc.fileName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            ({doc.docType.replace(/_/g, ' ')})
                          </Typography>
                          {doc.webViewLink && (
                            <Button size="small" component="a" href={doc.webViewLink} target="_blank" rel="noopener noreferrer" sx={{ minWidth: 0, p: 0, fontSize: '0.68rem' }}>
                              Open
                            </Button>
                          )}
                        </Stack>
                      ))}
                    </Stack>
                  </Paper>
                </Grid>

                {/* Manage Variants */}
                <Grid item xs={12}>
                  <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                    Verified Variants / Shades ({form.shades.length})
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                    {form.shades.map((s) => (
                      <Chip
                        key={s.id}
                        label={s.name}
                        size="small"
                        onDelete={() => setForm({ ...form, shades: form.shades.filter((x) => x.id !== s.id) })}
                      />
                    ))}
                  </Stack>
                  <Stack direction="row" spacing={1}>
                    <TextField size="small" fullWidth placeholder="Add confirmed shade/variant name..." value={newVariantName} onChange={(e) => setNewVariantName(e.target.value)} />
                    <Button
                      variant="outlined"
                      startIcon={<AddIcon />}
                      onClick={() => {
                        if (!newVariantName.trim()) return;
                        setForm({
                          ...form,
                          shades: [
                            ...form.shades,
                            { id: `var-${Date.now()}`, name: newVariantName.trim(), hexCode: '#D4A373' },
                          ],
                        });
                        setNewVariantName('');
                      }}
                    >
                      Add
                    </Button>
                  </Stack>
                </Grid>
              </Grid>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => { setEditing(null); setForm(null); }}>Cancel</Button>
              <Button variant="contained" onClick={handleSave} disabled={!adminToken}>
                Save Changes
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
        </>
      )}
    </Box>
  );
};
