import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Button,
  Grid,
  TextField,
  MenuItem,
  Alert,
  ToggleButton,
  ToggleButtonGroup,
  Divider,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { AiHubShell } from '../components/aiHub/AiHubShell';
import { postJoinNetwork } from '../services/aiHubClient';
import {
  BHOPAL_LOCALITIES,
  TRADE_CATEGORIES,
  WIFI_OPTIONS,
  HubTradeCategory,
  WifiAvailability,
  HubOpportunity,
  ConsentLanguage,
} from '../types/aiHub';

const COPY = {
  en: {
    eyebrow: 'Bhopal Partner Onboarding',
    title: 'Join the 100-Shop Beauty & Barber Network',
    subtitle:
      'Register your shop, salon, makeup studio, or spa to participate in paid AI POV video recording and sponsored AI training pilots in Bhopal.',
    valueTitle: 'What Approved Shops Receive',
    valuePoint1:
      'Extra hourly earnings during regular working hours for verified head-mounted POV recording tasks.',
    valuePoint2:
      'Free or sponsored training in AI virtual haircut and shade try-on tools, WhatsApp booking flows, and Reels marketing.',
    valuePoint3:
      'Bilingual consent handling and strict face-blurring so customer privacy stays protected.',
    shopName: 'Shop / Business Name',
    ownerName: 'Owner or Lead Barber Name',
    phone: 'Mobile / WhatsApp Number',
    locality: 'Bhopal Locality',
    tradeType: 'Trade Category',
    chairCount: 'Number of Chairs / Workstations',
    dailyAvgFootfall: 'Daily Average Footfall',
    wifiStatus: 'Smartphone & Wi-Fi Availability',
    staffInterestedCount: 'Number of Staff Interested',
    preferredOpportunity: 'Interest Track',
    oppPov: 'Paid AI POV Video Recording',
    oppTraining: 'AI Salon Tools & Training',
    oppBoth: 'Both',
    submit: 'Submit Shop Registration',
    submitting: 'Submitting...',
    successTitle: 'Registration Added to Pipeline',
    successBody:
      'Our Bhopal field coordinator will call or message you on WhatsApp to confirm chair layout, lighting, and next steps for approval.',
    refLabel: 'Reference Hub Code',
    registerAnother: 'Register Another Shop',
    backOverview: 'Back to Network Overview',
  },
  hi: {
    eyebrow: 'भोपाल पार्टनर पंजीकरण',
    title: '100-दुकान ब्यूटी और बार्बर नेटवर्क से जुड़ें',
    subtitle:
      'भोपाल में पेड एआई पीओवी वीडियो रिकॉर्डिंग और प्रायोजित एआई सैलून ट्रेनिंग पायलट के लिए अपनी दुकान, सैलून, मेकअप स्टूडियो या स्पा का पंजीकरण करें।',
    valueTitle: 'चयनित दुकानों को क्या मिलेगा',
    valuePoint1:
      'सामान्य कार्य समय के दौरान सत्यापित पीओवी रिकॉर्डिंग कार्य के लिए अतिरिक्त प्रति घंटा कमाई।',
    valuePoint2:
      'एआई वर्चुअल हेयरकट व शेड ट्राई-ऑन टूल, व्हाट्सएप बुकिंग सिस्टम और रील्स मार्केटिंग का नि:शुल्क या प्रायोजित प्रशिक्षण।',
    valuePoint3:
      'ग्राहक की गोपनीयता सुरक्षित रखने के लिए हिंदी-अंग्रेजी सहमति फॉर्म और अनिवार्य फेस ब्लरिंग प्रक्रिया।',
    shopName: 'दुकान / व्यवसाय का नाम',
    ownerName: 'मालिक या मुख्य कारीगर का नाम',
    phone: 'मोबाइल / व्हाट्सएप नंबर',
    locality: 'भोपाल का क्षेत्र',
    tradeType: 'कार्य श्रेणी',
    chairCount: 'कुर्सियों / वर्कस्टेशन की संख्या',
    dailyAvgFootfall: 'रोजाना औसत ग्राहक संख्या',
    wifiStatus: 'स्मार्टफोन और वाई-फाई उपलब्धता',
    staffInterestedCount: 'इच्छुक स्टाफ की संख्या',
    preferredOpportunity: 'रुचि का विकल्प',
    oppPov: 'पेड एआई पीओवी वीडियो रिकॉर्डिंग',
    oppTraining: 'एआई सैलून टूल और प्रशिक्षण',
    oppBoth: 'दोनों',
    submit: 'दुकान पंजीकरण भेजें',
    submitting: 'भेजा जा रहा है...',
    successTitle: 'पंजीकरण पाइपलाइन में जोड़ दिया गया',
    successBody:
      'हमारे भोपाल फील्ड समन्वयक कुर्सियों की व्यवस्था, रोशनी और स्वीकृति के अगले चरणों की पुष्टि के लिए आपको कॉल या व्हाट्सएप करेंगे।',
    refLabel: 'संदर्भ हब कोड',
    registerAnother: 'एक और दुकान पंजीकृत करें',
    backOverview: 'नेटवर्क विवरण पर लौटें',
  },
};

const TRADE_LABELS_HI: Record<HubTradeCategory, string> = {
  Barbershop: 'बार्बर शॉप',
  'Unisex Salon': 'यूनिसेक्स सैलून',
  'Bridal & Makeup Studio': 'ब्राइडल और मेकअप स्टूडियो',
  'Spa & Wellness': 'स्पा और वेलनेस',
  'Other Skilled Trade': 'अन्य कुशल कार्य',
};

const WIFI_LABELS_HI: Record<WifiAvailability, string> = {
  'Yes - Good Wi-Fi': 'हाँ - अच्छा वाई-फाई',
  'Mobile Data Only': 'केवल मोबाइल डेटा',
  No: 'नहीं',
};

export const AiHubJoinPage: React.FC = () => {
  const [language, setLanguage] = useState<ConsentLanguage>('en');
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [locality, setLocality] = useState<string>(BHOPAL_LOCALITIES[0]);
  const [tradeType, setTradeType] = useState<HubTradeCategory>('Barbershop');
  const [chairCount, setChairCount] = useState('3');
  const [dailyAvgFootfall, setDailyAvgFootfall] = useState('25');
  const [wifiStatus, setWifiStatus] = useState<WifiAvailability>('Yes - Good Wi-Fi');
  const [staffInterestedCount, setStaffInterestedCount] = useState('2');
  const [preferredOpportunity, setPreferredOpportunity] = useState<HubOpportunity>('both');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ hubCode: string; locality: string } | null>(null);

  const t = COPY[language];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await postJoinNetwork({
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        locality,
        tradeType,
        chairCount: Math.max(1, Number(chairCount) || 1),
        dailyAvgFootfall: Math.max(0, Number(dailyAvgFootfall) || 0),
        wifiStatus,
        staffInterestedCount: Math.max(1, Number(staffInterestedCount) || 1),
        preferredOpportunity,
      });
      setResult({ hubCode: res.hubCode, locality: res.locality });
      setShopName('');
      setOwnerName('');
      setPhone('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AiHubShell variant="public">
      <Container maxWidth="md" sx={{ px: { xs: 2, md: 4 }, py: { xs: 5, md: 8 } }}>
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
          <Typography
            sx={{
              fontSize: '0.74rem',
              fontWeight: 600,
              letterSpacing: '0.16em',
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
            aria-label="Language toggle"
            sx={{
              bgcolor: '#FFFFFF',
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                px: 2.2,
                py: 0.6,
                fontSize: '0.8rem',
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
            fontSize: { xs: '2.1rem', md: '2.85rem' },
            fontWeight: 600,
            lineHeight: 1.12,
            color: '#1A1A1A',
            mb: 1.5,
          }}
        >
          {t.title}
        </Typography>
        <Typography sx={{ fontSize: '0.96rem', color: '#4F4B46', lineHeight: 1.65, mb: 4 }}>
          {t.subtitle}
        </Typography>

        {/* Value Proposition Banner */}
        <Box
          sx={{
            bgcolor: '#1A1A1A',
            color: '#F3EFEA',
            borderRadius: '8px',
            p: { xs: 2.5, md: 3.5 },
            mb: 4,
          }}
        >
          <Typography
            sx={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontSize: '1.45rem',
              fontWeight: 600,
              color: '#FFFFFF',
              mb: 1.5,
            }}
          >
            {t.valueTitle}
          </Typography>
          <Grid container spacing={2}>
            {[t.valuePoint1, t.valuePoint2, t.valuePoint3].map((pt, i) => (
              <Grid item xs={12} md={4} key={i}>
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
                  <CheckCircleOutlineIcon sx={{ color: '#D4A373', fontSize: 18, mt: 0.25, flexShrink: 0 }} />
                  <Typography sx={{ fontSize: '0.84rem', color: '#DDD7CF', lineHeight: 1.55 }}>
                    {pt}
                  </Typography>
                </Box>
              </Grid>
            ))}
          </Grid>
        </Box>

        {result ? (
          <Box
            sx={{
              p: { xs: 3, md: 4 },
              bgcolor: '#F5FAF6',
              border: '1px solid rgba(45, 90, 61, 0.28)',
              borderRadius: '8px',
            }}
          >
            <Typography sx={{ fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#2D5A3D', mb: 1 }}>
              {t.successTitle}
            </Typography>
            <Typography
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: '2rem',
                fontWeight: 600,
                color: '#1A1A1A',
                mb: 0.5,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {t.refLabel}: {result.hubCode}
            </Typography>
            <Typography sx={{ fontSize: '0.86rem', color: '#525C54', mb: 2 }}>
              {result.locality}, Bhopal
            </Typography>
            <Divider sx={{ my: 2, borderColor: 'rgba(45, 90, 61, 0.16)' }} />
            <Typography sx={{ fontSize: '0.92rem', color: '#333C35', lineHeight: 1.65, mb: 3 }}>
              {t.successBody}
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              <Button
                variant="contained"
                onClick={() => setResult(null)}
                sx={{
                  bgcolor: '#1A1A1A',
                  backgroundImage: 'none',
                  color: '#FFFFFF',
                  textTransform: 'none',
                  fontWeight: 600,
                  borderRadius: '6px',
                }}
              >
                {t.registerAnother}
              </Button>
              <Button
                component={Link}
                to="/ai-hub"
                variant="outlined"
                sx={{
                  borderColor: 'rgba(26,26,26,0.28)',
                  color: '#1A1A1A',
                  textTransform: 'none',
                  fontWeight: 600,
                  borderRadius: '6px',
                }}
              >
                {t.backOverview}
              </Button>
            </Box>
          </Box>
        ) : (
          <Box
            component="form"
            onSubmit={handleSubmit}
            sx={{
              bgcolor: '#FFFFFF',
              border: '1px solid rgba(26, 26, 26, 0.1)',
              borderRadius: '8px',
              p: { xs: 2.5, md: 4 },
            }}
          >
            {error && (
              <Alert severity="error" sx={{ mb: 3 }}>
                {error}
              </Alert>
            )}
            <Grid container spacing={2.5}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label={t.shopName}
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  required
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label={t.ownerName}
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  required
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label={t.phone}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  fullWidth
                  size="small"
                  placeholder="+91 98XXXXXXXX"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label={t.locality}
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  required
                  fullWidth
                  size="small"
                >
                  {BHOPAL_LOCALITIES.map((loc) => (
                    <MenuItem key={loc} value={loc}>
                      {loc}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label={t.tradeType}
                  value={tradeType}
                  onChange={(e) => setTradeType(e.target.value as HubTradeCategory)}
                  required
                  fullWidth
                  size="small"
                >
                  {TRADE_CATEGORIES.map((cat) => (
                    <MenuItem key={cat} value={cat}>
                      {language === 'hi' ? TRADE_LABELS_HI[cat] : cat}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label={t.wifiStatus}
                  value={wifiStatus}
                  onChange={(e) => setWifiStatus(e.target.value as WifiAvailability)}
                  required
                  fullWidth
                  size="small"
                >
                  {WIFI_OPTIONS.map((opt) => (
                    <MenuItem key={opt} value={opt}>
                      {language === 'hi' ? WIFI_LABELS_HI[opt] : opt}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label={t.chairCount}
                  type="number"
                  inputProps={{ min: 1, max: 100 }}
                  value={chairCount}
                  onChange={(e) => setChairCount(e.target.value)}
                  required
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label={t.dailyAvgFootfall}
                  type="number"
                  inputProps={{ min: 0, max: 1000 }}
                  value={dailyAvgFootfall}
                  onChange={(e) => setDailyAvgFootfall(e.target.value)}
                  required
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label={t.staffInterestedCount}
                  type="number"
                  inputProps={{ min: 1, max: 100 }}
                  value={staffInterestedCount}
                  onChange={(e) => setStaffInterestedCount(e.target.value)}
                  required
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  select
                  label={t.preferredOpportunity}
                  value={preferredOpportunity}
                  onChange={(e) => setPreferredOpportunity(e.target.value as HubOpportunity)}
                  required
                  fullWidth
                  size="small"
                >
                  <MenuItem value="pov_recording">{t.oppPov}</MenuItem>
                  <MenuItem value="ai_training">{t.oppTraining}</MenuItem>
                  <MenuItem value="both">{t.oppBoth}</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12}>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={submitting}
                  sx={{
                    bgcolor: '#1A1A1A',
                    backgroundImage: 'none',
                    color: '#FFFFFF',
                    textTransform: 'none',
                    fontWeight: 600,
                    px: 3.5,
                    py: 1.35,
                    borderRadius: '6px',
                    '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                  }}
                >
                  {submitting ? t.submitting : t.submit}
                </Button>
              </Grid>
            </Grid>
          </Box>
        )}
      </Container>
    </AiHubShell>
  );
};
