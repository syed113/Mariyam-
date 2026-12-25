import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Box,
  Container,
  Grid,
  Typography,
  Button,
  TextField,
  MenuItem,
  Alert,
  Divider,
} from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { AiHubShell } from '../components/aiHub/AiHubShell';
import { fetchPublicNetworkStats, postPilotIntake } from '../services/aiHubClient';
import {
  PROJECT_TYPES,
  TRADE_TYPES,
  PilotProjectType,
  HubTradeType,
} from '../types/aiHub';
import heroImage from '../assets/images/ai_hub_pov_hero_1798233244853.jpg';
import workshopImage from '../assets/images/ai_hub_workshop_studio_1798233245190.jpg';

export const AiHubLandingPage: React.FC = () => {
  const location = useLocation();
  const [stats, setStats] = useState({ approvedHubs: 20, pipelineHubs: 100 });
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [workshopImgFailed, setWorkshopImgFailed] = useState(false);

  // Pilot intake form state
  const [organizationName, setOrganizationName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [projectType, setProjectType] = useState<PilotProjectType>('POV Data Collection');
  const [requiredScope, setRequiredScope] = useState('');
  const [targetTrade, setTargetTrade] = useState<HubTradeType>('Barber');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmation, setConfirmation] = useState<{ referenceCode: string; createdAt: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicNetworkStats()
      .then((res) => {
        if (active) {
          setStats({ approvedHubs: res.approvedHubs, pipelineHubs: res.pipelineHubs });
        }
      })
      .catch(() => {
        // Keep seeded baseline display values if network check fails transiently
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (location.hash === '#pilot-intake') {
      const el = document.getElementById('pilot-intake');
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 80);
      }
    }
  }, [location.hash]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const res = await postPilotIntake({
        organizationName,
        contactEmail,
        contactPhone: contactPhone.trim() || undefined,
        projectType,
        requiredScope,
        targetTrade,
        notes: notes.trim() || undefined,
      });
      setConfirmation(res);
      setOrganizationName('');
      setContactEmail('');
      setContactPhone('');
      setRequiredScope('');
      setNotes('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit request right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AiHubShell variant="public">
      {/* Hero Section */}
      <Box sx={{ bgcolor: '#FAF8F5', pt: { xs: 5, md: 9 }, pb: { xs: 6, md: 8 } }}>
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Grid container spacing={{ xs: 4, md: 7 }} alignItems="stretch">
            <Grid item xs={12} md={6} sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <Typography
                sx={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#8C4852',
                  letterSpacing: '0.08em',
                  mb: 2,
                }}
              >
                Bhopal B2B Field Network · DPDP Notice v1.0
              </Typography>
              <Typography
                variant="h1"
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: 'clamp(2.35rem, 4.2vw, 3.65rem)',
                  fontWeight: 600,
                  lineHeight: 1.08,
                  color: '#1A1A1A',
                  textWrap: 'balance',
                  mb: 2.5,
                }}
              >
                Skilled salon hubs in Bhopal for Physical AI data and practical training
              </Typography>
              <Typography
                sx={{
                  fontSize: '1rem',
                  lineHeight: 1.7,
                  color: '#4E4A46',
                  maxWidth: 520,
                  mb: 4,
                }}
              >
                We run an on-ground network of vetted barbershops, salons, makeup studios, and spas in Bhopal for robotics data teams, beauty-tech startups, and salon brands. Every session uses bilingual consent records and bystander face blurring before review.
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
                <Button
                  variant="contained"
                  href="#pilot-intake"
                  endIcon={<ArrowForwardIcon sx={{ fontSize: 16 }} />}
                  sx={{
                    bgcolor: '#1A1A1A',
                    backgroundImage: 'none',
                    color: '#FFFFFF',
                    textTransform: 'none',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    px: 3,
                    py: 1.35,
                    borderRadius: '6px',
                    '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                  }}
                >
                  Request Pilot Scope
                </Button>
                <Button
                  component={Link}
                  to="/ai-hub/join"
                  variant="outlined"
                  sx={{
                    borderColor: 'rgba(26, 26, 26, 0.28)',
                    color: '#1A1A1A',
                    textTransform: 'none',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    px: 3,
                    py: 1.35,
                    borderRadius: '6px',
                    '&:hover': { borderColor: '#1A1A1A', bgcolor: 'rgba(26, 26, 26, 0.04)' },
                  }}
                >
                  Register Your Shop
                </Button>
              </Box>
            </Grid>

            <Grid item xs={12} md={6}>
              <Box
                sx={{
                  width: '100%',
                  height: { xs: 280, sm: 380, md: '100%' },
                  minHeight: { md: 420 },
                  borderRadius: '10px',
                  overflow: 'hidden',
                  border: '1px solid rgba(26, 26, 26, 0.08)',
                  bgcolor: '#EAE4DC',
                  position: 'relative',
                }}
              >
                {heroImgFailed ? (
                  <Box
                    sx={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      alignItems: 'center',
                      p: 4,
                      background: 'linear-gradient(135deg, #EFEAE3 0%, #E1D8CE 100%)',
                    }}
                  >
                    <Typography sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.6rem', color: '#2B2622' }}>
                      Bhopal Field Operations
                    </Typography>
                    <Typography sx={{ fontSize: '0.85rem', color: '#5E564F', mt: 1 }}>
                      Approved salon and barber capture chairs
                    </Typography>
                  </Box>
                ) : (
                  <Box
                    component="img"
                    src={heroImage}
                    alt="Modern Indian barbering and grooming salon workspace in natural daylight"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    sx={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                )}
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Full-Width Key Metrics Strip */}
      <Box
        sx={{
          bgcolor: '#FFFFFF',
          borderTop: '1px solid rgba(26, 26, 26, 0.08)',
          borderBottom: '1px solid rgba(26, 26, 26, 0.08)',
        }}
      >
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Grid container>
            {[
              {
                value: `${stats.approvedHubs} Approved Hubs`,
                label: 'Ready for immediate pilot rollout',
              },
              {
                value: `${stats.pipelineHubs}+ Pipeline Hubs`,
                label: 'Active Bhopal outreach and verification queue',
              },
              {
                value: 'Bhopal Field Ops',
                label: 'Local coordinators across 16 city localities',
              },
              {
                value: 'DPDP Act Workflow',
                label: 'Bilingual consent receipts and face blurring',
              },
            ].map((metric, idx) => (
              <Grid
                item
                xs={12}
                sm={6}
                md={3}
                key={metric.value}
                sx={{
                  py: { xs: 2.5, md: 3.5 },
                  pr: { md: 3 },
                  pl: { md: idx === 0 ? 0 : 3 },
                  borderBottom: { xs: idx < 3 ? '1px solid rgba(26,26,26,0.08)' : 'none', md: 'none' },
                  borderLeft: { md: idx === 0 ? 'none' : '1px solid rgba(26,26,26,0.08)' },
                }}
              >
                <Typography
                  sx={{
                    fontFamily: '"Cormorant Garamond", Georgia, serif',
                    fontSize: '1.65rem',
                    fontWeight: 600,
                    color: '#1A1A1A',
                    fontVariantNumeric: 'tabular-nums',
                    lineHeight: 1.2,
                  }}
                >
                  {metric.value}
                </Typography>
                <Typography sx={{ fontSize: '0.82rem', color: '#615C56', mt: 0.6 }}>
                  {metric.label}
                </Typography>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* Two Clear Operational Tracks */}
      <Box sx={{ py: { xs: 7, md: 10 }, bgcolor: '#FAF8F5' }}>
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Box sx={{ maxWidth: 640, mb: 6 }}>
            <Typography sx={{ fontSize: '0.8rem', fontWeight: 600, color: '#8C4852', mb: 1 }}>
              Two Operational Tracks
            </Typography>
            <Typography
              variant="h2"
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: 'clamp(1.9rem, 3vw, 2.7rem)',
                fontWeight: 600,
                color: '#1A1A1A',
                lineHeight: 1.15,
              }}
            >
              Built for real-world task capture and hands-on salon rollout
            </Typography>
          </Box>

          <Grid container spacing={5} alignItems="stretch">
            {/* Track 01 */}
            <Grid item xs={12} md={6}>
              <Box
                sx={{
                  height: '100%',
                  bgcolor: '#FFFFFF',
                  border: '1px solid rgba(26, 26, 26, 0.1)',
                  borderRadius: '10px',
                  p: { xs: 3, md: 4 },
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <Typography sx={{ fontSize: '0.82rem', fontWeight: 600, color: '#8C4852', fontVariantNumeric: 'tabular-nums' }}>
                  01. Data Collection Track
                </Typography>
                <Typography
                  variant="h3"
                  sx={{
                    fontFamily: '"Cormorant Garamond", Georgia, serif',
                    fontSize: '1.9rem',
                    fontWeight: 600,
                    color: '#1A1A1A',
                    mt: 1,
                    mb: 1.5,
                  }}
                >
                  Physical AI and POV Task Data Collection
                </Typography>
                <Typography sx={{ fontSize: '0.94rem', lineHeight: 1.7, color: '#4E4A46', mb: 3 }}>
                  First-person footage of skilled hands at work in real barbershops, hair salons, and makeup studios. We coordinate equipment mounting, worker scheduling, QA review, and transparent per-hour payouts.
                </Typography>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 3.5 }}>
                  {[
                    'Head-mounted POV capture for barbering, fading, styling, and makeup application',
                    'Bilingual English and Hindi QR consent logged before recording starts',
                    'Automated bystander face blurring checked before any batch is approved',
                    'Hour-based payout ledger defaulting to INR 250 worker rate and INR 400 client rate',
                  ].map((point) => (
                    <Box key={point} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
                      <CheckCircleOutlineIcon sx={{ fontSize: 18, color: '#8C4852', mt: '3px', flexShrink: 0 }} />
                      <Typography sx={{ fontSize: '0.88rem', color: '#33302D', lineHeight: 1.55 }}>
                        {point}
                      </Typography>
                    </Box>
                  ))}
                </Box>

                <Box sx={{ mt: 'auto', pt: 2.5, borderTop: '1px solid rgba(26, 26, 26, 0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                  <Typography sx={{ fontSize: '0.8rem', color: '#66615B' }}>
                    Trades: Barber · Salon · Makeup Studio · Spa
                  </Typography>
                  <Button
                    component={Link}
                    to="/ai-hub/consent"
                    sx={{
                      color: '#1A1A1A',
                      textTransform: 'none',
                      fontWeight: 600,
                      fontSize: '0.82rem',
                      p: 0,
                      minWidth: 'auto',
                      '&:hover': { bgcolor: 'transparent', textDecoration: 'underline', boxShadow: 'none' },
                    }}
                  >
                    Preview Consent Flow
                  </Button>
                </Box>
              </Box>
            </Grid>

            {/* Track 02 */}
            <Grid item xs={12} md={6}>
              <Box
                sx={{
                  height: '100%',
                  bgcolor: '#FFFFFF',
                  border: '1px solid rgba(26, 26, 26, 0.1)',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <Box sx={{ height: 200, bgcolor: '#EAE4DC', overflow: 'hidden' }}>
                  {workshopImgFailed ? (
                    <Box
                      sx={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'linear-gradient(135deg, #F0EBE4 0%, #DFD6CA 100%)',
                      }}
                    >
                      <Typography sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.3rem', color: '#3B342E' }}>
                        Salon Tech Pilot Station
                      </Typography>
                    </Box>
                  ) : (
                    <Box
                      component="img"
                      src={workshopImage}
                      alt="Beauty and hair styling training station with brush roll and tablet"
                      referrerPolicy="no-referrer"
                      onError={() => setWorkshopImgFailed(true)}
                      sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  )}
                </Box>
                <Box sx={{ p: { xs: 3, md: 4 }, flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <Typography sx={{ fontSize: '0.82rem', fontWeight: 600, color: '#8C4852', fontVariantNumeric: 'tabular-nums' }}>
                    02. Rollout and Training Track
                  </Typography>
                  <Typography
                    variant="h3"
                    sx={{
                      fontFamily: '"Cormorant Garamond", Georgia, serif',
                      fontSize: '1.9rem',
                      fontWeight: 600,
                      color: '#1A1A1A',
                      mt: 1,
                      mb: 1.5,
                    }}
                  >
                    AI Upskilling and Salon Tech Rollout
                  </Typography>
                  <Typography sx={{ fontSize: '0.94rem', lineHeight: 1.7, color: '#4E4A46', mb: 3 }}>
                    Practical deployment support for beauty-tech startups and salon chains testing consumer tools with working stylists and walk-in clients.
                  </Typography>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, mb: 3 }}>
                    {[
                      'Virtual haircut, beard style, and foundation shade try-on shop pilots',
                      'WhatsApp booking and repeat-visit workflow setup',
                      'Short Hindi and English workshops run inside partner hubs',
                    ].map((point) => (
                      <Box key={point} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
                        <CheckCircleOutlineIcon sx={{ fontSize: 18, color: '#8C4852', mt: '3px', flexShrink: 0 }} />
                        <Typography sx={{ fontSize: '0.88rem', color: '#33302D', lineHeight: 1.55 }}>
                          {point}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                  <Box sx={{ mt: 'auto', pt: 2, borderTop: '1px solid rgba(26, 26, 26, 0.08)' }}>
                    <Typography sx={{ fontSize: '0.8rem', color: '#66615B' }}>
                      No consumer data or raw phone numbers leave our protected ops dashboard.
                    </Typography>
                  </Box>
                </Box>
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Operating Standard Strip */}
      <Box sx={{ py: { xs: 6, md: 7 }, bgcolor: '#FFFFFF', borderTop: '1px solid rgba(26,26,26,0.08)', borderBottom: '1px solid rgba(26,26,26,0.08)' }}>
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Grid container spacing={4}>
            {[
              {
                step: 'Step 1',
                title: 'Shop Onboarding',
                text: 'Localities including Shahjahanabad, MP Nagar, New Market, Arera Colony, Bhanpur, and Kolar Road enter the pipeline and pass chair and lighting checks.',
              },
              {
                step: 'Step 2',
                title: 'Bilingual QR Consent',
                text: 'Staff and customers review notice v1.0-DPDP in English or Hindi before recording or try-on demos. Revocations append a separate timestamped record.',
              },
              {
                step: 'Step 3',
                title: 'Blur Gate and Settlement',
                text: 'Batches cannot move to approved or paid until bystander face blurring is verified in the ops ledger. Masked CSV sheets are ready for external buyers.',
              },
            ].map((item) => (
              <Grid item xs={12} md={4} key={item.step}>
                <Typography sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#8C4852', mb: 0.75 }}>
                  {item.step}
                </Typography>
                <Typography sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.45rem', fontWeight: 600, color: '#1A1A1A', mb: 1 }}>
                  {item.title}
                </Typography>
                <Typography sx={{ fontSize: '0.88rem', lineHeight: 1.65, color: '#55504B' }}>
                  {item.text}
                </Typography>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* Enterprise Pilot Intake Form */}
      <Box id="pilot-intake" sx={{ py: { xs: 7, md: 10 }, bgcolor: '#FAF8F5' }}>
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Grid container spacing={{ xs: 4, md: 7 }} alignItems="flex-start">
            <Grid item xs={12} md={5}>
              <Typography sx={{ fontSize: '0.8rem', fontWeight: 600, color: '#8C4852', mb: 1 }}>
                Enterprise Pilot Intake
              </Typography>
              <Typography
                variant="h2"
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: 'clamp(1.9rem, 3vw, 2.6rem)',
                  fontWeight: 600,
                  color: '#1A1A1A',
                  lineHeight: 1.15,
                  mb: 2,
                }}
              >
                Scope a Bhopal pilot batch
              </Typography>
              <Typography sx={{ fontSize: '0.94rem', lineHeight: 1.7, color: '#4E4A46', mb: 3 }}>
                Share your target trade, required hours or shop count, and timeline. Our operations coordinator responds with hub availability and a masked capability sheet.
              </Typography>
              <Divider sx={{ my: 3, borderColor: 'rgba(26,26,26,0.1)' }} />
              <Typography sx={{ fontSize: '0.85rem', fontWeight: 600, color: '#1A1A1A', mb: 0.75 }}>
                Own a barbershop or salon in Bhopal?
              </Typography>
              <Typography sx={{ fontSize: '0.85rem', color: '#5E5953', mb: 1.5 }}>
                Register directly through our self-service onboarding form to join the 100-shop pipeline.
              </Typography>
              <Button
                component={Link}
                to="/ai-hub/join"
                endIcon={<ArrowForwardIcon sx={{ fontSize: 15 }} />}
                sx={{
                  color: '#8C4852',
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  p: 0,
                  '&:hover': { bgcolor: 'transparent', textDecoration: 'underline', boxShadow: 'none' },
                }}
              >
                Open Shop Registration
              </Button>
            </Grid>

            <Grid item xs={12} md={7}>
              <Box
                sx={{
                  bgcolor: '#FFFFFF',
                  border: '1px solid rgba(26, 26, 26, 0.1)',
                  borderRadius: '10px',
                  p: { xs: 3, md: 4 },
                }}
              >
                {confirmation ? (
                  <Box sx={{ py: 2 }}>
                    <CheckCircleOutlineIcon sx={{ fontSize: 36, color: '#16A34A', mb: 1.5 }} />
                    <Typography variant="h4" sx={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: '1.8rem', fontWeight: 600, mb: 1 }}>
                      Pilot request received
                    </Typography>
                    <Typography sx={{ fontSize: '0.92rem', color: '#4E4A46', lineHeight: 1.65, mb: 2 }}>
                      Your inquiry has been logged in our Bhopal operations queue under reference{' '}
                      <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 700, color: '#1A1A1A' }}>
                        {confirmation.referenceCode}
                      </Box>
                      . We will follow up with available hub counts and next steps.
                    </Typography>
                    <Button
                      variant="outlined"
                      onClick={() => setConfirmation(null)}
                      sx={{
                        borderColor: '#1A1A1A',
                        color: '#1A1A1A',
                        textTransform: 'none',
                        fontWeight: 600,
                        fontSize: '0.84rem',
                      }}
                    >
                      Submit Another Request
                    </Button>
                  </Box>
                ) : (
                  <Box component="form" onSubmit={handleSubmit} noValidate>
                    <Grid container spacing={2.5}>
                      <Grid item xs={12}>
                        <TextField
                          label="Organization Name"
                          fullWidth
                          required
                          size="small"
                          value={organizationName}
                          onChange={(e) => setOrganizationName(e.target.value)}
                          placeholder="Example Robotics Labs"
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          label="Contact Email"
                          type="email"
                          fullWidth
                          required
                          size="small"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="ops@company.com"
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          label="Contact Phone (Optional)"
                          fullWidth
                          size="small"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="+91 98260 00000"
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          select
                          label="Project Type"
                          fullWidth
                          required
                          size="small"
                          value={projectType}
                          onChange={(e) => setProjectType(e.target.value as PilotProjectType)}
                        >
                          {PROJECT_TYPES.map((pt) => (
                            <MenuItem key={pt} value={pt}>
                              {pt}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          select
                          label="Target Trade"
                          fullWidth
                          required
                          size="small"
                          value={targetTrade}
                          onChange={(e) => setTargetTrade(e.target.value as HubTradeType)}
                        >
                          {TRADE_TYPES.map((trade) => (
                            <MenuItem key={trade} value={trade}>
                              {trade}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12}>
                        <TextField
                          label="Required Hours or Shop Count"
                          fullWidth
                          required
                          size="small"
                          value={requiredScope}
                          onChange={(e) => setRequiredScope(e.target.value)}
                          placeholder="e.g., 100 recorded hours across 10 barber chairs"
                        />
                      </Grid>
                      <Grid item xs={12}>
                        <TextField
                          label="Notes"
                          fullWidth
                          multiline
                          rows={3}
                          size="small"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Task list, camera specs, language requirements, or preferred dates"
                        />
                      </Grid>

                      {submitError && (
                        <Grid item xs={12}>
                          <Alert severity="error">{submitError}</Alert>
                        </Grid>
                      )}

                      <Grid item xs={12}>
                        <Button
                          type="submit"
                          variant="contained"
                          fullWidth
                          disabled={submitting}
                          sx={{
                            bgcolor: '#1A1A1A',
                            backgroundImage: 'none',
                            color: '#FFFFFF',
                            textTransform: 'none',
                            fontWeight: 600,
                            fontSize: '0.9rem',
                            py: 1.3,
                            borderRadius: '6px',
                            '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                          }}
                        >
                          {submitting ? 'Submitting Request...' : 'Submit Pilot Request'}
                        </Button>
                      </Grid>
                    </Grid>
                  </Box>
                )}
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>
    </AiHubShell>
  );
};
