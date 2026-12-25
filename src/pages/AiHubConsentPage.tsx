import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  TextField,
  MenuItem,
  Button,
  Checkbox,
  FormControlLabel,
  Alert,
  Divider,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { AiHubShell } from '../components/aiHub/AiHubShell';
import { fetchPublicHubOptions, postConsentReceipt } from '../services/aiHubClient';
import {
  PublicBeautyHubOption,
  ConsentLanguage,
  ConsentRole,
  ConsentPurpose,
  CONSENT_NOTICE_VERSION,
} from '../types/aiHub';

const COPY: Record<
  ConsentLanguage,
  {
    kicker: string;
    title: string;
    subtitle: string;
    modeGrant: string;
    modeRevoke: string;
    hubLabel: string;
    roleLabel: string;
    roleStaff: string;
    roleCustomer: string;
    purposeLabel: string;
    purposePov: string;
    purposeTryon: string;
    purposeWorkshop: string;
    participantLabel: string;
    participantHint: string;
    noticeHeading: string;
    noticePoints: string[];
    checkboxText: string;
    submitGrant: string;
    originalReceiptLabel: string;
    originalReceiptHint: string;
    revokeNote: string;
    submitRevoke: string;
    receiptTitleGrant: string;
    receiptTitleRevoke: string;
    receiptSubtitle: string;
    withdrawButton: string;
    newEntryButton: string;
    noHubFallback: string;
  }
> = {
  en: {
    kicker: 'DPDP Act Notice v1.0-DPDP',
    title: 'Participant Consent Form',
    subtitle: 'Complete this form before any recording, virtual try-on demo, or workshop session inside a participating Bhopal hub.',
    modeGrant: 'Give Consent',
    modeRevoke: 'Withdraw / Revoke',
    hubLabel: 'Hub ID / Shop',
    roleLabel: 'Your Role',
    roleStaff: 'Barber / Salon Staff',
    roleCustomer: 'Customer / Guest',
    purposeLabel: 'Session Purpose',
    purposePov: 'POV Task Data Collection (pov_data)',
    purposeTryon: 'Virtual Try-On Demo (tryon_demo)',
    purposeWorkshop: 'Practical Training Workshop (workshop)',
    participantLabel: 'Chair or Display Label (Optional)',
    participantHint: 'Do not enter sensitive ID numbers. Example: Chair 1 or Morning Demo.',
    noticeHeading: 'What you are agreeing to',
    noticePoints: [
      'Footage or try-on inputs are used only for the selected session purpose.',
      'Bystander faces are automatically blurred and verified before any batch is approved.',
      'Your consent receipt is saved as an immutable timestamped record under v1.0-DPDP.',
      'You may withdraw consent at any time using the Withdraw / Revoke tab. Revocation appends a new timestamped record without erasing history.',
    ],
    checkboxText: 'I have read notice v1.0-DPDP and give explicit consent for the selected purpose.',
    submitGrant: 'Record Consent Receipt',
    originalReceiptLabel: 'Previous Receipt Code (Optional)',
    originalReceiptHint: 'Example: DPDP-2026-1001. Leave blank if you do not have the code handy.',
    revokeNote: 'Submitting a withdrawal appends a separate revocation timestamp linked to the selected hub and purpose. Existing records are never overwritten.',
    submitRevoke: 'Confirm Consent Withdrawal',
    receiptTitleGrant: 'Consent receipt saved',
    receiptTitleRevoke: 'Withdrawal receipt saved',
    receiptSubtitle: 'Save this receipt code for your reference.',
    withdrawButton: 'Withdraw This Receipt',
    newEntryButton: 'Start Another Form',
    noHubFallback: 'No active hubs loaded yet.',
  },
  hi: {
    kicker: 'DPDP अधिनियम सूचना v1.0-DPDP',
    title: 'प्रतिभागी सहमति फ़ॉर्म',
    subtitle: 'भोपाल के सहभागी हब में किसी भी रिकॉर्डिंग, वर्चुअल ट्राई-ऑन डेमो या कार्यशाला से पहले यह सहमति फ़ॉर्म पूरा करें।',
    modeGrant: 'सहमति दें',
    modeRevoke: 'सहमति वापस लें',
    hubLabel: 'हब आईडी / दुकान चुनें',
    roleLabel: 'आपकी भूमिका',
    roleStaff: 'बार्बर / सैलून स्टाफ',
    roleCustomer: 'ग्राहक / अतिथि',
    purposeLabel: 'सत्र का उद्देश्य',
    purposePov: 'POV कार्य डेटा संग्रह (pov_data)',
    purposeTryon: 'वर्चुअल ट्राई-ऑन डेमो (tryon_demo)',
    purposeWorkshop: 'प्रशिक्षण कार्यशाला (workshop)',
    participantLabel: 'कुर्सी या पहचान लेबल (वैकल्पिक)',
    participantHint: 'कोई संवेदनशील पहचान संख्या न लिखें। उदाहरण: कुर्सी 1 या सुबह का सत्र।',
    noticeHeading: 'आप किस बात की सहमति दे रहे हैं',
    noticePoints: [
      'रिकॉर्डिंग या डेमो डेटा का उपयोग केवल चुने गए उद्देश्य के लिए होगा।',
      'किसी भी बैच को स्वीकृत करने से पहले आसपास दिखने वाले चेहरों को स्वतः धुंधला (ब्लर) कर सत्यापित किया जाता है।',
      'आपकी सहमति की रसीद v1.0-DPDP के अंतर्गत स्थायी समय-मुद्रा के साथ दर्ज होती है।',
      'आप किसी भी समय सहमति वापस ले सकते हैं। वापसी की सूचना एक अलग रिकॉर्ड के रूप में जुड़ती है और पुराना रिकॉर्ड बदला नहीं जाता।',
    ],
    checkboxText: 'मैंने सूचना v1.0-DPDP पढ़ ली है और चुने गए उद्देश्य के लिए स्पष्ट सहमति देता/देती हूँ।',
    submitGrant: 'सहमति रसीद दर्ज करें',
    originalReceiptLabel: 'पुरानी रसीद संख्या (वैकल्पिक)',
    originalReceiptHint: 'उदाहरण: DPDP-2026-1001। यदि संख्या याद न हो तो खाली छोड़ दें।',
    revokeNote: 'सहमति वापस लेने पर एक नया समय-मुद्रित रिकॉर्ड जुड़ जाएगा। पहले के रिकॉर्ड को कभी बदला या मिटाया नहीं जाता।',
    submitRevoke: 'सहमति वापसी की पुष्टि करें',
    receiptTitleGrant: 'सहमति रसीद दर्ज हो गई',
    receiptTitleRevoke: 'वापसी रसीद दर्ज हो गई',
    receiptSubtitle: 'भविष्य के संदर्भ के लिए यह रसीद संख्या सुरक्षित रखें।',
    withdrawButton: 'इस रसीद को वापस लें',
    newEntryButton: 'नया फ़ॉर्म भरें',
    noHubFallback: 'अभी कोई सक्रिय हब उपलब्ध नहीं है।',
  },
};

export const AiHubConsentPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialHubParam = (searchParams.get('hub') || '').toUpperCase();

  const [language, setLanguage] = useState<ConsentLanguage>('en');
  const [mode, setMode] = useState<'grant' | 'revoke'>('grant');
  const [hubs, setHubs] = useState<PublicBeautyHubOption[]>([]);
  const [hubCode, setHubCode] = useState<string>(initialHubParam || 'BPL-001');
  const [role, setRole] = useState<ConsentRole>('staff');
  const [purpose, setPurpose] = useState<ConsentPurpose>('pov_data');
  const [participantLabel, setParticipantLabel] = useState('');
  const [originalReceiptCode, setOriginalReceiptCode] = useState('');
  const [explicitConsent, setExplicitConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{
    receiptCode: string;
    action: 'grant' | 'revoke';
    recordedAt: string;
    hubCode: string;
    hubName: string;
    noticeVersion: string;
  } | null>(null);

  const t = COPY[language];

  useEffect(() => {
    let active = true;
    fetchPublicHubOptions()
      .then((list) => {
        if (!active) return;
        setHubs(list);
        if (initialHubParam && list.some((h) => h.hubCode === initialHubParam)) {
          setHubCode(initialHubParam);
        } else if (list.length > 0 && !list.some((h) => h.hubCode === hubCode)) {
          setHubCode(list[0].hubCode);
        }
      })
      .catch(() => {
        // Leave default BPL-001 visible if fetch is delayed
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHubParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const saved = await postConsentReceipt({
        hubCode,
        action: mode,
        language,
        role,
        purpose,
        noticeVersion: CONSENT_NOTICE_VERSION,
        explicitConsent: mode === 'grant' ? explicitConsent : false,
        originalReceiptCode: mode === 'revoke' ? originalReceiptCode.trim() || undefined : undefined,
        participantLabel: participantLabel.trim() || undefined,
      });
      setReceipt(saved);
      setExplicitConsent(false);
      setParticipantLabel('');
      if (mode === 'revoke') {
        setOriginalReceiptCode('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save consent receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickWithdraw = () => {
    if (!receipt) return;
    setOriginalReceiptCode(receipt.receiptCode);
    setHubCode(receipt.hubCode);
    setMode('revoke');
    setReceipt(null);
    setError('');
  };

  return (
    <AiHubShell variant="public">
      <Container maxWidth="sm" sx={{ px: { xs: 2, sm: 3 }, py: { xs: 4, md: 7 } }}>
        {/* Header & Language Switcher */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2 }}>
          <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#8C4852' }}>
            {t.kicker}
          </Typography>
          <Box
            role="group"
            aria-label="Language toggle"
            sx={{
              display: 'inline-flex',
              bgcolor: '#ECE8E2',
              p: '3px',
              borderRadius: '6px',
            }}
          >
            {(['en', 'hi'] as ConsentLanguage[]).map((lang) => (
              <Button
                key={lang}
                size="small"
                onClick={() => setLanguage(lang)}
                sx={{
                  minWidth: 68,
                  minHeight: 34,
                  py: 0.4,
                  px: 1.5,
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  textTransform: 'none',
                  borderRadius: '4px',
                  bgcolor: language === lang ? '#FFFFFF' : 'transparent',
                  color: language === lang ? '#1A1A1A' : '#5E5851',
                  boxShadow: language === lang ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                  '&:hover': {
                    bgcolor: language === lang ? '#FFFFFF' : 'rgba(255,255,255,0.5)',
                    boxShadow: 'none',
                  },
                }}
              >
                {lang === 'en' ? 'English' : 'हिन्दी'}
              </Button>
            ))}
          </Box>
        </Box>

        <Typography
          variant="h1"
          sx={{
            fontFamily: '"Cormorant Garamond", Georgia, serif',
            fontSize: { xs: '2rem', sm: '2.5rem' },
            fontWeight: 600,
            color: '#1A1A1A',
            lineHeight: 1.15,
            mb: 1,
          }}
        >
          {t.title}
        </Typography>
        <Typography sx={{ fontSize: '0.92rem', color: '#55504B', lineHeight: 1.6, mb: 3 }}>
          {t.subtitle}
        </Typography>

        {/* Action Mode Segmented Control */}
        <Box
          role="group"
          aria-label="Consent action mode"
          sx={{
            display: 'flex',
            bgcolor: '#ECE8E2',
            p: '4px',
            borderRadius: '8px',
            mb: 3,
          }}
        >
          <Button
            fullWidth
            onClick={() => {
              setMode('grant');
              setReceipt(null);
              setError('');
            }}
            sx={{
              minHeight: 42,
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.86rem',
              borderRadius: '6px',
              bgcolor: mode === 'grant' ? '#FFFFFF' : 'transparent',
              color: mode === 'grant' ? '#1A1A1A' : '#5C5650',
              boxShadow: mode === 'grant' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              '&:hover': { bgcolor: mode === 'grant' ? '#FFFFFF' : 'rgba(255,255,255,0.5)', boxShadow: 'none' },
            }}
          >
            {t.modeGrant}
          </Button>
          <Button
            fullWidth
            onClick={() => {
              setMode('revoke');
              setReceipt(null);
              setError('');
            }}
            sx={{
              minHeight: 42,
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.86rem',
              borderRadius: '6px',
              bgcolor: mode === 'revoke' ? '#FFFFFF' : 'transparent',
              color: mode === 'revoke' ? '#991B1B' : '#5C5650',
              boxShadow: mode === 'revoke' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              '&:hover': { bgcolor: mode === 'revoke' ? '#FFFFFF' : 'rgba(255,255,255,0.5)', boxShadow: 'none' },
            }}
          >
            {t.modeRevoke}
          </Button>
        </Box>

        <Box
          sx={{
            bgcolor: '#FFFFFF',
            border: '1px solid rgba(26, 26, 26, 0.1)',
            borderRadius: '10px',
            p: { xs: 2.5, sm: 3.5 },
          }}
        >
          {receipt ? (
            <Box>
              <CheckCircleOutlineIcon sx={{ fontSize: 38, color: receipt.action === 'grant' ? '#16A34A' : '#B45309', mb: 1.5 }} />
              <Typography
                variant="h4"
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: '1.75rem',
                  fontWeight: 600,
                  mb: 0.75,
                }}
              >
                {receipt.action === 'grant' ? t.receiptTitleGrant : t.receiptTitleRevoke}
              </Typography>
              <Typography sx={{ fontSize: '0.88rem', color: '#55504B', mb: 2.5 }}>
                {t.receiptSubtitle}
              </Typography>
              <Box
                sx={{
                  bgcolor: '#FAF8F5',
                  border: '1px solid rgba(26,26,26,0.08)',
                  borderRadius: '8px',
                  p: 2,
                  mb: 3,
                  display: 'grid',
                  gap: 1,
                }}
              >
                <Typography sx={{ fontSize: '0.84rem' }}>
                  <strong>Receipt:</strong>{' '}
                  <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                    {receipt.receiptCode}
                  </Box>
                </Typography>
                <Typography sx={{ fontSize: '0.84rem' }}>
                  <strong>Hub:</strong> {receipt.hubCode} ({receipt.hubName})
                </Typography>
                <Typography sx={{ fontSize: '0.84rem' }}>
                  <strong>Notice:</strong> {receipt.noticeVersion}
                </Typography>
                <Typography sx={{ fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' }}>
                  <strong>Timestamp:</strong> {new Date(receipt.recordedAt).toLocaleString()}
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 1.5 }}>
                {receipt.action === 'grant' && (
                  <Button
                    variant="outlined"
                    onClick={handleQuickWithdraw}
                    sx={{
                      borderColor: '#DC2626',
                      color: '#991B1B',
                      textTransform: 'none',
                      fontWeight: 600,
                      minHeight: 44,
                    }}
                  >
                    {t.withdrawButton}
                  </Button>
                )}
                <Button
                  variant="contained"
                  onClick={() => setReceipt(null)}
                  sx={{
                    bgcolor: '#1A1A1A',
                    backgroundImage: 'none',
                    color: '#FFFFFF',
                    textTransform: 'none',
                    fontWeight: 600,
                    minHeight: 44,
                    '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                  }}
                >
                  {t.newEntryButton}
                </Button>
              </Box>
            </Box>
          ) : (
            <Box component="form" onSubmit={handleSubmit} noValidate sx={{ display: 'grid', gap: 2.25 }}>
              <TextField
                select
                label={t.hubLabel}
                fullWidth
                size="small"
                required
                value={hubCode}
                onChange={(e) => setHubCode(e.target.value)}
                helperText={hubs.length === 0 ? t.noHubFallback : undefined}
              >
                {hubs.length > 0 ? (
                  hubs.map((hub) => (
                    <MenuItem key={hub.id} value={hub.hubCode}>
                      {hub.hubCode} · {hub.shopName} ({hub.locality})
                    </MenuItem>
                  ))
                ) : (
                  <MenuItem value="BPL-001">BPL-001 · Royal Blade Grooming Lounge</MenuItem>
                )}
              </TextField>

              <TextField
                select
                label={t.roleLabel}
                fullWidth
                size="small"
                value={role}
                onChange={(e) => setRole(e.target.value as ConsentRole)}
              >
                <MenuItem value="staff">{t.roleStaff}</MenuItem>
                <MenuItem value="customer">{t.roleCustomer}</MenuItem>
              </TextField>

              <TextField
                select
                label={t.purposeLabel}
                fullWidth
                size="small"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value as ConsentPurpose)}
              >
                <MenuItem value="pov_data">{t.purposePov}</MenuItem>
                <MenuItem value="tryon_demo">{t.purposeTryon}</MenuItem>
                <MenuItem value="workshop">{t.purposeWorkshop}</MenuItem>
              </TextField>

              <TextField
                label={t.participantLabel}
                fullWidth
                size="small"
                value={participantLabel}
                onChange={(e) => setParticipantLabel(e.target.value)}
                helperText={t.participantHint}
              />

              {mode === 'grant' ? (
                <>
                  <Divider />
                  <Box sx={{ bgcolor: '#FAF8F5', p: 2, borderRadius: '8px', border: '1px solid rgba(26,26,26,0.08)' }}>
                    <Typography sx={{ fontSize: '0.84rem', fontWeight: 600, color: '#1A1A1A', mb: 1 }}>
                      {t.noticeHeading} ({CONSENT_NOTICE_VERSION})
                    </Typography>
                    <Box component="ul" sx={{ m: 0, pl: 2.2, display: 'grid', gap: 0.75 }}>
                      {t.noticePoints.map((pt) => (
                        <Typography component="li" key={pt} sx={{ fontSize: '0.82rem', color: '#4B4641', lineHeight: 1.5 }}>
                          {pt}
                        </Typography>
                      ))}
                    </Box>
                  </Box>

                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={explicitConsent}
                        onChange={(e) => setExplicitConsent(e.target.checked)}
                        required
                      />
                    }
                    label={
                      <Typography sx={{ fontSize: '0.85rem', color: '#1A1A1A', lineHeight: 1.45 }}>
                        {t.checkboxText}
                      </Typography>
                    }
                  />
                </>
              ) : (
                <>
                  <TextField
                    label={t.originalReceiptLabel}
                    fullWidth
                    size="small"
                    value={originalReceiptCode}
                    onChange={(e) => setOriginalReceiptCode(e.target.value.toUpperCase())}
                    helperText={t.originalReceiptHint}
                  />
                  <Alert severity="warning" sx={{ fontSize: '0.82rem' }}>
                    {t.revokeNote}
                  </Alert>
                </>
              )}

              {error && <Alert severity="error">{error}</Alert>}

              <Button
                type="submit"
                variant="contained"
                fullWidth
                disabled={submitting || (mode === 'grant' && !explicitConsent)}
                sx={{
                  bgcolor: mode === 'grant' ? '#1A1A1A' : '#991B1B',
                  backgroundImage: 'none',
                  color: '#FFFFFF',
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '0.92rem',
                  minHeight: 46,
                  borderRadius: '6px',
                  '&:hover': {
                    bgcolor: mode === 'grant' ? '#333333' : '#7F1D1D',
                    backgroundImage: 'none',
                    boxShadow: 'none',
                  },
                }}
              >
                {submitting
                  ? 'Saving...'
                  : mode === 'grant'
                  ? t.submitGrant
                  : t.submitRevoke}
              </Button>
            </Box>
          )}
        </Box>
      </Container>
    </AiHubShell>
  );
};
