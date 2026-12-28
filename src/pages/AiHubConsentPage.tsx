import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Button,
  Grid,
  TextField,
  MenuItem,
  Checkbox,
  FormControlLabel,
  ToggleButton,
  ToggleButtonGroup,
  Tabs,
  Tab,
  Alert,
  Divider,
} from '@mui/material';
import { AiHubShell } from '../components/aiHub/AiHubShell';
import {
  fetchPublicHubPreviews,
  postConsentGrant,
  postConsentRevoke,
} from '../services/aiHubClient';
import {
  PublicHubPreview,
  ConsentLanguage,
  ConsentRole,
  ConsentPurpose,
  CONSENT_NOTICE_VERSION,
} from '../types/aiHub';

const COPY = {
  en: {
    eyebrow: 'DPDP Act 2023 & Rules 2025',
    title: 'In-Shop Recording & AI Pilot Consent',
    subtitle:
      'Review this plain-language notice before any session starts. You may grant consent below or withdraw previous consent at any time.',
    tabGrant: 'Give Consent',
    tabRevoke: 'Withdraw / Revoke Previous Consent',
    noticeHeading: 'Plain-Language Data Notice',
    noticeItems: [
      {
        label: 'What is captured',
        text: 'Head-mounted point-of-view video of grooming, styling, or makeup work, or images used temporarily for virtual try-on demos.',
      },
      {
        label: 'Purpose',
        text: 'Training and evaluating Physical AI systems, robotics workflows, and salon technology tools under supervised pilots.',
      },
      {
        label: 'Privacy & Face-Blurring',
        text: 'Bystander faces are blurred before any footage enters approved delivery batches. Your phone or session reference is hashed and never shown publicly.',
      },
      {
        label: 'Retention & Withdrawal',
        text: 'Consent records are stored as an append-only audit trail. You can withdraw consent at any time using the withdrawal tab below.',
      },
    ],
    hubLabel: 'Hub / Shop Code',
    roleLabel: 'Participant Role',
    roleStaff: 'Barber / Staff',
    roleCustomer: 'Salon Customer',
    roleBystander: 'Bystander',
    purposeLabel: 'Session Purpose',
    purposePov: 'POV Data Collection',
    purposeTryon: 'Virtual Try-On Demo',
    purposeWorkshop: 'Training Workshop',
    fullNameLabel: 'Full Name (Optional)',
    sessionRefLabel: 'Mobile or Session Reference (Optional, hashed server-side)',
    checkboxText:
      'I have read and understood the notice (v1.0-DPDP) and freely give explicit consent for the selected purpose.',
    grantSubmit: 'Record Explicit Consent',
    granting: 'Recording...',
    grantSuccessTitle: 'Consent Receipt Recorded',
    grantSuccessNote:
      'Save this receipt code if you ever wish to withdraw consent later.',
    revokeTitle: 'Withdraw Previous Consent',
    revokeSubtitle:
      'Enter your original consent receipt code or the mobile/session reference used when you opted in. A separate timestamped revocation record will be appended without deleting prior audit logs.',
    receiptCodeLabel: 'Original Consent Receipt Code',
    revokeSubmit: 'Submit Consent Withdrawal',
    revoking: 'Submitting...',
    revokeSuccessTitle: 'Withdrawal Recorded',
    revokeSuccessNote:
      'Your consent withdrawal has been permanently logged in the audit trail.',
    newAction: 'Record Another Entry',
    noticeVersionLabel: 'Notice Version',
    receiptIdLabel: 'Receipt ID',
    linkedIdLabel: 'Linked Original Receipt',
  },
  hi: {
    eyebrow: 'डीपीडीपी अधिनियम 2023 एवं नियम 2025',
    title: 'दुकान में रिकॉर्डिंग एवं एआई पायलट सहमति',
    subtitle:
      'किसी भी सत्र के शुरू होने से पहले इस सरल सूचना को पढ़ें। आप नीचे सहमति दे सकते हैं या किसी भी समय पिछली सहमति वापस ले सकते हैं।',
    tabGrant: 'सहमति दें',
    tabRevoke: 'पिछली सहमति वापस लें',
    noticeHeading: 'सरल भाषा में डेटा सूचना',
    noticeItems: [
      {
        label: 'क्या रिकॉर्ड होगा',
        text: 'हेयरकट, ग्रूमिंग या मेकअप कार्य का हेड-माउंटेड पीओवी वीडियो, या वर्चुअल ट्राई-ऑन डेमो के लिए अस्थायी छवियाँ।',
      },
      {
        label: 'उद्देश्य',
        text: 'पर्यवेक्षित पायलट के तहत फिजिकल एआई सिस्टम, रोबोटिक्स कार्यप्रणाली और सैलून टेक्नोलॉजी टूल का प्रशिक्षण व मूल्यांकन।',
      },
      {
        label: 'गोपनीयता और फेस ब्लरिंग',
        text: 'किसी भी फुटेज को डिलीवरी बैच में शामिल करने से पहले आसपास मौजूद लोगों के चेहरे ब्लर किए जाते हैं। आपका मोबाइल या सत्र संदर्भ सुरक्षित रूप से हैश किया जाता है।',
      },
      {
        label: 'सहमति वापसी और रिकॉर्ड',
        text: 'सहमति का रिकॉर्ड सुरक्षित ऑडिट लॉग में दर्ज होता है। आप नीचे दिए गए टैब से किसी भी समय अपनी सहमति वापस ले सकते हैं।',
      },
    ],
    hubLabel: 'हब / दुकान कोड',
    roleLabel: 'सहभागी की भूमिका',
    roleStaff: 'बार्बर / स्टाफ',
    roleCustomer: 'सैलून ग्राहक',
    roleBystander: 'अन्य उपस्थित व्यक्ति (Bystander)',
    purposeLabel: 'सत्र का उद्देश्य',
    purposePov: 'पीओवी डेटा संग्रह',
    purposeTryon: 'वर्चुअल ट्राई-ऑन डेमो',
    purposeWorkshop: 'प्रशिक्षण कार्यशाला',
    fullNameLabel: 'पूरा नाम (वैकल्पिक)',
    sessionRefLabel: 'मोबाइल या सत्र संदर्भ (वैकल्पिक, सर्वर पर हैश किया जाएगा)',
    checkboxText:
      'मैंने सूचना (v1.0-DPDP) पढ़ और समझ ली है तथा चयनित उद्देश्य के लिए अपनी स्पष्ट सहमति देता/देती हूँ।',
    grantSubmit: 'स्पष्ट सहमति दर्ज करें',
    granting: 'दर्ज किया जा रहा है...',
    grantSuccessTitle: 'सहमति रसीद दर्ज हो गई',
    grantSuccessNote:
      'यदि आप भविष्य में सहमति वापस लेना चाहें, तो यह रसीद कोड संभालकर रखें।',
    revokeTitle: 'पिछली सहमति वापस लें',
    revokeSubtitle:
      'अपना पुराना सहमति रसीद कोड या सहमति देते समय दिया गया मोबाइल/सत्र संदर्भ दर्ज करें। पिछला रिकॉर्ड हटाए बिना एक नया टाइमस्टैम्प वाला वापसी रिकॉर्ड जोड़ा जाएगा।',
    receiptCodeLabel: 'मूल सहमति रसीद कोड',
    revokeSubmit: 'सहमति वापसी दर्ज करें',
    revoking: 'भेजा जा रहा है...',
    revokeSuccessTitle: 'सहमति वापसी दर्ज हो गई',
    revokeSuccessNote:
      'आपकी सहमति वापसी को स्थायी रूप से ऑडिट लॉग में दर्ज कर लिया गया है।',
    newAction: 'नई प्रविष्टि दर्ज करें',
    noticeVersionLabel: 'सूचना संस्करण',
    receiptIdLabel: 'रसीद आईडी',
    linkedIdLabel: 'मूल रसीद कोड',
  },
};

function normalizeQueryHubCode(raw: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().toUpperCase();
  const match = /^BPL-(\d+)$/.exec(cleaned);
  if (match) {
    return `BPL-${match[1].padStart(3, '0')}`;
  }
  return cleaned;
}

export const AiHubConsentPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const queryHub = normalizeQueryHubCode(searchParams.get('hub'));

  const [language, setLanguage] = useState<ConsentLanguage>('en');
  const [tab, setTab] = useState<'grant' | 'revoke'>('grant');
  const [hubs, setHubs] = useState<PublicHubPreview[]>([]);

  // Grant fields
  const [hubCode, setHubCode] = useState(queryHub || 'BPL-001');
  const [role, setRole] = useState<ConsentRole>('customer');
  const [purpose, setPurpose] = useState<ConsentPurpose>('pov_data');
  const [fullName, setFullName] = useState('');
  const [sessionRef, setSessionRef] = useState('');
  const [explicitConsent, setExplicitConsent] = useState(false);
  const [grantLoading, setGrantLoading] = useState(false);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [grantReceipt, setGrantReceipt] = useState<{
    receiptCode: string;
    hubCode: string;
    locality: string;
    recordedAt: string;
  } | null>(null);

  // Revoke fields
  const [revokeReceiptCode, setRevokeReceiptCode] = useState('');
  const [revokeSessionRef, setRevokeSessionRef] = useState('');
  const [revokeHubCode, setRevokeHubCode] = useState(queryHub || '');
  const [revokeLoading, setRevokeLoading] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokeReceipt, setRevokeReceipt] = useState<{
    receiptCode: string;
    originalReceiptCode?: string;
    hubCode: string;
    recordedAt: string;
  } | null>(null);

  const t = COPY[language];

  useEffect(() => {
    let active = true;
    fetchPublicHubPreviews()
      .then((rows) => {
        if (!active) return;
        setHubs(rows);
        if (queryHub && rows.some((h) => h.hubCode === queryHub)) {
          setHubCode(queryHub);
          setRevokeHubCode(queryHub);
        } else if (!queryHub && rows.length > 0) {
          setHubCode(rows[0].hubCode);
        }
      })
      .catch(() => {
        // Leave query or default hub code intact.
      });
    return () => {
      active = false;
    };
  }, [queryHub]);

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGrantError(null);
    if (!explicitConsent) {
      setGrantError(
        language === 'hi'
          ? 'आगे बढ़ने के लिए कृपया सहमति चेकबॉक्स चुनें।'
          : 'Please tick the explicit consent checkbox before submitting.'
      );
      return;
    }
    setGrantLoading(true);
    try {
      const res = await postConsentGrant({
        hubCode: hubCode.trim(),
        language,
        role,
        purpose,
        noticeVersion: CONSENT_NOTICE_VERSION,
        explicitConsent: true,
        fullName: fullName.trim() || undefined,
        sessionRef: sessionRef.trim() || undefined,
      });
      setGrantReceipt({
        receiptCode: res.receiptCode,
        hubCode: res.hubCode,
        locality: res.locality,
        recordedAt: res.recordedAt,
      });
      setFullName('');
      setSessionRef('');
      setExplicitConsent(false);
    } catch (err) {
      setGrantError(err instanceof Error ? err.message : 'Unable to record consent.');
    } finally {
      setGrantLoading(false);
    }
  };

  const handleRevokeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevokeError(null);
    if (!revokeReceiptCode.trim() && !revokeSessionRef.trim()) {
      setRevokeError(
        language === 'hi'
          ? 'कृपया मूल रसीद कोड या मोबाइल/सत्र संदर्भ दर्ज करें।'
          : 'Enter either your original receipt code or your mobile/session reference.'
      );
      return;
    }
    setRevokeLoading(true);
    try {
      const res = await postConsentRevoke({
        originalReceiptCode: revokeReceiptCode.trim() || undefined,
        sessionRef: revokeSessionRef.trim() || undefined,
        hubCode: revokeHubCode.trim() || undefined,
        language,
      });
      setRevokeReceipt({
        receiptCode: res.receiptCode,
        originalReceiptCode: res.originalReceiptCode,
        hubCode: res.hubCode,
        recordedAt: res.recordedAt,
      });
      setRevokeReceiptCode('');
      setRevokeSessionRef('');
    } catch (err) {
      setRevokeError(err instanceof Error ? err.message : 'Unable to record consent withdrawal.');
    } finally {
      setRevokeLoading(false);
    }
  };

  return (
    <AiHubShell variant="public">
      <Container maxWidth="sm" sx={{ px: { xs: 2, md: 3 }, py: { xs: 4, md: 7 } }}>
        {/* Language & Header */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 2,
            mb: 2.5,
          }}
        >
          <Typography
            sx={{
              fontSize: '0.72rem',
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#8C4852',
            }}
          >
            {t.eyebrow}
          </Typography>
          <ToggleButtonGroup
            value={language}
            exclusive
            size="small"
            onChange={(_, val: ConsentLanguage | null) => {
              if (val) setLanguage(val);
            }}
            aria-label="Consent language toggle"
            sx={{
              bgcolor: '#FFFFFF',
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                px: 2,
                py: 0.5,
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#55504A',
                '&.Mui-selected': {
                  bgcolor: '#1A1A1A',
                  color: '#FFFFFF',
                  '&:hover': { bgcolor: '#2A2A2A' },
                },
              },
            }}
          >
            <ToggleButton value="en">English</ToggleButton>
            <ToggleButton value="hi">हिन्दी</ToggleButton>
          </ToggleButtonGroup>
        </Box>

        <Typography
          component="h1"
          sx={{
            fontFamily: '"Cormorant Garamond", Georgia, serif',
            fontSize: { xs: '1.95rem', md: '2.45rem' },
            fontWeight: 600,
            lineHeight: 1.12,
            color: '#1A1A1A',
            mb: 1.25,
          }}
        >
          {t.title}
        </Typography>
        <Typography sx={{ fontSize: '0.9rem', color: '#4F4B46', lineHeight: 1.6, mb: 3 }}>
          {t.subtitle}
        </Typography>

        <Tabs
          value={tab}
          onChange={(_, next: 'grant' | 'revoke') => setTab(next)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{
            mb: 3,
            borderBottom: '1px solid rgba(26, 26, 26, 0.12)',
            '& .MuiTab-root': {
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.84rem',
              color: '#5D5852',
              '&.Mui-selected': { color: '#1A1A1A' },
            },
            '& .MuiTabs-indicator': { bgcolor: '#8C4852' },
          }}
        >
          <Tab value="grant" label={t.tabGrant} />
          <Tab value="revoke" label={t.tabRevoke} />
        </Tabs>

        {tab === 'grant' ? (
          grantReceipt ? (
            <Box
              sx={{
                p: 3,
                bgcolor: '#F5FAF6',
                border: '1px solid rgba(45, 90, 61, 0.28)',
                borderRadius: '8px',
              }}
            >
              <Typography sx={{ fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#2D5A3D', mb: 1 }}>
                {t.grantSuccessTitle}
              </Typography>
              <Typography
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: '1.85rem',
                  fontWeight: 600,
                  color: '#1A1A1A',
                  fontVariantNumeric: 'tabular-nums',
                  mb: 0.75,
                }}
              >
                {t.receiptIdLabel}: {grantReceipt.receiptCode}
              </Typography>
              <Typography sx={{ fontSize: '0.84rem', color: '#455046', mb: 0.4 }}>
                {grantReceipt.hubCode} ({grantReceipt.locality}, Bhopal)
              </Typography>
              <Typography sx={{ fontSize: '0.8rem', color: '#5A635B', fontVariantNumeric: 'tabular-nums' }}>
                {t.noticeVersionLabel}: {CONSENT_NOTICE_VERSION} · {new Date(grantReceipt.recordedAt).toLocaleString()}
              </Typography>
              <Divider sx={{ my: 2, borderColor: 'rgba(45, 90, 61, 0.16)' }} />
              <Typography sx={{ fontSize: '0.88rem', color: '#333C35', mb: 2.5 }}>
                {t.grantSuccessNote}
              </Typography>
              <Button
                variant="outlined"
                onClick={() => setGrantReceipt(null)}
                sx={{ borderColor: '#1A1A1A', color: '#1A1A1A', textTransform: 'none', fontWeight: 600, borderRadius: '6px' }}
              >
                {t.newAction}
              </Button>
            </Box>
          ) : (
            <Box>
              {/* Plain-Language Notice Block */}
              <Box
                sx={{
                  bgcolor: '#FFFFFF',
                  border: '1px solid rgba(26, 26, 26, 0.1)',
                  borderRadius: '8px',
                  p: 2.5,
                  mb: 3,
                }}
              >
                <Typography sx={{ fontSize: '0.82rem', fontWeight: 700, color: '#1A1A1A', mb: 1.5 }}>
                  {t.noticeHeading} ({CONSENT_NOTICE_VERSION})
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                  {t.noticeItems.map((item) => (
                    <Box key={item.label}>
                      <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#8C4852' }}>
                        {item.label}
                      </Typography>
                      <Typography sx={{ fontSize: '0.82rem', color: '#4A4540', lineHeight: 1.5 }}>
                        {item.text}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Box>

              {/* Grant Form */}
              <Box
                component="form"
                onSubmit={handleGrantSubmit}
                sx={{
                  bgcolor: '#FFFFFF',
                  border: '1px solid rgba(26, 26, 26, 0.1)',
                  borderRadius: '8px',
                  p: 2.5,
                }}
              >
                {grantError && (
                  <Alert severity="error" sx={{ mb: 2.5 }}>
                    {grantError}
                  </Alert>
                )}
                <Grid container spacing={2}>
                  <Grid item xs={12}>
                    {hubs.length > 0 ? (
                      <TextField
                        select
                        label={t.hubLabel}
                        value={hubCode}
                        onChange={(e) => setHubCode(e.target.value)}
                        required
                        fullWidth
                        size="small"
                      >
                        {hubs.map((hub) => (
                          <MenuItem key={hub.id} value={hub.hubCode}>
                            {hub.hubCode} · {hub.locality} ({hub.tradeType})
                          </MenuItem>
                        ))}
                      </TextField>
                    ) : (
                      <TextField
                        label={t.hubLabel}
                        value={hubCode}
                        onChange={(e) => setHubCode(e.target.value)}
                        required
                        fullWidth
                        size="small"
                        placeholder="BPL-001"
                      />
                    )}
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      select
                      label={t.roleLabel}
                      value={role}
                      onChange={(e) => setRole(e.target.value as ConsentRole)}
                      required
                      fullWidth
                      size="small"
                    >
                      <MenuItem value="staff">{t.roleStaff}</MenuItem>
                      <MenuItem value="customer">{t.roleCustomer}</MenuItem>
                      <MenuItem value="bystander">{t.roleBystander}</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      select
                      label={t.purposeLabel}
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value as ConsentPurpose)}
                      required
                      fullWidth
                      size="small"
                    >
                      <MenuItem value="pov_data">{t.purposePov}</MenuItem>
                      <MenuItem value="tryon_demo">{t.purposeTryon}</MenuItem>
                      <MenuItem value="workshop">{t.purposeWorkshop}</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      label={t.fullNameLabel}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      fullWidth
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      label={t.sessionRefLabel}
                      value={sessionRef}
                      onChange={(e) => setSessionRef(e.target.value)}
                      fullWidth
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={explicitConsent}
                          onChange={(e) => setExplicitConsent(e.target.checked)}
                          sx={{ color: '#8C4852', '&.Mui-checked': { color: '#8C4852' } }}
                        />
                      }
                      label={
                        <Typography sx={{ fontSize: '0.82rem', color: '#2F2C29', lineHeight: 1.45 }}>
                          {t.checkboxText}
                        </Typography>
                      }
                      sx={{ alignItems: 'flex-start', '& .MuiCheckbox-root': { pt: 0.25 } }}
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <Button
                      type="submit"
                      variant="contained"
                      fullWidth
                      disabled={grantLoading}
                      sx={{
                        bgcolor: '#1A1A1A',
                        backgroundImage: 'none',
                        color: '#FFFFFF',
                        textTransform: 'none',
                        fontWeight: 600,
                        py: 1.3,
                        borderRadius: '6px',
                        '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                      }}
                    >
                      {grantLoading ? t.granting : t.grantSubmit}
                    </Button>
                  </Grid>
                </Grid>
              </Box>
            </Box>
          )
        ) : revokeReceipt ? (
          <Box
            sx={{
              p: 3,
              bgcolor: '#FAF6F4',
              border: '1px solid rgba(140, 72, 82, 0.3)',
              borderRadius: '8px',
            }}
          >
            <Typography sx={{ fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#8C4852', mb: 1 }}>
              {t.revokeSuccessTitle}
            </Typography>
            <Typography
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: '1.85rem',
                fontWeight: 600,
                color: '#1A1A1A',
                fontVariantNumeric: 'tabular-nums',
                mb: 0.75,
              }}
            >
              {t.receiptIdLabel}: {revokeReceipt.receiptCode}
            </Typography>
            {revokeReceipt.originalReceiptCode && (
              <Typography sx={{ fontSize: '0.84rem', color: '#4A4540', mb: 0.4 }}>
                {t.linkedIdLabel}: {revokeReceipt.originalReceiptCode}
              </Typography>
            )}
            <Typography sx={{ fontSize: '0.8rem', color: '#5D5852', fontVariantNumeric: 'tabular-nums' }}>
              {revokeReceipt.hubCode} · {new Date(revokeReceipt.recordedAt).toLocaleString()}
            </Typography>
            <Divider sx={{ my: 2, borderColor: 'rgba(140, 72, 82, 0.16)' }} />
            <Typography sx={{ fontSize: '0.88rem', color: '#4A3F3B', mb: 2.5 }}>
              {t.revokeSuccessNote}
            </Typography>
            <Button
              variant="outlined"
              onClick={() => setRevokeReceipt(null)}
              sx={{ borderColor: '#1A1A1A', color: '#1A1A1A', textTransform: 'none', fontWeight: 600, borderRadius: '6px' }}
            >
              {t.newAction}
            </Button>
          </Box>
        ) : (
          <Box
            component="form"
            onSubmit={handleRevokeSubmit}
            sx={{
              bgcolor: '#FFFFFF',
              border: '1px solid rgba(26, 26, 26, 0.1)',
              borderRadius: '8px',
              p: 2.5,
            }}
          >
            <Typography
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: '1.5rem',
                fontWeight: 600,
                color: '#1A1A1A',
                mb: 0.75,
              }}
            >
              {t.revokeTitle}
            </Typography>
            <Typography sx={{ fontSize: '0.84rem', color: '#55504A', lineHeight: 1.55, mb: 2.5 }}>
              {t.revokeSubtitle}
            </Typography>
            {revokeError && (
              <Alert severity="error" sx={{ mb: 2.5 }}>
                {revokeError}
              </Alert>
            )}
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField
                  label={t.receiptCodeLabel}
                  value={revokeReceiptCode}
                  onChange={(e) => setRevokeReceiptCode(e.target.value)}
                  fullWidth
                  size="small"
                  placeholder="CNS-..."
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label={t.sessionRefLabel}
                  value={revokeSessionRef}
                  onChange={(e) => setRevokeSessionRef(e.target.value)}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label={`${t.hubLabel} (Optional)`}
                  value={revokeHubCode}
                  onChange={(e) => setRevokeHubCode(e.target.value)}
                  fullWidth
                  size="small"
                  placeholder="BPL-001"
                />
              </Grid>
              <Grid item xs={12}>
                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  disabled={revokeLoading}
                  sx={{
                    bgcolor: '#8C4852',
                    backgroundImage: 'none',
                    color: '#FFFFFF',
                    textTransform: 'none',
                    fontWeight: 600,
                    py: 1.3,
                    borderRadius: '6px',
                    '&:hover': { bgcolor: '#743942', backgroundImage: 'none', boxShadow: 'none' },
                  }}
                >
                  {revokeLoading ? t.revoking : t.revokeSubmit}
                </Button>
              </Grid>
            </Grid>
          </Box>
        )}
      </Container>
    </AiHubShell>
  );
};
