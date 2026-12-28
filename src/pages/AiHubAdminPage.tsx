import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Container,
  Typography,
  Button,
  Grid,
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
  Paper,
  Switch,
  FormControlLabel,
  Checkbox,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Snackbar,
  CircularProgress,
  IconButton,
  Tooltip,
  OutlinedInput,
  Select,
  InputLabel,
  FormControl,
  ListItemText,
} from '@mui/material';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import AddIcon from '@mui/icons-material/Add';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { AiHubShell } from '../components/aiHub/AiHubShell';
import {
  fetchHubAuthStatus,
  setupHubAdminKey,
  loginHubAdmin,
  fetchAdminOverview,
  fetchAdminHubs,
  createAdminHub,
  bulkImportHubs,
  patchAdminHub,
  fetchAdminBatches,
  createAdminBatch,
  patchAdminBatch,
  fetchAdminInquiries,
  patchAdminInquiry,
  fetchAdminConsents,
} from '../services/aiHubClient';
import {
  AiHubSummaryKpis,
  BeautyHub,
  CaptureBatch,
  VendorInquiry,
  ConsentLog,
  HubStage,
  HubTradeCategory,
  WifiAvailability,
  HubOpportunity,
  BatchStatus,
  VendorInquiryStatus,
  BHOPAL_LOCALITIES,
  TRADE_CATEGORIES,
  WIFI_OPTIONS,
  HUB_STAGES,
  VENDOR_INQUIRY_STATUSES,
  formatHubStageLabel,
  formatVendorStatusLabel,
  formatPurposeLabel,
  formatRoleLabel,
  maskIndianPhone,
} from '../types/aiHub';

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function parseCsvText(raw: string): Array<Record<string, string>> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const splitLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"' && inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  return lines.slice(1).map((line) => {
    const cols = splitLine(line);
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = cols[idx] ?? '';
    });
    return record;
  });
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const AiHubAdminPage: React.FC = () => {
  // Token kept strictly in React memory (never persisted in browser storage).
  const [token, setToken] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState(0);
  const [loadingData, setLoadingData] = useState(false);
  const [overview, setOverview] = useState<AiHubSummaryKpis | null>(null);
  const [hubs, setHubs] = useState<BeautyHub[]>([]);
  const [batches, setBatches] = useState<CaptureBatch[]>([]);
  const [inquiries, setInquiries] = useState<VendorInquiry[]>([]);
  const [consents, setConsents] = useState<ConsentLog[]>([]);
  const [snackbar, setSnackbar] = useState<{ msg: string; severity: 'success' | 'error' } | null>(null);

  // Tab 1 filters
  const [hubSearch, setHubSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [localityFilter, setLocalityFilter] = useState<string>('all');
  const [tradeFilter, setTradeFilter] = useState<string>('all');
  const [cameraOnly, setCameraOnly] = useState(false);
  const [maskPhonesExport, setMaskPhonesExport] = useState(true);

  // Add Hub Dialog
  const [addHubOpen, setAddHubOpen] = useState(false);
  const [newHubShop, setNewHubShop] = useState('');
  const [newHubOwner, setNewHubOwner] = useState('');
  const [newHubPhone, setNewHubPhone] = useState('');
  const [newHubLocality, setNewHubLocality] = useState<string>(BHOPAL_LOCALITIES[0]);
  const [newHubTrade, setNewHubTrade] = useState<HubTradeCategory>('Barbershop');
  const [newHubChairs, setNewHubChairs] = useState('3');
  const [newHubFootfall, setNewHubFootfall] = useState('25');
  const [newHubWifi, setNewHubWifi] = useState<WifiAvailability>('Yes - Good Wi-Fi');
  const [newHubStaff, setNewHubStaff] = useState('2');
  const [newHubOpp, setNewHubOpp] = useState<HubOpportunity>('both');
  const [newHubStage, setNewHubStage] = useState<HubStage>('pipeline');
  const [newHubCamera, setNewHubCamera] = useState(false);
  const [newHubNotes, setNewHubNotes] = useState('');

  // Bulk CSV Import Dialog
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'shopName,ownerName,phone,locality,tradeType,chairCount,dailyAvgFootfall,wifiStatus,staffInterestedCount,stage\n' +
      'Royal Fade Studio,Arjun Verma,+91 90000 77112,MP Nagar,Barbershop,4,35,Yes - Good Wi-Fi,3,pipeline'
  );
  const [importReport, setImportReport] = useState<{
    importedCount: number;
    skippedCount: number;
    errors: Array<{ row: number; reason: string }>;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  // Tab 2 Add Batch Dialog
  const [addBatchOpen, setAddBatchOpen] = useState(false);
  const [batchHubId, setBatchHubId] = useState('');
  const [batchVendor, setBatchVendor] = useState('');
  const [batchTask, setBatchTask] = useState('Clipper Fade POV');
  const [batchRecHours, setBatchRecHours] = useState('4');
  const [batchAppHours, setBatchAppHours] = useState('3.5');
  const [batchWorkerRate, setBatchWorkerRate] = useState('250');
  const [batchVendorRate, setBatchVendorRate] = useState('400');
  const [batchBlurVerified, setBatchBlurVerified] = useState(false);
  const [batchStatus, setBatchStatus] = useState<BatchStatus>('pending_qa');
  const [batchCapturedOn, setBatchCapturedOn] = useState(new Date().toISOString().slice(0, 10));
  const [batchQaNotes, setBatchQaNotes] = useState('');

  // Tab 3 Vendor CRM Edit Dialog
  const [editingInquiry, setEditingInquiry] = useState<VendorInquiry | null>(null);
  const [inqStatus, setInqStatus] = useState<VendorInquiryStatus>('new');
  const [inqAssignedHubs, setInqAssignedHubs] = useState<string[]>([]);
  const [inqQuotedRate, setInqQuotedRate] = useState('');
  const [inqDealValue, setInqDealValue] = useState('');

  const notify = (msg: string, severity: 'success' | 'error' = 'success') => {
    setSnackbar({ msg, severity });
  };

  useEffect(() => {
    let active = true;
    fetchHubAuthStatus()
      .then((res) => {
        if (!active) return;
        setNeedsSetup(res.needsSetup);
        setEnvConfigured(res.envConfigured);
      })
      .catch(() => {
        if (active) setAuthError('Unable to reach auth service.');
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadAllData = useCallback(async (authToken: string) => {
    setLoadingData(true);
    try {
      const [ov, hubRows, batchRows, inqRows, consentRows] = await Promise.all([
        fetchAdminOverview(authToken),
        fetchAdminHubs(authToken),
        fetchAdminBatches(authToken),
        fetchAdminInquiries(authToken),
        fetchAdminConsents(authToken),
      ]);
      setOverview(ov);
      setHubs(hubRows);
      setBatches(batchRows);
      setInquiries(inqRows);
      setConsents(consentRows);
      if (hubRows.length > 0 && !batchHubId) {
        const firstApproved = hubRows.find((h) => h.stage === 'approved' || h.stage === 'pilot_active');
        setBatchHubId((firstApproved ?? hubRows[0]).id);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load dashboard data.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [batchHubId]);

  useEffect(() => {
    if (token) {
      loadAllData(token);
    }
  }, [token, loadAllData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = needsSetup
        ? await setupHubAdminKey(passcodeInput)
        : await loginHubAdmin(passcodeInput);
      setToken(res.token);
      setPasscodeInput('');
      setNeedsSetup(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const approvedHubOptions = useMemo(
    () => hubs.filter((h) => h.stage === 'approved' || h.stage === 'pilot_active'),
    [hubs]
  );

  const hubMapById = useMemo(() => {
    const map = new Map<string, BeautyHub>();
    hubs.forEach((h) => map.set(h.id, h));
    return map;
  }, [hubs]);

  const filteredHubs = useMemo(() => {
    const q = hubSearch.trim().toLowerCase();
    return hubs.filter((h) => {
      if (stageFilter !== 'all' && h.stage !== stageFilter) return false;
      if (localityFilter !== 'all' && h.locality !== localityFilter) return false;
      if (tradeFilter !== 'all' && h.tradeType !== tradeFilter) return false;
      if (cameraOnly && !h.cameraReady) return false;
      if (q) {
        const hay = `${h.hubCode} ${h.shopName} ${h.ownerName} ${h.locality} ${h.tradeType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [hubs, hubSearch, stageFilter, localityFilter, tradeFilter, cameraOnly]);

  const handlePromoteHubStage = async (hub: BeautyHub, nextStage: HubStage) => {
    if (!token) return;
    try {
      const updated = await patchAdminHub(token, hub.id, { stage: nextStage });
      setHubs((prev) => prev.map((h) => (h.id === hub.id ? updated : h)));
      const ov = await fetchAdminOverview(token);
      setOverview(ov);
      notify(`${updated.hubCode} updated to ${formatHubStageLabel(nextStage)}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Stage update failed.', 'error');
    }
  };

  const handleToggleCameraReady = async (hub: BeautyHub) => {
    if (!token) return;
    try {
      const updated = await patchAdminHub(token, hub.id, { cameraReady: !hub.cameraReady });
      setHubs((prev) => prev.map((h) => (h.id === hub.id ? updated : h)));
      notify(`${updated.hubCode} camera status updated.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Camera status update failed.', 'error');
    }
  };

  const handleCopyQrLink = async (hubCode: string) => {
    const url = `${window.location.origin}/ai-hub/consent?hub=${encodeURIComponent(hubCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      notify(`Copied QR consent URL for ${hubCode}.`);
    } catch {
      notify(url);
    }
  };

  const handleExportHubsCsv = () => {
    downloadCsv(
      `bhopal-ai-hubs-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Hub Code',
        'Shop Name',
        'Owner Name',
        'Phone',
        'Locality',
        'Trade Category',
        'Chairs',
        'Daily Footfall',
        'Wi-Fi',
        'Staff Interested',
        'Camera Ready',
        'Stage',
      ],
      filteredHubs.map((h) => [
        h.hubCode,
        h.shopName,
        h.ownerName,
        maskPhonesExport ? maskIndianPhone(h.phone) : h.phone,
        h.locality,
        h.tradeType,
        h.chairCount,
        h.dailyAvgFootfall,
        h.wifiStatus,
        h.staffInterestedCount,
        h.cameraReady ? 'Yes' : 'No',
        formatHubStageLabel(h.stage),
      ])
    );
  };

  const handleCreateHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      const created = await createAdminHub(token, {
        shopName: newHubShop.trim(),
        ownerName: newHubOwner.trim(),
        phone: newHubPhone.trim(),
        locality: newHubLocality,
        tradeType: newHubTrade,
        chairCount: Math.max(1, Number(newHubChairs) || 1),
        dailyAvgFootfall: Math.max(0, Number(newHubFootfall) || 0),
        wifiStatus: newHubWifi,
        staffInterestedCount: Math.max(1, Number(newHubStaff) || 1),
        cameraReady: newHubCamera,
        preferredOpportunity: newHubOpp,
        stage: newHubStage,
        notes: newHubNotes.trim() || undefined,
      });
      setHubs((prev) => [created, ...prev]);
      const ov = await fetchAdminOverview(token);
      setOverview(ov);
      setAddHubOpen(false);
      setNewHubShop('');
      setNewHubOwner('');
      setNewHubPhone('');
      setNewHubNotes('');
      notify(`Created hub ${created.hubCode}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create hub.', 'error');
    }
  };

  const handleBulkImport = async () => {
    if (!token) return;
    const rows = parseCsvText(csvText);
    if (rows.length === 0) {
      notify('Paste valid CSV data with a header row and at least one record.', 'error');
      return;
    }
    setImporting(true);
    setImportReport(null);
    try {
      const report = await bulkImportHubs(token, rows);
      setImportReport({
        importedCount: report.importedCount,
        skippedCount: report.skippedCount,
        errors: report.errors,
      });
      if (report.importedCount > 0) {
        setHubs((prev) => [...report.hubs, ...prev]);
        const ov = await fetchAdminOverview(token);
        setOverview(ov);
        notify(`Imported ${report.importedCount} hubs.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bulk import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if ((batchStatus === 'approved' || batchStatus === 'paid') && !batchBlurVerified) {
      notify('Face-blur verification is required before marking a batch approved or paid.', 'error');
      return;
    }
    try {
      const created = await createAdminBatch(token, {
        hubId: batchHubId,
        vendorName: batchVendor.trim(),
        taskType: batchTask.trim(),
        recordedHours: Number(batchRecHours) || 0,
        approvedHours: Number(batchAppHours) || 0,
        faceBlurVerified: batchBlurVerified,
        workerRateInr: Number(batchWorkerRate) || 250,
        vendorRateInr: Number(batchVendorRate) || 400,
        status: batchStatus,
        capturedOn: batchCapturedOn,
        qaNotes: batchQaNotes.trim() || undefined,
      });
      setBatches((prev) => [created, ...prev]);
      const ov = await fetchAdminOverview(token);
      setOverview(ov);
      setAddBatchOpen(false);
      setBatchVendor('');
      setBatchQaNotes('');
      setBatchBlurVerified(false);
      notify(`Created batch ${created.batchCode}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create batch.', 'error');
    }
  };

  const handleToggleBatchBlur = async (batch: CaptureBatch) => {
    if (!token) return;
    try {
      const updated = await patchAdminBatch(token, batch.id, {
        faceBlurVerified: !batch.faceBlurVerified,
      });
      setBatches((prev) => prev.map((b) => (b.id === batch.id ? updated : b)));
      notify(`${updated.batchCode} face-blur flag updated.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update blocked.', 'error');
    }
  };

  const handleUpdateBatchStatus = async (batch: CaptureBatch, status: BatchStatus) => {
    if (!token) return;
    if ((status === 'approved' || status === 'paid') && !batch.faceBlurVerified) {
      notify('Verify face-blurring first before setting status to Approved or Paid.', 'error');
      return;
    }
    try {
      const updated = await patchAdminBatch(token, batch.id, { status });
      setBatches((prev) => prev.map((b) => (b.id === batch.id ? updated : b)));
      const ov = await fetchAdminOverview(token);
      setOverview(ov);
      notify(`${updated.batchCode} marked ${status.replace('_', ' ')}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Batch update blocked by QA gate.', 'error');
    }
  };

  const openEditInquiry = (inq: VendorInquiry) => {
    setEditingInquiry(inq);
    setInqStatus(inq.status);
    setInqAssignedHubs(inq.assignedHubIds || []);
    setInqQuotedRate(inq.quotedRateInr !== undefined ? String(inq.quotedRateInr) : '');
    setInqDealValue(inq.dealValueInr !== undefined ? String(inq.dealValueInr) : '');
  };

  const handleSaveInquiry = async () => {
    if (!token || !editingInquiry) return;
    try {
      const updated = await patchAdminInquiry(token, editingInquiry.id, {
        status: inqStatus,
        assignedHubIds: inqAssignedHubs,
        quotedRateInr: inqQuotedRate.trim() === '' ? null : Number(inqQuotedRate),
        dealValueInr: inqDealValue.trim() === '' ? null : Number(inqDealValue),
      });
      setInquiries((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      const ov = await fetchAdminOverview(token);
      setOverview(ov);
      setEditingInquiry(null);
      notify(`Updated deal ${updated.referenceCode}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update deal.', 'error');
    }
  };

  const handleExportComplianceCsv = () => {
    downloadCsv(
      `dpdp-consent-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Receipt Code',
        'Timestamp',
        'Action',
        'Original Receipt',
        'Hub Code',
        'Role',
        'Language',
        'Purpose',
        'Notice Version',
        'Effective Status',
        'Session Ref Hashed',
      ],
      consents.map((c) => [
        c.receiptCode,
        c.recordedAt,
        c.action,
        c.originalReceiptCode ?? '',
        c.hubCode,
        formatRoleLabel(c.role),
        c.language,
        formatPurposeLabel(c.purpose),
        c.noticeVersion,
        c.effectiveStatus,
        c.hasSessionRef ? 'Yes' : 'No',
      ])
    );
  };

  // Batch modal preview calculations
  const previewAppHours = Number(batchAppHours) || 0;
  const previewWorkerRate = Number(batchWorkerRate) || 0;
  const previewVendorRate = Number(batchVendorRate) || 0;
  const previewWorkerPayout = previewAppHours * previewWorkerRate;
  const previewNetMargin = previewAppHours * (previewVendorRate - previewWorkerRate);

  // Auth Gate UI
  if (!token) {
    return (
      <AiHubShell variant="ops">
        <Container maxWidth="xs" sx={{ py: { xs: 7, md: 12 }, px: 2 }}>
          <Paper
            elevation={0}
            sx={{
              p: 4,
              border: '1px solid rgba(26, 26, 26, 0.1)',
              borderRadius: '8px',
              bgcolor: '#FFFFFF',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 2 }}>
              <LockOutlinedIcon sx={{ color: '#8C4852', fontSize: 22 }} />
              <Typography sx={{ fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#8C4852' }}>
                Protected Operations Desk
              </Typography>
            </Box>
            <Typography
              component="h1"
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: '1.9rem',
                fontWeight: 600,
                color: '#1A1A1A',
                mb: 1,
              }}
            >
              {needsSetup ? 'Initialize Admin Passcode' : 'Admin Sign In'}
            </Typography>
            <Typography sx={{ fontSize: '0.84rem', color: '#5D5852', lineHeight: 1.55, mb: 3 }}>
              {authChecking
                ? 'Checking security configuration...'
                : needsSetup
                  ? 'ADMIN_HUB_KEY is not set in this environment. Set a temporary passcode (minimum 8 characters) to unlock the workspace.'
                  : envConfigured
                    ? 'Enter your ADMIN_HUB_KEY to access hub operations, batch ledgers, vendor CRM, and DPDP audit logs.'
                    : 'Enter your operations passcode to unlock the workspace. Sessions stay in memory only.'}
            </Typography>
            {authError && (
              <Alert severity="error" sx={{ mb: 2.5 }}>
                {authError}
              </Alert>
            )}
            <Box component="form" onSubmit={handleAuthSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label={needsSetup ? 'New Operations Passcode' : 'Admin Passcode'}
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                required
                fullWidth
                size="small"
                autoComplete="current-password"
              />
              <Button
                type="submit"
                variant="contained"
                disabled={authChecking || authSubmitting}
                sx={{
                  bgcolor: '#1A1A1A',
                  backgroundImage: 'none',
                  color: '#FFFFFF',
                  textTransform: 'none',
                  fontWeight: 600,
                  py: 1.2,
                  borderRadius: '6px',
                  '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                }}
              >
                {authSubmitting ? 'Verifying...' : needsSetup ? 'Set Passcode & Enter' : 'Unlock Workspace'}
              </Button>
            </Box>
          </Paper>
        </Container>
      </AiHubShell>
    );
  }

  return (
    <AiHubShell variant="ops" hideFooter>
      <Container maxWidth={false} sx={{ px: { xs: 2, md: 4 }, py: 3 }}>
        {/* Header Bar */}
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 2,
            mb: 3,
          }}
        >
          <Box>
            <Typography
              component="h1"
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: { xs: '1.65rem', md: '2rem' },
                fontWeight: 600,
                color: '#1A1A1A',
                lineHeight: 1.1,
              }}
            >
              AI Hub Operations &amp; Vendor CRM
            </Typography>
            <Typography sx={{ fontSize: '0.82rem', color: '#615C56', mt: 0.4 }}>
              Bhopal field tracker, POV capture payout ledger, vendor pipeline, and DPDP consent audit log.
            </Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<LogoutOutlinedIcon />}
            onClick={() => setToken(null)}
            sx={{
              borderColor: 'rgba(26,26,26,0.2)',
              color: '#1A1A1A',
              textTransform: 'none',
              fontSize: '0.8rem',
              fontWeight: 600,
              borderRadius: '6px',
            }}
          >
            Lock Session
          </Button>
        </Box>

        {/* Top 6-KPI Summary Bar */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {[
            { label: 'Approved Hubs', value: overview?.approvedHubsCount ?? 0 },
            { label: 'Pipeline Hubs', value: overview?.pipelineHubsCount ?? 0 },
            { label: 'Active Vendor Inquiries', value: overview?.activeVendorInquiriesCount ?? 0 },
            { label: 'Total Recorded Hours', value: (overview?.totalRecordedHours ?? 0).toFixed(1) },
            { label: 'Approved Billable Hours', value: (overview?.approvedBillableHours ?? 0).toFixed(1) },
            { label: 'Net Vendor Margin', value: formatInr(overview?.netVendorMarginInr ?? 0), accent: true },
          ].map((kpi) => (
            <Grid item xs={6} sm={4} md={2} key={kpi.label}>
              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  border: '1px solid rgba(26,26,26,0.08)',
                  borderRadius: '8px',
                  bgcolor: '#FFFFFF',
                  height: '100%',
                }}
              >
                <Typography sx={{ fontSize: '0.73rem', color: '#6A655F', fontWeight: 500, mb: 0.75 }}>
                  {kpi.label}
                </Typography>
                <Typography
                  sx={{
                    fontSize: '1.45rem',
                    fontWeight: 700,
                    color: kpi.accent ? '#2D5A3D' : '#1A1A1A',
                    fontVariantNumeric: 'tabular-nums',
                    lineHeight: 1.1,
                  }}
                >
                  {kpi.value}
                </Typography>
              </Paper>
            </Grid>
          ))}
        </Grid>

        {/* Workspace Tabs */}
        <Paper
          elevation={0}
          sx={{
            border: '1px solid rgba(26,26,26,0.08)',
            borderRadius: '8px',
            bgcolor: '#FFFFFF',
            overflow: 'hidden',
          }}
        >
          <Box sx={{ borderBottom: '1px solid rgba(26,26,26,0.08)', px: { xs: 1, md: 2 } }}>
            <Tabs
              value={tab}
              onChange={(_, val: number) => setTab(val)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{
                '& .MuiTab-root': {
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '0.83rem',
                  color: '#5C5751',
                  minHeight: 48,
                  '&.Mui-selected': { color: '#1A1A1A' },
                },
                '& .MuiTabs-indicator': { bgcolor: '#8C4852' },
              }}
            >
              <Tab label={`Hub Network (${hubs.length})`} />
              <Tab label={`POV Batch Ledger (${batches.length})`} />
              <Tab label={`Vendor CRM (${inquiries.length})`} />
              <Tab label={`DPDP Audit Log (${consents.length})`} />
            </Tabs>
          </Box>

          {loadingData ? (
            <Box sx={{ py: 8, display: 'flex', justifyContent: 'center' }}>
              <CircularProgress size={28} sx={{ color: '#8C4852' }} />
            </Box>
          ) : (
            <Box sx={{ p: { xs: 2, md: 3 } }}>
              {/* TAB 1: HUB ONBOARDING & NETWORK TRACKER */}
              {tab === 0 && (
                <Box>
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 1.5,
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      mb: 2.5,
                    }}
                  >
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                      <TextField
                        size="small"
                        placeholder="Search code, shop, owner..."
                        value={hubSearch}
                        onChange={(e) => setHubSearch(e.target.value)}
                        sx={{ minWidth: { xs: 0, sm: 210 }, width: { xs: '100%', sm: 'auto' } }}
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
                        {HUB_STAGES.map((st) => (
                          <MenuItem key={st} value={st}>
                            {formatHubStageLabel(st)}
                          </MenuItem>
                        ))}
                      </TextField>
                      <TextField
                        select
                        size="small"
                        label="Locality"
                        value={localityFilter}
                        onChange={(e) => setLocalityFilter(e.target.value)}
                        sx={{ minWidth: 145 }}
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
                        sx={{ minWidth: 155 }}
                      >
                        <MenuItem value="all">All Trades</MenuItem>
                        {TRADE_CATEGORIES.map((tr) => (
                          <MenuItem key={tr} value={tr}>
                            {tr}
                          </MenuItem>
                        ))}
                      </TextField>
                      <FormControlLabel
                        control={
                          <Checkbox
                            size="small"
                            checked={cameraOnly}
                            onChange={(e) => setCameraOnly(e.target.checked)}
                          />
                        }
                        label={<Typography sx={{ fontSize: '0.8rem' }}>Camera Ready</Typography>}
                      />
                    </Box>

                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                      <FormControlLabel
                        control={
                          <Switch
                            size="small"
                            checked={maskPhonesExport}
                            onChange={(e) => setMaskPhonesExport(e.target.checked)}
                          />
                        }
                        label={<Typography sx={{ fontSize: '0.78rem' }}>Mask phones in CSV</Typography>}
                      />
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<DownloadOutlinedIcon />}
                        onClick={handleExportHubsCsv}
                        sx={{ textTransform: 'none', borderColor: 'rgba(26,26,26,0.2)', color: '#1A1A1A', fontWeight: 600 }}
                      >
                        Export CSV
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<UploadFileOutlinedIcon />}
                        onClick={() => {
                          setImportReport(null);
                          setImportOpen(true);
                        }}
                        sx={{ textTransform: 'none', borderColor: 'rgba(26,26,26,0.2)', color: '#1A1A1A', fontWeight: 600 }}
                      >
                        Bulk CSV Import
                      </Button>
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<AddIcon />}
                        onClick={() => setAddHubOpen(true)}
                        sx={{
                          bgcolor: '#1A1A1A',
                          backgroundImage: 'none',
                          color: '#FFFFFF',
                          textTransform: 'none',
                          fontWeight: 600,
                          '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                        }}
                      >
                        Add Hub
                      </Button>
                    </Box>
                  </Box>

                  <Typography sx={{ fontSize: '0.78rem', color: '#6A655F', mb: 1.5, fontVariantNumeric: 'tabular-nums' }}>
                    Showing {filteredHubs.length} of {hubs.length} shops
                  </Typography>

                  <TableContainer sx={{ maxHeight: 540, border: '1px solid rgba(26,26,26,0.08)', borderRadius: '6px' }}>
                    <Table stickyHeader size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Hub Code</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Shop / Owner</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Phone</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Locality</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Trade</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="right">Chairs / Footfall</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="center">Camera Ready</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Stage</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="center">QR Link</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {filteredHubs.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={9} align="center" sx={{ py: 4, color: '#6A655F', fontSize: '0.84rem' }}>
                              No beauty or barber hubs match the current filter. Use Add Hub or Bulk CSV Import to populate the network.
                            </TableCell>
                          </TableRow>
                        ) : (
                        filteredHubs.map((hub) => (
                          <TableRow key={hub.id} hover>
                            <TableCell sx={{ fontSize: '0.78rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                              {hub.hubCode}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.79rem' }}>
                              <Box sx={{ fontWeight: 600, color: '#1A1A1A' }}>{hub.shopName}</Box>
                              <Box sx={{ fontSize: '0.73rem', color: '#6A655F' }}>{hub.ownerName}</Box>
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.76rem', color: '#4A4540', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                              {hub.phone}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.78rem' }}>{hub.locality}</TableCell>
                            <TableCell sx={{ fontSize: '0.78rem' }}>{hub.tradeType}</TableCell>
                            <TableCell sx={{ fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums' }} align="right">
                              {hub.chairCount} / {hub.dailyAvgFootfall}
                            </TableCell>
                            <TableCell align="center">
                              <Switch
                                size="small"
                                checked={hub.cameraReady}
                                onChange={() => handleToggleCameraReady(hub)}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                select
                                size="small"
                                value={hub.stage}
                                onChange={(e) => handlePromoteHubStage(hub, e.target.value as HubStage)}
                                sx={{ minWidth: 122, '& .MuiInputBase-input': { fontSize: '0.76rem', py: 0.6 } }}
                              >
                                {HUB_STAGES.map((st) => (
                                  <MenuItem key={st} value={st} sx={{ fontSize: '0.78rem' }}>
                                    {formatHubStageLabel(st)}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </TableCell>
                            <TableCell align="center">
                              <Tooltip title="Copy shop-specific QR consent URL">
                                <IconButton size="small" onClick={() => handleCopyQrLink(hub.hubCode)}>
                                  <ContentCopyOutlinedIcon sx={{ fontSize: 16 }} />
                                </IconButton>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}

              {/* TAB 2: AI TRAINING & POV CAPTURE BATCH LEDGER */}
              {tab === 1 && (
                <Box>
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 2,
                      mb: 2.5,
                    }}
                  >
                    <Typography sx={{ fontSize: '0.84rem', color: '#56514B' }}>
                      Default rates: ₹250/hr worker payout, ₹400/hr vendor billing. Unblurred batches cannot be marked Approved or Paid.
                    </Typography>
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<AddIcon />}
                      onClick={() => setAddBatchOpen(true)}
                      sx={{
                        bgcolor: '#1A1A1A',
                        backgroundImage: 'none',
                        color: '#FFFFFF',
                        textTransform: 'none',
                        fontWeight: 600,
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
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Batch / Date</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Vendor</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Hub / Task</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="right">Rec / App Hrs</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="right">Worker / Vendor Rate</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="right">Worker Payout</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="right">Net Margin</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="center">Face Blur Verified</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Status</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {batches.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={9} align="center" sx={{ py: 4, color: '#6A655F', fontSize: '0.84rem' }}>
                              No POV capture batches logged yet. Click Log Capture Batch to record your first session.
                            </TableCell>
                          </TableRow>
                        ) : (
                        batches.map((b) => (
                          <TableRow key={b.id} hover>
                            <TableCell sx={{ fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                              <Box sx={{ fontWeight: 700 }}>{b.batchCode}</Box>
                              <Box sx={{ fontSize: '0.72rem', color: '#6A655F' }}>{b.capturedOn}</Box>
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.79rem', fontWeight: 600 }}>{b.vendorName}</TableCell>
                            <TableCell sx={{ fontSize: '0.78rem' }}>
                              <Box sx={{ fontWeight: 600 }}>{b.hubCode}</Box>
                              <Box sx={{ fontSize: '0.72rem', color: '#6A655F' }}>{b.taskType}</Box>
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums' }} align="right">
                              {b.recordedHours.toFixed(1)} / {b.approvedHours.toFixed(1)}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.76rem', fontVariantNumeric: 'tabular-nums', color: '#5D5852' }} align="right">
                              {formatInr(b.workerRateInr)} / {formatInr(b.vendorRateInr)}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums' }} align="right">
                              {formatInr(b.workerPayoutInr)}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.78rem', fontWeight: 700, color: '#2D5A3D', fontVariantNumeric: 'tabular-nums' }} align="right">
                              {formatInr(b.netMarginInr)}
                            </TableCell>
                            <TableCell align="center">
                              <Switch
                                size="small"
                                checked={b.faceBlurVerified}
                                onChange={() => handleToggleBatchBlur(b)}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                select
                                size="small"
                                value={b.status}
                                onChange={(e) => handleUpdateBatchStatus(b, e.target.value as BatchStatus)}
                                sx={{ minWidth: 120, '& .MuiInputBase-input': { fontSize: '0.76rem', py: 0.6 } }}
                              >
                                <MenuItem value="pending_qa" sx={{ fontSize: '0.78rem' }}>Pending QA</MenuItem>
                                <MenuItem value="approved" disabled={!b.faceBlurVerified} sx={{ fontSize: '0.78rem' }}>
                                  Approved
                                </MenuItem>
                                <MenuItem value="paid" disabled={!b.faceBlurVerified} sx={{ fontSize: '0.78rem' }}>
                                  Paid
                                </MenuItem>
                                <MenuItem value="rejected" sx={{ fontSize: '0.78rem' }}>Rejected</MenuItem>
                              </TextField>
                            </TableCell>
                          </TableRow>
                        ))
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}

              {/* TAB 3: VENDOR & CLIENT DEAL PIPELINE (CRM) */}
              {tab === 2 && (
                <Box>
                  <Typography sx={{ fontSize: '0.84rem', color: '#56514B', mb: 2.5 }}>
                    Track incoming vendor briefs from initial inquiry through contract signing. Assign approved Bhopal hubs and commercial rates to each deal.
                  </Typography>
                  <TableContainer sx={{ border: '1px solid rgba(26,26,26,0.08)', borderRadius: '6px' }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Ref / Company</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Contact</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Project / Trade</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Target Volume</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Assigned Hubs</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="right">Quoted / Deal Value</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Status</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }} align="center">Manage</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {inquiries.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} align="center" sx={{ py: 4, color: '#6A655F', fontSize: '0.84rem' }}>
                              No vendor inquiries received yet. Incoming briefs from /ai-hub appear here automatically.
                            </TableCell>
                          </TableRow>
                        ) : (
                        inquiries.map((inq) => (
                          <TableRow key={inq.id} hover>
                            <TableCell sx={{ fontSize: '0.78rem' }}>
                              <Box sx={{ fontWeight: 700 }}>{inq.companyName}</Box>
                              <Box sx={{ fontSize: '0.72rem', color: '#6A655F', fontVariantNumeric: 'tabular-nums' }}>
                                {inq.referenceCode}
                              </Box>
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.77rem' }}>
                              <Box>{inq.contactPerson}</Box>
                              <Box sx={{ fontSize: '0.72rem', color: '#6A655F' }}>{inq.workEmail}</Box>
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.77rem' }}>
                              <Box sx={{ fontWeight: 500 }}>{inq.inquiryType}</Box>
                              <Box sx={{ fontSize: '0.72rem', color: '#6A655F' }}>{inq.targetTrade}</Box>
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.78rem' }}>{inq.targetVolume}</TableCell>
                            <TableCell sx={{ fontSize: '0.75rem', color: '#4A4540', fontVariantNumeric: 'tabular-nums' }}>
                              {inq.assignedHubIds.length > 0
                                ? inq.assignedHubIds
                                    .map((id) => hubMapById.get(id)?.hubCode ?? id.slice(0, 6))
                                    .join(', ')
                                : 'None'}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.78rem', fontVariantNumeric: 'tabular-nums' }} align="right">
                              <Box>{inq.quotedRateInr !== undefined ? `${formatInr(inq.quotedRateInr)}/unit` : 'Unquoted'}</Box>
                              <Box sx={{ fontSize: '0.72rem', fontWeight: 700, color: '#2D5A3D' }}>
                                {inq.dealValueInr !== undefined ? formatInr(inq.dealValueInr) : ''}
                              </Box>
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.76rem', fontWeight: 600 }}>
                              {formatVendorStatusLabel(inq.status)}
                            </TableCell>
                            <TableCell align="center">
                              <Tooltip title="Manage deal, hubs, and pricing">
                                <IconButton size="small" onClick={() => openEditInquiry(inq)}>
                                  <EditOutlinedIcon sx={{ fontSize: 17 }} />
                                </IconButton>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}

              {/* TAB 4: CONSENT & COMPLIANCE AUDIT LOG */}
              {tab === 3 && (
                <Box>
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 2,
                      mb: 2.5,
                    }}
                  >
                    <Typography sx={{ fontSize: '0.84rem', color: '#56514B' }}>
                      Read-only, append-only DPDP consent ledger. Revocations add a new record without deleting prior grant rows.
                    </Typography>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<DownloadOutlinedIcon />}
                      onClick={handleExportComplianceCsv}
                      sx={{ textTransform: 'none', borderColor: 'rgba(26,26,26,0.2)', color: '#1A1A1A', fontWeight: 600 }}
                    >
                      Export Compliance CSV
                    </Button>
                  </Box>

                  <TableContainer sx={{ border: '1px solid rgba(26,26,26,0.08)', borderRadius: '6px' }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Receipt Code</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Timestamp</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Hub</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Role</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Lang</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Purpose</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Notice</TableCell>
                          <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem' }}>Status</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {consents.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} align="center" sx={{ py: 4, color: '#6A655F', fontSize: '0.84rem' }}>
                              No DPDP consent entries recorded yet. Submissions from /ai-hub/consent are logged here append-only.
                            </TableCell>
                          </TableRow>
                        ) : (
                        consents.map((c) => (
                          <TableRow key={c.id} hover>
                            <TableCell sx={{ fontSize: '0.77rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                              <Box>{c.receiptCode}</Box>
                              {c.originalReceiptCode && (
                                <Box sx={{ fontSize: '0.7rem', color: '#8C4852' }}>
                                  Revokes: {c.originalReceiptCode}
                                </Box>
                              )}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                              {new Date(c.recordedAt).toLocaleString()}
                            </TableCell>
                            <TableCell sx={{ fontSize: '0.78rem', fontWeight: 600 }}>{c.hubCode}</TableCell>
                            <TableCell sx={{ fontSize: '0.78rem' }}>{formatRoleLabel(c.role)}</TableCell>
                            <TableCell sx={{ fontSize: '0.76rem', textTransform: 'uppercase' }}>{c.language}</TableCell>
                            <TableCell sx={{ fontSize: '0.78rem' }}>{formatPurposeLabel(c.purpose)}</TableCell>
                            <TableCell sx={{ fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums' }}>{c.noticeVersion}</TableCell>
                            <TableCell
                              sx={{
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                color:
                                  c.effectiveStatus === 'active'
                                    ? '#2D5A3D'
                                    : c.effectiveStatus === 'revoked'
                                      ? '#8C4852'
                                      : '#6A655F',
                              }}
                            >
                              {c.effectiveStatus === 'active'
                                ? 'Active'
                                : c.effectiveStatus === 'revoked'
                                  ? 'Revoked'
                                  : 'Revocation Entry'}
                            </TableCell>
                          </TableRow>
                        ))
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}
            </Box>
          )}
        </Paper>
      </Container>

      {/* Dialog: Manual Add Hub */}
      <Dialog open={addHubOpen} onClose={() => setAddHubOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.6rem', fontWeight: 600 }}>
          Add Beauty or Barber Hub
        </DialogTitle>
        <Box component="form" onSubmit={handleCreateHub}>
          <DialogContent dividers>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField label="Shop Name" value={newHubShop} onChange={(e) => setNewHubShop(e.target.value)} required fullWidth size="small" />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Owner Name" value={newHubOwner} onChange={(e) => setNewHubOwner(e.target.value)} required fullWidth size="small" />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Phone" value={newHubPhone} onChange={(e) => setNewHubPhone(e.target.value)} required fullWidth size="small" />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select label="Locality" value={newHubLocality} onChange={(e) => setNewHubLocality(e.target.value)} fullWidth size="small">
                  {BHOPAL_LOCALITIES.map((l) => (
                    <MenuItem key={l} value={l}>{l}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select label="Trade Category" value={newHubTrade} onChange={(e) => setNewHubTrade(e.target.value as HubTradeCategory)} fullWidth size="small">
                  {TRADE_CATEGORIES.map((tr) => (
                    <MenuItem key={tr} value={tr}>{tr}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select label="Wi-Fi Status" value={newHubWifi} onChange={(e) => setNewHubWifi(e.target.value as WifiAvailability)} fullWidth size="small">
                  {WIFI_OPTIONS.map((w) => (
                    <MenuItem key={w} value={w}>{w}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={4}>
                <TextField label="Chairs" type="number" inputProps={{ min: 1 }} value={newHubChairs} onChange={(e) => setNewHubChairs(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid item xs={4}>
                <TextField label="Daily Footfall" type="number" inputProps={{ min: 0 }} value={newHubFootfall} onChange={(e) => setNewHubFootfall(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid item xs={4}>
                <TextField label="Staff Interested" type="number" inputProps={{ min: 1 }} value={newHubStaff} onChange={(e) => setNewHubStaff(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid item xs={6}>
                <TextField select label="Stage" value={newHubStage} onChange={(e) => setNewHubStage(e.target.value as HubStage)} fullWidth size="small">
                  {HUB_STAGES.map((st) => (
                    <MenuItem key={st} value={st}>{formatHubStageLabel(st)}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={6}>
                <TextField select label="Opportunity" value={newHubOpp} onChange={(e) => setNewHubOpp(e.target.value as HubOpportunity)} fullWidth size="small">
                  <MenuItem value="pov_recording">POV Recording</MenuItem>
                  <MenuItem value="ai_training">AI Training</MenuItem>
                  <MenuItem value="both">Both</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12}>
                <FormControlLabel
                  control={<Checkbox checked={newHubCamera} onChange={(e) => setNewHubCamera(e.target.checked)} />}
                  label={<Typography sx={{ fontSize: '0.84rem' }}>Camera ready for head-mounted POV</Typography>}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Notes (Optional)" value={newHubNotes} onChange={(e) => setNewHubNotes(e.target.value)} multiline rows={2} fullWidth size="small" />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setAddHubOpen(false)} sx={{ textTransform: 'none', color: '#5D5852' }}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" sx={{ bgcolor: '#1A1A1A', backgroundImage: 'none', textTransform: 'none', fontWeight: 600 }}>
              Save Hub
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Dialog: Bulk CSV Import */}
      <Dialog open={importOpen} onClose={() => setImportOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.6rem', fontWeight: 600 }}>
          Bulk CSV Hub Import
        </DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: '0.84rem', color: '#55504A', mb: 2 }}>
            Paste CSV rows with header columns: shopName, ownerName, phone, locality, tradeType, chairCount, dailyAvgFootfall, wifiStatus, staffInterestedCount, stage.
          </Typography>
          <TextField
            multiline
            rows={7}
            fullWidth
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            sx={{ '& textarea': { fontFamily: 'monospace', fontSize: '0.78rem' } }}
          />
          {importReport && (
            <Alert severity={importReport.errors.length > 0 ? 'warning' : 'success'} sx={{ mt: 2 }}>
              Imported: {importReport.importedCount} | Skipped: {importReport.skippedCount}
              {importReport.errors.length > 0 && (
                <Box sx={{ mt: 0.75, fontSize: '0.78rem' }}>
                  {importReport.errors.slice(0, 5).map((er) => (
                    <div key={`${er.row}-${er.reason}`}>Row {er.row}: {er.reason}</div>
                  ))}
                </Box>
              )}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setImportOpen(false)} sx={{ textTransform: 'none', color: '#5D5852' }}>
            Close
          </Button>
          <Button
            variant="contained"
            disabled={importing}
            onClick={handleBulkImport}
            sx={{ bgcolor: '#1A1A1A', backgroundImage: 'none', textTransform: 'none', fontWeight: 600 }}
          >
            {importing ? 'Importing...' : 'Run Import'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog: Log Capture Batch */}
      <Dialog open={addBatchOpen} onClose={() => setAddBatchOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.6rem', fontWeight: 600 }}>
          Log POV Capture Batch
        </DialogTitle>
        <Box component="form" onSubmit={handleCreateBatch}>
          <DialogContent dividers>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField select label="Hub" value={batchHubId} onChange={(e) => setBatchHubId(e.target.value)} required fullWidth size="small">
                  {hubs.map((h) => (
                    <MenuItem key={h.id} value={h.id}>{h.hubCode} · {h.shopName}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Vendor / Client Name" value={batchVendor} onChange={(e) => setBatchVendor(e.target.value)} required fullWidth size="small" />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Task Type" value={batchTask} onChange={(e) => setBatchTask(e.target.value)} required fullWidth size="small" />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Captured Date" type="date" InputLabelProps={{ shrink: true }} value={batchCapturedOn} onChange={(e) => setBatchCapturedOn(e.target.value)} required fullWidth size="small" />
              </Grid>
              <Grid item xs={6} sm={3}>
                <TextField label="Recorded Hrs" type="number" inputProps={{ min: 0, step: 0.5 }} value={batchRecHours} onChange={(e) => setBatchRecHours(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid item xs={6} sm={3}>
                <TextField label="Approved Hrs" type="number" inputProps={{ min: 0, step: 0.5 }} value={batchAppHours} onChange={(e) => setBatchAppHours(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid item xs={6} sm={3}>
                <TextField label="Worker ₹/hr" type="number" inputProps={{ min: 0 }} value={batchWorkerRate} onChange={(e) => setBatchWorkerRate(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid item xs={6} sm={3}>
                <TextField label="Vendor ₹/hr" type="number" inputProps={{ min: 0 }} value={batchVendorRate} onChange={(e) => setBatchVendorRate(e.target.value)} fullWidth size="small" />
              </Grid>
              <Grid item xs={12}>
                <Box sx={{ p: 1.5, bgcolor: '#F6F5F3', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontVariantNumeric: 'tabular-nums' }}>
                  <span>Worker Payout: <strong>{formatInr(previewWorkerPayout)}</strong></span>
                  <span>Net Margin: <strong style={{ color: '#2D5A3D' }}>{formatInr(previewNetMargin)}</strong></span>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select label="Batch Status" value={batchStatus} onChange={(e) => setBatchStatus(e.target.value as BatchStatus)} fullWidth size="small">
                  <MenuItem value="pending_qa">Pending QA</MenuItem>
                  <MenuItem value="approved" disabled={!batchBlurVerified}>Approved</MenuItem>
                  <MenuItem value="paid" disabled={!batchBlurVerified}>Paid</MenuItem>
                  <MenuItem value="rejected">Rejected</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6} sx={{ display: 'flex', alignItems: 'center' }}>
                <FormControlLabel
                  control={<Checkbox checked={batchBlurVerified} onChange={(e) => setBatchBlurVerified(e.target.checked)} />}
                  label={<Typography sx={{ fontSize: '0.82rem' }}>Face blur verified</Typography>}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField label="QA Notes (Optional)" value={batchQaNotes} onChange={(e) => setBatchQaNotes(e.target.value)} multiline rows={2} fullWidth size="small" />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setAddBatchOpen(false)} sx={{ textTransform: 'none', color: '#5D5852' }}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" sx={{ bgcolor: '#1A1A1A', backgroundImage: 'none', textTransform: 'none', fontWeight: 600 }}>
              Save Batch
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Dialog: Edit Vendor CRM Deal */}
      <Dialog open={Boolean(editingInquiry)} onClose={() => setEditingInquiry(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.6rem', fontWeight: 600 }}>
          Manage Deal: {editingInquiry?.companyName}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ pt: 0.5 }}>
            <Grid item xs={12}>
              <TextField
                select
                label="Deal Status"
                value={inqStatus}
                onChange={(e) => setInqStatus(e.target.value as VendorInquiryStatus)}
                fullWidth
                size="small"
              >
                {VENDOR_INQUIRY_STATUSES.map((st) => (
                  <MenuItem key={st} value={st}>{formatVendorStatusLabel(st)}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth size="small">
                <InputLabel id="assign-hubs-label">Assign Target Approved Hubs</InputLabel>
                <Select
                  labelId="assign-hubs-label"
                  multiple
                  value={inqAssignedHubs}
                  onChange={(e) => setInqAssignedHubs(e.target.value as string[])}
                  input={<OutlinedInput label="Assign Target Approved Hubs" />}
                  renderValue={(selected) =>
                    selected
                      .map((id) => hubMapById.get(id)?.hubCode ?? id)
                      .join(', ')
                  }
                >
                  {approvedHubOptions.map((h) => (
                    <MenuItem key={h.id} value={h.id}>
                      <Checkbox checked={inqAssignedHubs.includes(h.id)} size="small" />
                      <ListItemText
                        primary={`${h.hubCode} · ${h.locality}`}
                        secondary={`${h.shopName} (${h.tradeType})`}
                      />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Quoted Hourly / Shop Rate (INR)"
                type="number"
                inputProps={{ min: 0 }}
                value={inqQuotedRate}
                onChange={(e) => setInqQuotedRate(e.target.value)}
                fullWidth
                size="small"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Total Deal Value (INR)"
                type="number"
                inputProps={{ min: 0 }}
                value={inqDealValue}
                onChange={(e) => setInqDealValue(e.target.value)}
                fullWidth
                size="small"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setEditingInquiry(null)} sx={{ textTransform: 'none', color: '#5D5852' }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSaveInquiry}
            sx={{ bgcolor: '#1A1A1A', backgroundImage: 'none', textTransform: 'none', fontWeight: 600 }}
          >
            Save Deal
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(snackbar)}
        autoHideDuration={3800}
        onClose={() => setSnackbar(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        {snackbar ? (
          <Alert severity={snackbar.severity} onClose={() => setSnackbar(null)} sx={{ width: '100%' }}>
            {snackbar.msg}
          </Alert>
        ) : undefined}
      </Snackbar>
    </AiHubShell>
  );
};
