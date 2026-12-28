import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  Link as MuiLink,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Stack,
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
import SearchIcon from '@mui/icons-material/Search';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import LinkIcon from '@mui/icons-material/Link';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import LogoutIcon from '@mui/icons-material/Logout';
import RefreshIcon from '@mui/icons-material/Refresh';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import { Product, SupplierDocumentRef } from '../../types';
import {
  downloadDriveFileBlob,
  DriveAuthExpiredError,
  DriveFileItem,
  DriveMimeFilter,
  driveLogout,
  formatDriveBytes,
  googleDriveSignIn,
  initDriveAuth,
  isDriveFolder,
  isDriveImage,
  listDriveFiles,
  suggestSkuForDriveFile,
} from '../../services/googleDriveService';

interface GoogleDriveSupplierPanelProps {
  adminToken: string | null;
  catalog: Product[];
  onProductUpdated: (product: Product) => void;
}

interface FolderCrumb {
  id: string | null;
  name: string;
}

const GoogleGLogo: React.FC = () => (
  <svg
    version="1.1"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 48 48"
    style={{ display: 'block', width: 18, height: 18 }}
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

export const GoogleDriveSupplierPanel: React.FC<GoogleDriveSupplierPanelProps> = ({
  adminToken,
  catalog,
  onProductUpdated,
}) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [mimeFilter, setMimeFilter] = useState<DriveMimeFilter>('all');
  const [breadcrumbs, setBreadcrumbs] = useState<FolderCrumb[]>([{ id: null, name: 'All Drive Files' }]);

  const [skuSelection, setSkuSelection] = useState<Record<string, string>>({});
  const [docTypeSelection, setDocTypeSelection] = useState<
    Record<string, SupplierDocumentRef['docType']>
  >({});
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [previewFile, setPreviewFile] = useState<DriveFileItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id ?? null;

  const fetchFiles = useCallback(
    async (activeToken: string, folderId: string | null, query: string, filter: DriveMimeFilter, pageToken?: string) => {
      setLoadingFiles(true);
      setDriveError(null);
      try {
        const res = await listDriveFiles({
          token: activeToken,
          folderId,
          query,
          mimeFilter: filter,
          pageToken,
        });
        setFiles((prev) => (pageToken ? [...prev, ...res.files] : res.files));
        setNextPageToken(res.nextPageToken);

        // Pre-populate suggested SKU and docType only where not yet set by admin
        setSkuSelection((prev) => {
          const next = { ...prev };
          for (const f of res.files) {
            if (isDriveFolder(f.mimeType) || next[f.id] !== undefined) continue;
            const suggestion = suggestSkuForDriveFile(f.name, catalog);
            next[f.id] = suggestion.sku || '';
          }
          return next;
        });
        setDocTypeSelection((prev) => {
          const next = { ...prev };
          for (const f of res.files) {
            if (isDriveFolder(f.mimeType) || next[f.id]) continue;
            next[f.id] = isDriveImage(f.mimeType)
              ? 'approved_image'
              : f.name.toLowerCase().includes('rate')
              ? 'rate_sheet'
              : 'supplier_authorization';
          }
          return next;
        });
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          setNeedsAuth(true);
          setToken(null);
          setUser(null);
          setAuthNotice(err.message);
        } else {
          setDriveError(err instanceof Error ? err.message : 'Unable to load Google Drive files.');
        }
      } finally {
        setLoadingFiles(false);
      }
    },
    [catalog]
  );

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!needsAuth && token) {
      fetchFiles(token, currentFolderId, search, mimeFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsAuth, token, currentFolderId, mimeFilter]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setDriveError(null);
    try {
      const result = await googleDriveSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
    } catch (err: unknown) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      console.warn('Google Drive sign-in did not complete:', code || 'unknown');
      if (code === 'auth/popup-blocked') {
        setAuthNotice('Your browser blocked the Google sign-in pop-up. Allow pop-ups for this Preview URL and click Sign in with Google again.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('Google sign-in was cancelled before finishing. Click Sign in with Google when you are ready to approve access.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthNotice(`This Preview domain (${window.location.hostname}) is not yet in Firebase Authorized Domains. Add it in Firebase Console → Authentication → Settings → Authorized domains, then retry.`);
      } else if (code === 'auth/operation-not-allowed') {
        setAuthNotice('Google sign-in provider is not enabled in Firebase Authentication yet. Enable it in Firebase Console → Authentication → Sign-in method.');
      } else if (code === 'auth/network-request-failed') {
        setAuthNotice('Network error while contacting Google sign-in. Check your connection and try again.');
      } else {
        const msg = err instanceof Error ? err.message : 'Unexpected sign-in error.';
        setAuthNotice(`Sign-in could not complete (${code || 'unknown'}): ${msg}`);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await driveLogout();
    setUser(null);
    setToken(null);
    setFiles([]);
    setNextPageToken(undefined);
    setBreadcrumbs([{ id: null, name: 'All Drive Files' }]);
    setNeedsAuth(true);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (token) {
      fetchFiles(token, currentFolderId, search, mimeFilter);
    }
  };

  const handleOpenFolder = (folder: DriveFileItem) => {
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const handleBreadcrumbClick = (index: number) => {
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  };

  const handlePreview = async (file: DriveFileItem) => {
    if (!token) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewText(null);
    setPreviewError(null);
    setPreviewFile(file);
    setPreviewLoading(true);
    try {
      const blob = await downloadDriveFileBlob(token, file);
      if (isDriveImage(file.mimeType)) {
        setPreviewUrl(URL.createObjectURL(blob));
      } else if (
        file.mimeType === 'text/csv' ||
        file.mimeType === 'text/plain' ||
        file.mimeType === 'application/vnd.google-apps.spreadsheet' ||
        file.mimeType === 'application/vnd.google-apps.document'
      ) {
        const text = await blob.text();
        setPreviewText(text.slice(0, 8000));
      } else {
        setPreviewUrl(URL.createObjectURL(blob));
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        setPreviewFile(null);
        setNeedsAuth(true);
        setToken(null);
        setUser(null);
        setAuthNotice(err.message);
      } else {
        setPreviewError(err instanceof Error ? err.message : 'Unable to preview file from Google Drive.');
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleLinkToSku = async (file: DriveFileItem) => {
    const sku = (skuSelection[file.id] || '').trim();
    if (!sku) {
      setNotice({ type: 'error', text: `Select a target SKU before linking "${file.name}".` });
      return;
    }
    if (!adminToken) {
      setNotice({
        type: 'error',
        text: 'Unlock Admin Ops with your server admin key before saving Drive links to products.',
      });
      return;
    }

    const docType = docTypeSelection[file.id] || (isDriveImage(file.mimeType) ? 'approved_image' : 'supplier_authorization');
    setLinkingId(file.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/bpc-products/${encodeURIComponent(sku)}/link-drive-asset`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          driveFileId: file.id,
          driveFileName: file.name,
          mimeType: file.mimeType,
          webViewLink: file.webViewLink,
          docType,
          notes: `Linked from Google Drive by ${user?.email || 'admin'} (business-confirmed authorisation).`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'error', text: data.error || `Failed to link asset (${res.status}).` });
        return;
      }
      onProductUpdated(data);
      setNotice({
        type: 'success',
        text:
          docType === 'approved_image'
            ? `Saved Google Drive image provenance record "${file.name}" on ${sku}. To display it publicly in the storefront gallery, also attach a web-accessible/local WebP image URL in the Catalogue SKU editor.`
            : `Linked "${file.name}" as ${docType.replace(/_/g, ' ')} on ${sku}.`,
      });
    } catch {
      setNotice({ type: 'error', text: 'Network error while linking Google Drive asset.' });
    } finally {
      setLinkingId(null);
    }
  };

  if (isCheckingAuth) {
    return (
      <Paper elevation={0} sx={{ p: 5, textAlign: 'center', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
        <CircularProgress size={28} sx={{ mb: 1.5, color: '#B76E79' }} />
        <Typography variant="body2" color="text.secondary">
          Checking Google Drive connection...
        </Typography>
      </Paper>
    );
  }

  if (needsAuth) {
    return (
      <Paper
        elevation={0}
        sx={{
          p: { xs: 4, md: 6 },
          textAlign: 'center',
          border: '1px solid rgba(183, 110, 121, 0.25)',
          borderRadius: 2,
          bgcolor: '#fff',
          maxWidth: 640,
          mx: 'auto',
          my: 2,
        }}
      >
        <Box
          sx={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            bgcolor: '#FAF3F4',
            color: '#B76E79',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mx: 'auto',
            mb: 2,
          }}
        >
          <CloudQueueIcon sx={{ fontSize: 30 }} />
        </Box>
        <Typography
          variant="h5"
          sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontWeight: 700, mb: 1 }}
        >
          Connect Google Drive Supplier Sources
        </Typography>
        <Typography variant="body2" sx={{ color: '#555', maxWidth: 480, mx: 'auto', mb: 3, lineHeight: 1.65 }}>
          Sign in with your authorised Google account to browse supplier documentation, rate sheets, and approved product image assets in <strong>read-only mode</strong> and link them directly to catalogue SKUs. No files in your Drive will be edited or deleted.
        </Typography>

        {authNotice && (
          <Alert severity="warning" sx={{ mb: 2.5, textAlign: 'left' }}>
            {authNotice}
          </Alert>
        )}

        <button
          type="button"
          className="gsi-material-button"
          onClick={handleLogin}
          disabled={isLoggingIn}
        >
          <div className="gsi-material-button-content-wrapper">
            <div className="gsi-material-button-icon">
              <GoogleGLogo />
            </div>
            <span className="gsi-material-button-contents">
              {isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
            </span>
          </div>
        </button>

        <Typography variant="caption" sx={{ display: 'block', color: '#888', mt: 2 }}>
          Scope: Read-only access to Google Drive files (session token held strictly in memory).
        </Typography>

        <Box
          sx={{
            mt: 3,
            p: 2,
            bgcolor: '#FAF8F5',
            borderRadius: 1.5,
            border: '1px solid rgba(0,0,0,0.06)',
            textAlign: 'left',
          }}
        >
          <Typography variant="caption" sx={{ fontWeight: 700, color: '#161616', display: 'block', mb: 0.75 }}>
            Interactive Sync Checklist
          </Typography>
          <Typography variant="caption" component="div" sx={{ color: '#555', lineHeight: 1.7 }}>
            1. Allow pop-ups for this Preview tab and click <strong>Sign in with Google</strong>.<br />
            2. Approve read-only Google Drive access for your authorised supplier account.<br />
            3. Use the quick filters to locate the rate sheet and missing-image SKUs (<strong>IND-COS-002</strong>, <strong>IND-COS-006</strong>, <strong>IND-COS-041</strong>).<br />
            4. Unlock Server Admin Operations above before clicking <strong>Link SKU</strong> to persist links.
          </Typography>
        </Box>
      </Paper>
    );
  }

  return (
    <Box>
      {/* Account & Status Strip */}
      <Paper
        elevation={0}
        sx={{
          p: 2,
          mb: 2,
          border: '1px solid rgba(46, 125, 50, 0.25)',
          bgcolor: '#F6FBF6',
          borderRadius: 2,
        }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          alignItems={{ sm: 'center' }}
          justifyContent="space-between"
        >
          <Stack direction="row" spacing={1.2} alignItems="center">
            <CheckCircleOutlineIcon color="success" fontSize="small" />
            <Box>
              <Typography variant="body2" fontWeight={700} color="#1B5E20">
                Connected to Google Drive (Read-Only)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {user?.email || 'Authorised Google account'}
              </Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<RefreshIcon />}
              disabled={loadingFiles}
              onClick={() => token && fetchFiles(token, currentFolderId, search, mimeFilter)}
            >
              Refresh
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<LogoutIcon />}
              onClick={handleLogout}
            >
              Sign out
            </Button>
          </Stack>
        </Stack>
      </Paper>

      {!adminToken && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You can browse and preview Drive files now. Unlock Admin Ops above with your server admin key to persist SKU links.
        </Alert>
      )}
      {notice && (
        <Alert severity={notice.type} onClose={() => setNotice(null)} sx={{ mb: 2 }}>
          {notice.text}
        </Alert>
      )}
      {driveError && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button
              size="small"
              color="inherit"
              onClick={() => token && fetchFiles(token, currentFolderId, search, mimeFilter)}
            >
              Retry
            </Button>
          }
        >
          {driveError}
        </Alert>
      )}

      {/* Search, Filter & Breadcrumbs */}
      <Paper elevation={0} sx={{ p: 2, mb: 2, border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} sx={{ mb: 1.5 }}>
          <Box component="form" onSubmit={handleSearchSubmit} sx={{ flex: 1, display: 'flex', gap: 1 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Search Drive by file name, brand, or SKU (e.g., IND-COS-002)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            <Button type="submit" variant="contained" size="small" sx={{ bgcolor: '#161616', px: 2.5 }}>
              Search
            </Button>
          </Box>
          <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 190 }, width: { xs: '100%', sm: 'auto' } }}>
            <InputLabel>File Type</InputLabel>
            <Select
              label="File Type"
              value={mimeFilter}
              onChange={(e) => setMimeFilter(e.target.value as DriveMimeFilter)}
            >
              <MenuItem value="all">All Files &amp; Folders</MenuItem>
              <MenuItem value="folders">Folders Only</MenuItem>
              <MenuItem value="images">Images Only</MenuItem>
              <MenuItem value="docs">Supplier Docs / Sheets</MenuItem>
            </Select>
          </FormControl>
        </Stack>

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
          <Chip
            size="small"
            label="All Files"
            variant={mimeFilter === 'all' && !search ? 'filled' : 'outlined'}
            onClick={() => {
              setSearch('');
              setMimeFilter('all');
              if (token) fetchFiles(token, currentFolderId, '', 'all');
            }}
          />
          <Chip
            size="small"
            label="Rate Sheets & Docs"
            variant={mimeFilter === 'docs' ? 'filled' : 'outlined'}
            color={mimeFilter === 'docs' ? 'primary' : 'default'}
            onClick={() => {
              setMimeFilter('docs');
            }}
          />
          <Chip
            size="small"
            label="Product Images"
            variant={mimeFilter === 'images' ? 'filled' : 'outlined'}
            color={mimeFilter === 'images' ? 'primary' : 'default'}
            onClick={() => {
              setMimeFilter('images');
            }}
          />
          {['IND-COS-002', 'IND-COS-006', 'IND-COS-041'].map((missingSku) => (
            <Chip
              key={missingSku}
              size="small"
              label={`Find ${missingSku}`}
              variant="outlined"
              color="warning"
              onClick={() => {
                setSearch(missingSku);
                setBreadcrumbs([{ id: null, name: 'All Drive Files' }]);
                if (mimeFilter !== 'all') {
                  setMimeFilter('all');
                } else if (currentFolderId === null && token) {
                  fetchFiles(token, null, missingSku, 'all');
                }
              }}
            />
          ))}
        </Stack>

        <Breadcrumbs sx={{ fontSize: '0.82rem' }}>
          {breadcrumbs.map((crumb, idx) =>
            idx === breadcrumbs.length - 1 ? (
              <Typography key={`${crumb.id || 'root'}-${idx}`} variant="caption" fontWeight={700} color="text.primary">
                {crumb.name}
              </Typography>
            ) : (
              <MuiLink
                key={`${crumb.id || 'root'}-${idx}`}
                component="button"
                variant="caption"
                underline="hover"
                onClick={() => handleBreadcrumbClick(idx)}
              >
                {crumb.name}
              </MuiLink>
            )
          )}
        </Breadcrumbs>
      </Paper>

      {/* File Table */}
      <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
        <Table size="small">
          <TableHead sx={{ bgcolor: '#FAF8F5' }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>File</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Size / Modified</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Matched SKU</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Record Type</TableCell>
              <TableCell sx={{ fontWeight: 700 }} align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loadingFiles && files.length === 0 ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={5}>
                    <Skeleton height={34} />
                  </TableCell>
                </TableRow>
              ))
            ) : files.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} sx={{ py: 5, textAlign: 'center' }}>
                  <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 0.5 }}>
                    No matching files found in this Drive view
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Try clearing your search filter or browsing another folder.
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              files.map((file) => {
                const folder = isDriveFolder(file.mimeType);
                const img = isDriveImage(file.mimeType);
                const suggestion = folder ? null : suggestSkuForDriveFile(file.name, catalog);
                return (
                  <TableRow key={file.id} hover>
                    <TableCell>
                      <Stack direction="row" spacing={1.2} alignItems="center">
                        {folder ? (
                          <FolderOutlinedIcon sx={{ color: '#C5A059' }} fontSize="small" />
                        ) : img ? (
                          <ImageOutlinedIcon sx={{ color: '#B76E79' }} fontSize="small" />
                        ) : (
                          <DescriptionOutlinedIcon sx={{ color: '#546E7A' }} fontSize="small" />
                        )}
                        <Box sx={{ minWidth: 0 }}>
                          {folder ? (
                            <MuiLink
                              component="button"
                              variant="body2"
                              fontWeight={600}
                              underline="hover"
                              onClick={() => handleOpenFolder(file)}
                              sx={{ textAlign: 'left' }}
                            >
                              {file.name}
                            </MuiLink>
                          ) : (
                            <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 280 }}>
                              {file.name}
                            </Typography>
                          )}
                          {suggestion && suggestion.confidence !== 'none' && (
                            <Chip
                              size="small"
                              label={
                                suggestion.confidence === 'exact'
                                  ? `Exact match: ${suggestion.sku}`
                                  : `Suggested: ${suggestion.sku}`
                              }
                              color={suggestion.confidence === 'exact' ? 'success' : 'info'}
                              variant="outlined"
                              sx={{ mt: 0.3, height: 19, fontSize: '0.64rem' }}
                            />
                          )}
                          {suggestion && suggestion.confidence === 'none' && (
                            <Typography variant="caption" sx={{ color: '#9A5B00', display: 'block', fontSize: '0.66rem' }}>
                              Needs manual SKU match
                            </Typography>
                          )}
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" display="block">
                        {folder ? 'Folder' : formatDriveBytes(file.size)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {file.modifiedTime ? file.modifiedTime.slice(0, 10) : '—'}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ minWidth: 165 }}>
                      {!folder ? (
                        <Select
                          size="small"
                          displayEmpty
                          fullWidth
                          value={skuSelection[file.id] || ''}
                          onChange={(e) =>
                            setSkuSelection((prev) => ({ ...prev, [file.id]: e.target.value }))
                          }
                          sx={{ fontSize: '0.78rem' }}
                        >
                          <MenuItem value="">Select SKU...</MenuItem>
                          {catalog.map((p) => (
                            <MenuItem key={p.sku} value={p.sku} sx={{ fontSize: '0.78rem' }}>
                              {p.sku} · {p.brand}
                            </MenuItem>
                          ))}
                        </Select>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          Open folder to link files
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ minWidth: 175 }}>
                      {!folder ? (
                        <Select
                          size="small"
                          fullWidth
                          value={docTypeSelection[file.id] || (img ? 'approved_image' : 'supplier_authorization')}
                          onChange={(e) =>
                            setDocTypeSelection((prev) => ({
                              ...prev,
                              [file.id]: e.target.value as SupplierDocumentRef['docType'],
                            }))
                          }
                          sx={{ fontSize: '0.78rem' }}
                        >
                          <MenuItem value="approved_image">Approved Product Image</MenuItem>
                          <MenuItem value="supplier_authorization">Supplier Authorisation</MenuItem>
                          <MenuItem value="rate_sheet">Rate Sheet / Pricing</MenuItem>
                          <MenuItem value="catalog_sheet">Catalogue Sheet</MenuItem>
                          <MenuItem value="supporting_doc">Supporting Document</MenuItem>
                        </Select>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          —
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {!folder && (
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="Preview via authenticated Drive session">
                            <IconButton size="small" onClick={() => handlePreview(file)}>
                              <VisibilityOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {file.webViewLink && (
                            <Tooltip title="Open in Google Drive">
                              <IconButton
                                size="small"
                                component="a"
                                href={file.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <OpenInNewIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<LinkIcon />}
                            disabled={linkingId === file.id || !adminToken}
                            onClick={() => handleLinkToSku(file)}
                            sx={{ fontSize: '0.72rem', py: 0.35 }}
                          >
                            {linkingId === file.id ? 'Linking...' : 'Link SKU'}
                          </Button>
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {nextPageToken && (
        <Box sx={{ textAlign: 'center', mt: 2 }}>
          <Button
            size="small"
            variant="outlined"
            disabled={loadingFiles}
            onClick={() => token && fetchFiles(token, currentFolderId, search, mimeFilter, nextPageToken)}
          >
            {loadingFiles ? 'Loading...' : 'Load More Files'}
          </Button>
        </Box>
      )}

      {/* Authenticated Preview Modal */}
      <Dialog
        open={Boolean(previewFile)}
        onClose={() => {
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          setPreviewUrl(null);
          setPreviewText(null);
          setPreviewFile(null);
        }}
        maxWidth="md"
        fullWidth
      >
        {previewFile && (
          <>
            <DialogTitle sx={{ fontWeight: 700, fontSize: '1rem' }}>
              {previewFile.name}
            </DialogTitle>
            <DialogContent dividers sx={{ minHeight: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {previewLoading ? (
                <CircularProgress size={30} sx={{ color: '#B76E79' }} />
              ) : previewError ? (
                <Alert severity="error" sx={{ width: '100%' }}>
                  {previewError}
                </Alert>
              ) : previewText !== null ? (
                <Box
                  component="pre"
                  sx={{
                    width: '100%',
                    maxHeight: 420,
                    overflow: 'auto',
                    fontSize: '0.75rem',
                    bgcolor: '#FAF8F5',
                    p: 2,
                    borderRadius: 1,
                    border: '1px solid rgba(0,0,0,0.08)',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {previewText || '(Empty document)'}
                </Box>
              ) : previewUrl && isDriveImage(previewFile.mimeType) ? (
                <Box
                  component="img"
                  src={previewUrl}
                  alt={previewFile.name}
                  sx={{ maxWidth: '100%', maxHeight: 460, objectFit: 'contain' }}
                />
              ) : previewUrl ? (
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="body2" sx={{ mb: 2 }}>
                    Preview ready for download or open directly in Google Drive.
                  </Typography>
                  <Button variant="outlined" component="a" href={previewUrl} download={previewFile.name}>
                    Download Copy
                  </Button>
                </Box>
              ) : null}
            </DialogContent>
            <DialogActions>
              {previewFile.webViewLink && (
                <Button
                  component="a"
                  href={previewFile.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  startIcon={<OpenInNewIcon />}
                >
                  Open in Drive
                </Button>
              )}
              <Button
                onClick={() => {
                  if (previewUrl) URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                  setPreviewText(null);
                  setPreviewFile(null);
                }}
              >
                Close
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
};
