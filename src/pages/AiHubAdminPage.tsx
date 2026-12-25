import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Container,
  Typography,
  Button,
  TextField,
  MenuItem,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Switch,
  Checkbox,
  FormControlLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Grid,
  Divider,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import AddIcon from '@mui/icons-material/Add';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import LogoutIcon from '@mui/icons-material/Logout';
import { AiHubShell } from '../components/aiHub/AiHubShell';
import {
  fetchHubAuthStatus,
  setupHubAdminKey,
  loginHubAdmin,
  fetchAdminOverview,
  fetchAdminHubs,
  patchAdminHub,
  fetchAdminBatches,
  createAdminBatch,
  patchAdminBatch,
  fetchAdminConsents,
  fetchAdminInquiries,
  patchAdminInquiryStatus,
} from '../services/aiHubClient';
import {
  AiHubSummaryKpis,
  BeautyHub,
  CaptureBatch,
  ConsentLog,
  PilotInquiry,
  HubStage,
  BatchStatus,
  PilotInquiryStatus,
  BHOPAL_LOCALITIES,
  TRADE_TYPES,
  HUB_STAGES,
  formatHubStageLabel,
  formatPurposeLabel,
  maskIndianPhone,
} from '../types/aiHub';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function escapeCsvCell(raw: string | number | boolean | undefined): string {
  const str = String(raw ?? '');
  // Neutralize spreadsheet formula injection characters
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function getStageTextColor(stage: HubStage): string {
  switch (stage) {
    case 'approved':
      return '#15803D';
    case 'pilot_active':
      return '#1D4ED8';
    case 'paused':
      return '#B45309';
    default:
      return '#525252';
  }
}

function getBatchStatusColor(status: BatchStatus): string {
  switch (status) {
    case 'paid':
      return '#15803D';
    case 'approved':
      return '#1D4ED8';
    case 'rejected':
      return '#B91C1C';
    default:
      return '#B45309';
  }
}

export const AiHubAdminPage: React.FC = () => {
  // Auth state: token stored strictly in React memory (never localStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [authStatus, setAuthStatus] = useState<{
    loaded: boolean;
    envConfigured: boolean;
    needsSetup: boolean;
  }>({ loaded: false, envConfigured: false, needsSetup: false });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState(0);
  const [kpis, setKpis] = useState<AiHubSummaryKpis | null>(null);
  const [hubs, setHubs] = useState<BeautyHub[]>([]);
  const [batches, setBatches] = useState<CaptureBatch[]>([]);
  const [consents, setConsents] = useState<ConsentLog[]>([]);
  const [inquiries, setInquiries] = useState<PilotInquiry[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);

  // Tab 1 Filters & CSV option
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [localityFilter, setLocalityFilter] = useState<string>('all');
  const [tradeFilter, setTradeFilter] = useState<string>('all');
  const [cameraFilter, setCameraFilter] = useState<string>('all');
  const [maskPhonesInCsv, setMaskPhonesInCsv] = useState<boolean>(true);

  // Tab 2 Log Batch Dialog
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({
    hubId: '',
    clientOrganization: '',
    recordedHours: '10',
    approvedHours: '8',
    faceBlurVerified: false,
    workerRateInr: '250',
    clientRateInr: '400',
    status: 'pending_qa' as BatchStatus,
    capturedOn: new Date().toISOString().slice(0, 10),
    qaNotes: '',
  });
  const [batchSaving, setBatchSaving] = useState(false);

  useEffect(() => {
    fetchHubAuthStatus()
      .then((res) => {
        setAuthStatus({
          loaded: true,
          envConfigured: res.envConfigured,
          needsSetup: res.needsSetup,
        });
      })
      .catch(() => {
        setAuthStatus({ loaded: true, envConfigured: false, needsSetup: false });
      });
  }, []);

  const loadAllData = useCallback(async (token: string) => {
    setLoadingData(true);
    try {
      const [overviewRes, hubsRes, batchesRes, consentsRes, inquiriesRes] = await Promise.all([
        fetchAdminOverview(token),
        fetchAdminHubs(token),
        fetchAdminBatches(token),
        fetchAdminConsents(token),
        fetchAdminInquiries(token),
      ]);
      setKpis(overviewRes);
      setHubs(hubsRes);
      setBatches(batchesRes);
      setConsents(consentsRes);
      setInquiries(inquiriesRes);
      setBatchForm((prev) => ({
        ...prev,
        hubId: prev.hubId || (hubsRes[0]?.id ?? ''),
      }));
    } catch (err) {
      setActionBanner({
        severity: 'error',
        text: err instanceof Error ? err.message : 'Failed to load operations data.',
      });
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (authToken) {
      loadAllData(authToken);
    }
  }, [authToken, loadAllData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = authStatus.needsSetup
        ? await setupHubAdminKey(passcodeInput)
        : await loginHubAdmin(passcodeInput);
      setAuthToken(res.token);
      setPasscodeInput('');
      setAuthStatus((prev) => ({ ...prev, needsSetup: false }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    setAuthToken('');
    setKpis(null);
    setHubs([]);
    setBatches([]);
    setConsents([]);
    setInquiries([]);
    setActionBanner(null);
  };

  const filteredHubs = useMemo(() => {
    return hubs.filter((h) => {
      if (stageFilter !== 'all' && h.stage !== stageFilter) return false;
      if (localityFilter !== 'all' && h.locality !== localityFilter) return false;
      if (tradeFilter !== 'all' && h.tradeType !== tradeFilter) return false;
      if (cameraFilter === 'yes' && !h.cameraReady) return false;
      if (cameraFilter === 'no' && h.cameraReady) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (
          !h.shopName.toLowerCase().includes(q) &&
          !h.ownerName.toLowerCase().includes(q) &&
          !h.hubCode.toLowerCase().includes(q) &&
          !h.locality.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [hubs, stageFilter, localityFilter, tradeFilter, cameraFilter, searchQuery]);

  const handleExportCsv = () => {
    const headers = [
      'Hub Code',
      'Shop Name',
      'Owner',
      'Phone',
      'Locality',
      'Trade Type',
      'Chairs',
      'WiFi/Smartphone',
      'Camera Ready',
      'Stage',
    ];
    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const h of filteredHubs) {
      lines.push(
        [
          h.hubCode,
          h.shopName,
          maskPhonesInCsv ? 'Redacted' : h.ownerName,
          maskPhonesInCsv ? maskIndianPhone(h.phone) : h.phone,
          h.locality,
          h.tradeType,
          h.chairCount,
          h.smartphoneWifiAvailable ? 'Yes' : 'No',
          h.cameraReady ? 'Yes' : 'No',
          formatHubStageLabel(h.stage),
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = maskPhonesInCsv ? 'bhopal-hubs-external-masked.csv' : 'bhopal-hubs-internal.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleHubStageUpdate = async (hubId: string, stage: HubStage) => {
    setActionBanner(null);
    try {
      const updated = await patchAdminHub(authToken, hubId, { stage });
      setHubs((prev) => prev.map((h) => (h.id === hubId ? updated : h)));
      const overview = await fetchAdminOverview(authToken);
      setKpis(overview);
      setActionBanner({ severity: 'success', text: `${updated.hubCode} moved to ${formatHubStageLabel(stage)}.` });
    } catch (err) {
      setActionBanner({ severity: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleHubCameraToggle = async (hubId: string, cameraReady: boolean) => {
    setActionBanner(null);
    try {
      const updated = await patchAdminHub(authToken, hubId, { cameraReady });
      setHubs((prev) => prev.map((h) => (h.id === hubId ? updated : h)));
    } catch (err) {
      setActionBanner({ severity: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBatchSaving(true);
    setActionBanner(null);
    try {
      const created = await createAdminBatch(authToken, {
        hubId: batchForm.hubId,
        clientOrganization: batchForm.clientOrganization,
        recordedHours: Number(batchForm.recordedHours),
        approvedHours: Number(batchForm.approvedHours || 0),
        faceBlurVerified: batchForm.faceBlurVerified,
        workerRateInr: Number(batchForm.workerRateInr || 250),
        clientRateInr: Number(batchForm.clientRateInr || 400),
        status: batchForm.status,
        capturedOn: batchForm.capturedOn,
        qaNotes: batchForm.qaNotes.trim() || undefined,
      });
      setBatches((prev) => [created, ...prev]);
      const overview = await fetchAdminOverview(authToken);
      setKpis(overview);
      setBatchModalOpen(false);
      setBatchForm((prev) => ({
        ...prev,
        clientOrganization: '',
        recordedHours: '10',
        approvedHours: '8',
        faceBlurVerified: false,
        status: 'pending_qa',
        qaNotes: '',
      }));
      setActionBanner({ severity: 'success', text: `Logged batch ${created.batchCode}.` });
    } catch (err) {
      setActionBanner({ severity: 'error', text: err instanceof Error ? err.message : 'Could not log batch.' });
    } finally {
      setBatchSaving(false);
    }
  };

  const handleBatchUpdate = async (
    batch: CaptureBatch,
    updates: Partial<{ faceBlurVerified: boolean; status: BatchStatus; approvedHours: number }>
  ) => {
    setActionBanner(null);
    try {
      const updated = await patchAdminBatch(authToken, batch.id, updates);
      setBatches((prev) => prev.map((b) => (b.id === batch.id ? updated : b)));
      const overview = await fetchAdminOverview(authToken);
      setKpis(overview);
    } catch (err) {
      setActionBanner({ severity: 'error', text: err instanceof Error ? err.message : 'Batch update blocked.' });
    }
  };

  const handleInquiryStatus = async (id: string, status: PilotInquiryStatus) => {
    setActionBanner(null);
    try {
      const updated = await patchAdminInquiryStatus(authToken, id, status);
      setInquiries((prev) => prev.map((inq) => (inq.id === id ? updated : inq)));
      const overview = await fetchAdminOverview(authToken);
      setKpis(overview);
    } catch (err) {
      setActionBanner({ severity: 'error', text: err instanceof Error ? err.message : 'Failed to update inquiry.' });
    }
  };

  const liveWorkerPayoutPreview =
    Math.max(0, Number(batchForm.approvedHours || 0)) * Math.max(0, Number(batchForm.workerRateInr || 0));
  const liveGrossMarginPreview =
    Math.max(0, Number(batchForm.approvedHours || 0)) *
    (Math.max(0, Number(batchForm.clientRateInr || 0)) - Math.max(0, Number(batchForm.workerRateInr || 0)));

  // Unauthenticated gate
  if (!authToken) {
    return (
      <AiHubShell variant="ops" hideFooter>
        <Container maxWidth="xs" sx={{ py: { xs: 7, md: 11 }, px: 2 }}>
          <Box
            sx={{
              bgcolor: '#FFFFFF',
              border: '1px solid rgba(26,26,26,0.1)',
              borderRadius: '10px',
              p: { xs: 3, sm: 4 },
            }}
          >
            <LockOutlinedIcon sx={{ fontSize: 28, color: '#8C4852', mb: 1.5 }} />
            <Typography
              variant="h4"
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: '1.9rem',
                fontWeight: 600,
                color: '#1A1A1A',
                mb: 0.75,
              }}
            >
              {authStatus.needsSetup ? 'Set Admin Hub Key' : 'AI Hub Ops Sign In'}
            </Typography>
            <Typography sx={{ fontSize: '0.86rem', color: '#5D5751', lineHeight: 1.6, mb: 3 }}>
              {authStatus.needsSetup
                ? 'ADMIN_HUB_KEY is not configured in the server environment yet. Set a temporary access key (8+ characters) to unlock this preview session. Add ADMIN_HUB_KEY to server secrets before deploying.'
                : 'Enter the server-side ADMIN_HUB_KEY to inspect hub contacts, approve capture payouts, and audit DPDP consent logs.'}
            </Typography>
            <Box component="form" onSubmit={handleAuthSubmit} sx={{ display: 'grid', gap: 2 }}>
              <TextField
                label={authStatus.needsSetup ? 'Create Access Key' : 'Admin Access Key'}
                type="password"
                size="small"
                fullWidth
                required
                autoFocus
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                autoComplete={authStatus.needsSetup ? 'new-password' : 'current-password'}
              />
              {authError && <Alert severity="error">{authError}</Alert>}
              <Button
                type="submit"
                variant="contained"
                fullWidth
                disabled={!authStatus.loaded || authSubmitting}
                sx={{
                  bgcolor: '#1A1A1A',
                  backgroundImage: 'none',
                  color: '#FFFFFF',
                  textTransform: 'none',
                  fontWeight: 600,
                  minHeight: 42,
                  borderRadius: '6px',
                  '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                }}
              >
                {authSubmitting
                  ? 'Verifying...'
                  : authStatus.needsSetup
                  ? 'Save Key and Open Dashboard'
                  : 'Sign In'}
              </Button>
            </Box>
          </Box>
        </Container>
      </AiHubShell>
    );
  }

  return (
    <AiHubShell variant="ops" hideFooter>
      <Container maxWidth={false} sx={{ px: { xs: 2, md: 4 }, py: 3.5 }}>
        {/* Header Row */}
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', sm: 'center' },
            gap: 2,
            mb: 3,
          }}
        >
          <Box>
            <Typography sx={{ fontSize: '0.76rem', color: '#6E6862', fontWeight: 500 }}>
              Bhopal Operations / AI Hub Network
            </Typography>
            <Typography
              variant="h4"
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: '2rem',
                fontWeight: 600,
                color: '#1A1A1A',
                lineHeight: 1.15,
              }}
            >
              Field Operations & Payout Tracker
            </Typography>
          </Box>
          <Button
            variant="outlined"
            size="small"
            startIcon={<LogoutIcon sx={{ fontSize: 16 }} />}
            onClick={handleLogout}
            sx={{
              borderColor: 'rgba(26,26,26,0.22)',
              color: '#1A1A1A',
              textTransform: 'none',
              fontWeight: 600,
              whiteSpace: 'nowrap',
            }}
          >
            Lock Session
          </Button>
        </Box>

        {actionBanner && (
          <Alert
            severity={actionBanner.severity}
            onClose={() => setActionBanner(null)}
            sx={{ mb: 2.5 }}
          >
            {actionBanner.text}
          </Alert>
        )}

        {/* Summary KPI Cards */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {[
            { label: 'Approved Hubs', value: kpis ? String(kpis.approvedHubsCount) : '20', sub: 'Ready for pilot' },
            { label: 'Pipeline Hubs', value: kpis ? String(kpis.pipelineHubsCount) : '100', sub: 'Awaiting site check' },
            { label: 'Total Recorded Hours', value: kpis ? `${kpis.totalRecordedHours.toFixed(1)} h` : '0.0 h', sub: `${batches.length} batches logged` },
            { label: 'Approved Billable Hours', value: kpis ? `${kpis.approvedBillableHours.toFixed(1)} h` : '0.0 h', sub: 'Face-blur verified only' },
            { label: 'Net Vendor Margin', value: kpis ? formatInr(kpis.netVendorMarginInr) : '₹0', sub: kpis ? `Payouts: ${formatInr(kpis.totalWorkerPayoutInr)}` : 'INR computed' },
          ].map((card) => (
            <Grid item xs={6} sm={4} md={2.4} key={card.label}>
              <Box
                sx={{
                  bgcolor: '#FFFFFF',
                  border: '1px solid rgba(26,26,26,0.1)',
                  borderRadius: '8px',
                  p: 2,
                  height: '100%',
                }}
              >
                <Typography sx={{ fontSize: '0.74rem', color: '#6E6862', fontWeight: 500 }}>
                  {card.label}
                </Typography>
                <Typography
                  sx={{
                    fontSize: '1.5rem',
                    fontWeight: 700,
                    color: '#1A1A1A',
                    fontVariantNumeric: 'tabular-nums',
                    mt: 0.4,
                  }}
                >
                  {card.value}
                </Typography>
                <Typography sx={{ fontSize: '0.72rem', color: '#8A837C', mt: 0.25, fontVariantNumeric: 'tabular-nums' }}>
                  {card.sub}
                </Typography>
              </Box>
            </Grid>
          ))}
        </Grid>

        {/* Main Workspace Surface */}
        <Box
          sx={{
            bgcolor: '#FFFFFF',
            border: '1px solid rgba(26,26,26,0.1)',
            borderRadius: '8px',
            overflow: 'hidden',
          }}
        >
          <Tabs
            value={activeTab}
            onChange={(_, val) => setActiveTab(val)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              px: 2,
              borderBottom: '1px solid rgba(26,26,26,0.08)',
              '& .MuiTab-root': {
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.84rem',
                minHeight: 48,
                color: '#66605A',
              },
              '& .Mui-selected': {
                color: '#1A1A1A',
              },
              '& .MuiTabs-indicator': {
                bgcolor: '#8C4852',
              },
            }}
          >
            <Tab label={`Hub Network Tracker (${hubs.length})`} />
            <Tab label={`POV Capture & Payout Ledger (${batches.length})`} />
            <Tab label={`Consent & Client Pilot Leads (${inquiries.length} leads / ${consents.length} logs)`} />
          </Tabs>

          {/* TAB 1: Hub Network Tracker */}
          {activeTab === 0 && (
            <Box sx={{ p: { xs: 2, md: 3 } }}>
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 1.5,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  mb: 2.5,
                }}
              >
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                  <TextField
                    size="small"
                    placeholder="Search code, shop, owner, locality"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    sx={{ minWidth: 230 }}
                  />
                  <TextField
                    select
                    size="small"
                    label="Stage"
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value)}
                    sx={{ minWidth: 130 }}
                  >
                    <MenuItem value="all">All Stages</MenuItem>
                    {HUB_STAGES.map((s) => (
                      <MenuItem key={s} value={s}>
                        {formatHubStageLabel(s)}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Locality"
                    value={localityFilter}
                    onChange={(e) => setLocalityFilter(e.target.value)}
                    sx={{ minWidth: 155 }}
                  >
                    <MenuItem value="all">All Localities</MenuItem>
                    {BHOPAL_LOCALITIES.map((loc) => (
                      <MenuItem key={loc} value={loc}>
                        {loc}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Trade"
                    value={tradeFilter}
                    onChange={(e) => setTradeFilter(e.target.value)}
                    sx={{ minWidth: 135 }}
                  >
                    <MenuItem value="all">All Trades</MenuItem>
                    {TRADE_TYPES.map((t) => (
                      <MenuItem key={t} value={t}>
                        {t}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Camera Ready"
                    value={cameraFilter}
                    onChange={(e) => setCameraFilter(e.target.value)}
                    sx={{ minWidth: 125 }}
                  >
                    <MenuItem value="all">All</MenuItem>
                    <MenuItem value="yes">Ready</MenuItem>
                    <MenuItem value="no">Not Ready</MenuItem>
                  </TextField>
                </Box>

                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={maskPhonesInCsv}
                        onChange={(e) => setMaskPhonesInCsv(e.target.checked)}
                      />
                    }
                    label={<Typography sx={{ fontSize: '0.78rem', color: '#4A4642' }}>Mask phones in CSV</Typography>}
                  />
                  <Button
                    variant="outlined"
                    size="small"
                    startIcon={<DownloadIcon sx={{ fontSize: 16 }} />}
                    onClick={handleExportCsv}
                    sx={{
                      borderColor: '#1A1A1A',
                      color: '#1A1A1A',
                      textTransform: 'none',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Export CSV ({filteredHubs.length})
                  </Button>
                </Box>
              </Box>

              <TableContainer sx={{ maxHeight: 520, border: '1px solid rgba(26,26,26,0.08)', borderRadius: '6px' }}>
                <Table stickyHeader size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Hub ID</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Shop Name</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Owner & Phone</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Locality</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Trade</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Chairs</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Camera Ready</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Stage</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Action</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {loadingData && hubs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} align="center" sx={{ py: 5, color: '#6E6862' }}>
                          Loading Bhopal hubs...
                        </TableCell>
                      </TableRow>
                    ) : filteredHubs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} align="center" sx={{ py: 5, color: '#6E6862' }}>
                          No hubs match the active filters.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredHubs.map((hub) => (
                        <TableRow key={hub.id} hover>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            {hub.hubCode}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
                            {hub.shopName}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            <Box>{hub.ownerName}</Box>
                            <Box sx={{ color: '#6E6862', fontVariantNumeric: 'tabular-nums' }}>{hub.phone}</Box>
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>{hub.locality}</TableCell>
                          <TableCell sx={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>{hub.tradeType}</TableCell>
                          <TableCell align="right" sx={{ fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}>
                            {hub.chairCount}
                          </TableCell>
                          <TableCell>
                            <Switch
                              size="small"
                              checked={hub.cameraReady}
                              onChange={(e) => handleHubCameraToggle(hub.id, e.target.checked)}
                              inputProps={{ 'aria-label': `Camera ready for ${hub.hubCode}` }}
                            />
                          </TableCell>
                          <TableCell>
                            <TextField
                              select
                              size="small"
                              variant="standard"
                              value={hub.stage}
                              onChange={(e) => handleHubStageUpdate(hub.id, e.target.value as HubStage)}
                              sx={{
                                minWidth: 112,
                                '& .MuiSelect-select': {
                                  fontSize: '0.78rem',
                                  fontWeight: 600,
                                  color: getStageTextColor(hub.stage),
                                },
                              }}
                            >
                              {HUB_STAGES.map((s) => (
                                <MenuItem key={s} value={s} sx={{ fontSize: '0.8rem' }}>
                                  {formatHubStageLabel(s)}
                                </MenuItem>
                              ))}
                            </TextField>
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            {hub.stage === 'pipeline' ? (
                              <Button
                                size="small"
                                variant="outlined"
                                onClick={() => handleHubStageUpdate(hub.id, 'approved')}
                                sx={{
                                  textTransform: 'none',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  py: 0.3,
                                  px: 1.25,
                                  borderColor: '#15803D',
                                  color: '#15803D',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                Promote to Approved
                              </Button>
                            ) : (
                              <Typography sx={{ fontSize: '0.74rem', color: '#8C857E' }}>
                                {hub.stage === 'approved' ? 'Ready' : formatHubStageLabel(hub.stage)}
                              </Typography>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
              <Typography sx={{ fontSize: '0.74rem', color: '#78716A', mt: 1.5 }}>
                Showing {filteredHubs.length} of {hubs.length} hubs. Seeded directory uses synthetic test numbers (+91 90000 XXXXX).
              </Typography>
            </Box>
          )}

          {/* TAB 2: POV Capture & Payout Ledger */}
          {activeTab === 1 && (
            <Box sx={{ p: { xs: 2, md: 3 } }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 2.5 }}>
                <Typography sx={{ fontSize: '0.84rem', color: '#5A5550' }}>
                  Approving or marking a batch paid requires bystander face blurring verification.
                </Typography>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<AddIcon sx={{ fontSize: 16 }} />}
                  onClick={() => setBatchModalOpen(true)}
                  sx={{
                    bgcolor: '#1A1A1A',
                    backgroundImage: 'none',
                    color: '#FFFFFF',
                    textTransform: 'none',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                  }}
                >
                  Log Capture Batch
                </Button>
              </Box>

              <TableContainer sx={{ border: '1px solid rgba(26,26,26,0.08)', borderRadius: '6px' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Batch</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Hub & Client</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Recorded</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Approved</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Face Blur Verified</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Worker Rate</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Client Rate</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Worker Payout</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Gross Margin</TableCell>
                      <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {batches.map((b) => (
                      <TableRow key={b.id} hover>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                          <Box>{b.batchCode}</Box>
                          <Box sx={{ color: '#78716A' }}>{b.capturedOn}</Box>
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.8rem' }}>
                          <Box sx={{ fontWeight: 600 }}>{b.hubCode} · {b.hubName}</Box>
                          <Box sx={{ color: '#6E6862', fontSize: '0.75rem' }}>{b.clientOrganization}</Box>
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.8rem' }}>
                          {b.recordedHours.toFixed(1)} h
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.8rem' }}>
                          {b.approvedHours.toFixed(1)} h
                        </TableCell>
                        <TableCell>
                          <FormControlLabel
                            sx={{ m: 0 }}
                            control={
                              <Switch
                                size="small"
                                checked={b.faceBlurVerified}
                                onChange={(e) => handleBatchUpdate(b, { faceBlurVerified: e.target.checked })}
                              />
                            }
                            label={
                              <Typography sx={{ fontSize: '0.74rem', color: b.faceBlurVerified ? '#15803D' : '#B45309', fontWeight: 600 }}>
                                {b.faceBlurVerified ? 'Verified' : 'Unverified'}
                              </Typography>
                            }
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.8rem' }}>
                          {formatInr(b.workerRateInr)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.8rem' }}>
                          {formatInr(b.clientRateInr)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.8rem', fontWeight: 600 }}>
                          {formatInr(b.workerPayoutInr)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.8rem', fontWeight: 600, color: '#15803D' }}>
                          {formatInr(b.grossMarginInr)}
                        </TableCell>
                        <TableCell>
                          <TextField
                            select
                            size="small"
                            variant="standard"
                            value={b.status}
                            onChange={(e) => handleBatchUpdate(b, { status: e.target.value as BatchStatus })}
                            sx={{
                              minWidth: 112,
                              '& .MuiSelect-select': {
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                color: getBatchStatusColor(b.status),
                              },
                            }}
                          >
                            <MenuItem value="pending_qa" sx={{ fontSize: '0.8rem' }}>pending_qa</MenuItem>
                            <MenuItem value="approved" disabled={!b.faceBlurVerified} sx={{ fontSize: '0.8rem' }}>
                              approved {!b.faceBlurVerified ? '(needs blur)' : ''}
                            </MenuItem>
                            <MenuItem value="paid" disabled={!b.faceBlurVerified} sx={{ fontSize: '0.8rem' }}>
                              paid {!b.faceBlurVerified ? '(needs blur)' : ''}
                            </MenuItem>
                            <MenuItem value="rejected" sx={{ fontSize: '0.8rem' }}>rejected</MenuItem>
                          </TextField>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}

          {/* TAB 3: Consent & Client Pilot Leads */}
          {activeTab === 2 && (
            <Box sx={{ p: { xs: 2, md: 3 }, display: 'grid', gap: 4 }}>
              {/* Enterprise Pilot Leads */}
              <Box>
                <Typography sx={{ fontSize: '0.96rem', fontWeight: 700, color: '#1A1A1A', mb: 1.5 }}>
                  Enterprise Pilot Inquiries (/ai-hub)
                </Typography>
                <TableContainer sx={{ border: '1px solid rgba(26,26,26,0.08)', borderRadius: '6px' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Reference</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Organization</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Contact</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Project & Trade</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Scope & Notes</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {inquiries.map((inq) => (
                        <TableRow key={inq.id} hover>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                            {inq.referenceCode}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
                            {inq.organizationName}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.78rem' }}>
                            <Box>{inq.contactEmail}</Box>
                            {inq.contactPhone && <Box sx={{ color: '#6E6862' }}>{inq.contactPhone}</Box>}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            <Box>{inq.projectType}</Box>
                            <Box sx={{ color: '#6E6862' }}>{inq.targetTrade}</Box>
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.78rem', maxWidth: 320 }}>
                            <Box sx={{ fontWeight: 500 }}>{inq.requiredScope}</Box>
                            {inq.notes && <Box sx={{ color: '#6E6862', mt: 0.25 }}>{inq.notes}</Box>}
                          </TableCell>
                          <TableCell>
                            <TextField
                              select
                              size="small"
                              variant="standard"
                              value={inq.status}
                              onChange={(e) => handleInquiryStatus(inq.id, e.target.value as PilotInquiryStatus)}
                              sx={{ minWidth: 100, '& .MuiSelect-select': { fontSize: '0.78rem', fontWeight: 600 } }}
                            >
                              <MenuItem value="new" sx={{ fontSize: '0.8rem' }}>new</MenuItem>
                              <MenuItem value="reviewing" sx={{ fontSize: '0.8rem' }}>reviewing</MenuItem>
                              <MenuItem value="scheduled" sx={{ fontSize: '0.8rem' }}>scheduled</MenuItem>
                              <MenuItem value="closed" sx={{ fontSize: '0.8rem' }}>closed</MenuItem>
                            </TextField>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>

              <Divider />

              {/* Immutable Consent Log Audit */}
              <Box>
                <Typography sx={{ fontSize: '0.96rem', fontWeight: 700, color: '#1A1A1A', mb: 1.5 }}>
                  Immutable DPDP Consent Ledger (/ai-hub/consent)
                </Typography>
                <TableContainer sx={{ border: '1px solid rgba(26,26,26,0.08)', borderRadius: '6px' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Receipt</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Action</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Hub</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Role</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Purpose</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Lang / Notice</TableCell>
                        <TableCell sx={{ fontWeight: 700, bgcolor: '#F8F7F4' }}>Recorded At</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {consents.map((c) => (
                        <TableRow key={c.id} hover>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                            <Box>{c.receiptCode}</Box>
                            {c.originalReceiptCode && (
                              <Box sx={{ color: '#991B1B', fontSize: '0.7rem' }}>
                                ref: {c.originalReceiptCode}
                              </Box>
                            )}
                          </TableCell>
                          <TableCell
                            sx={{
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              color: c.action === 'grant' ? '#15803D' : '#991B1B',
                              textTransform: 'uppercase',
                            }}
                          >
                            {c.action}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.8rem' }}>
                            {c.hubCode} · {c.hubName}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.8rem', textTransform: 'capitalize' }}>
                            {c.role}
                            {c.participantLabel ? ` (${c.participantLabel})` : ''}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.8rem' }}>
                            {formatPurposeLabel(c.purpose)}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            {c.language.toUpperCase()} · {c.noticeVersion}
                          </TableCell>
                          <TableCell sx={{ fontSize: '0.76rem', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                            {new Date(c.recordedAt).toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            </Box>
          )}
        </Box>
      </Container>

      {/* Log Capture Batch Modal */}
      <Dialog open={batchModalOpen} onClose={() => setBatchModalOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.6rem', fontWeight: 600 }}>
          Log POV Capture Batch
        </DialogTitle>
        <Box component="form" onSubmit={handleCreateBatch}>
          <DialogContent sx={{ display: 'grid', gap: 2, pt: 1 }}>
            <TextField
              select
              label="Hub"
              fullWidth
              size="small"
              required
              value={batchForm.hubId}
              onChange={(e) => setBatchForm((p) => ({ ...p, hubId: e.target.value }))}
            >
              {hubs.map((h) => (
                <MenuItem key={h.id} value={h.id}>
                  {h.hubCode} · {h.shopName} ({h.tradeType})
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Client Organization"
              fullWidth
              size="small"
              required
              value={batchForm.clientOrganization}
              onChange={(e) => setBatchForm((p) => ({ ...p, clientOrganization: e.target.value }))}
            />
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <TextField
                  label="Recorded Hours"
                  type="number"
                  size="small"
                  fullWidth
                  required
                  inputProps={{ min: 0, step: 0.5 }}
                  value={batchForm.recordedHours}
                  onChange={(e) => setBatchForm((p) => ({ ...p, recordedHours: e.target.value }))}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  label="Approved Hours"
                  type="number"
                  size="small"
                  fullWidth
                  inputProps={{ min: 0, step: 0.5 }}
                  value={batchForm.approvedHours}
                  onChange={(e) => setBatchForm((p) => ({ ...p, approvedHours: e.target.value }))}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  label="Worker Rate (INR/hr)"
                  type="number"
                  size="small"
                  fullWidth
                  inputProps={{ min: 0 }}
                  value={batchForm.workerRateInr}
                  onChange={(e) => setBatchForm((p) => ({ ...p, workerRateInr: e.target.value }))}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  label="Client Rate (INR/hr)"
                  type="number"
                  size="small"
                  fullWidth
                  inputProps={{ min: 0 }}
                  value={batchForm.clientRateInr}
                  onChange={(e) => setBatchForm((p) => ({ ...p, clientRateInr: e.target.value }))}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  label="Captured Date"
                  type="date"
                  size="small"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  value={batchForm.capturedOn}
                  onChange={(e) => setBatchForm((p) => ({ ...p, capturedOn: e.target.value }))}
                />
              </Grid>
              <Grid item xs={6}>
                <TextField
                  select
                  label="Status"
                  size="small"
                  fullWidth
                  value={batchForm.status}
                  onChange={(e) => setBatchForm((p) => ({ ...p, status: e.target.value as BatchStatus }))}
                >
                  <MenuItem value="pending_qa">pending_qa</MenuItem>
                  <MenuItem value="approved" disabled={!batchForm.faceBlurVerified}>
                    approved
                  </MenuItem>
                  <MenuItem value="paid" disabled={!batchForm.faceBlurVerified}>
                    paid
                  </MenuItem>
                  <MenuItem value="rejected">rejected</MenuItem>
                </TextField>
              </Grid>
            </Grid>
            <FormControlLabel
              control={
                <Checkbox
                  checked={batchForm.faceBlurVerified}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setBatchForm((p) => ({
                      ...p,
                      faceBlurVerified: checked,
                      status: !checked && (p.status === 'approved' || p.status === 'paid') ? 'pending_qa' : p.status,
                    }));
                  }}
                />
              }
              label={<Typography sx={{ fontSize: '0.84rem' }}>Bystander face blurring verified</Typography>}
            />
            <TextField
              label="QA Notes"
              size="small"
              fullWidth
              multiline
              rows={2}
              value={batchForm.qaNotes}
              onChange={(e) => setBatchForm((p) => ({ ...p, qaNotes: e.target.value }))}
            />
            <Box
              sx={{
                bgcolor: '#FAF8F5',
                border: '1px solid rgba(26,26,26,0.08)',
                borderRadius: '6px',
                p: 1.5,
                display: 'flex',
                justifyContent: 'space-between',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <Typography sx={{ fontSize: '0.82rem' }}>
                Worker Payout: <strong>{formatInr(liveWorkerPayoutPreview)}</strong>
              </Typography>
              <Typography sx={{ fontSize: '0.82rem', color: '#15803D' }}>
                Gross Margin: <strong>{formatInr(liveGrossMarginPreview)}</strong>
              </Typography>
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setBatchModalOpen(false)} sx={{ textTransform: 'none', color: '#555' }}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={batchSaving}
              sx={{
                bgcolor: '#1A1A1A',
                backgroundImage: 'none',
                color: '#FFFFFF',
                textTransform: 'none',
                fontWeight: 600,
                '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
              }}
            >
              {batchSaving ? 'Saving...' : 'Save Batch'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </AiHubShell>
  );
};
