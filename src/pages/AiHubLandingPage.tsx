import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Button,
  Grid,
  TextField,
  MenuItem,
  Divider,
  Alert,
  CircularProgress,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import ContentCutOutlinedIcon from '@mui/icons-material/ContentCutOutlined';
import FaceRetouchingNaturalOutlinedIcon from '@mui/icons-material/FaceRetouchingNaturalOutlined';
import AutoFixHighOutlinedIcon from '@mui/icons-material/AutoFixHighOutlined';
import SpaOutlinedIcon from '@mui/icons-material/SpaOutlined';
import { AiHubShell } from '../components/aiHub/AiHubShell';
import {
  fetchPublicNetworkStats,
  fetchPublicHubPreviews,
  postVendorInquiry,
} from '../services/aiHubClient';
import {
  PublicHubPreview,
  VENDOR_INQUIRY_TYPES,
  VENDOR_TARGET_TRADES,
  VendorInquiryType,
  VendorTargetTrade,
} from '../types/aiHub';
import heroImage from '../assets/images/ai_hub_pov_hero_1798233244853.jpg';
import workshopImage from '../assets/images/ai_hub_workshop_studio_1798233245190.jpg';

const TRADE_CAPABILITIES = [
  {
    icon: ContentCutOutlinedIcon,
    title: 'Barbers & Men Grooming',
    tasks: 'Clipper fades, scissor cuts, straight-razor shaves, beard shaping, hot-towel routines.',
  },
  {
    icon: AutoFixHighOutlinedIcon,
    title: 'Hair & Beauty Salons',
    tasks: 'Precision blow-drying, hair coloring, keratin and scalp treatments, sectioning workflows.',
  },
  {
    icon: FaceRetouchingNaturalOutlinedIcon,
    title: 'Bridal & Makeup Studios',
    tasks: 'Skin prep, foundation matching, eye blending, bridal draping, finishing under studio light.',
  },
  {
    icon: SpaOutlinedIcon,
    title: 'Spa & Grooming Hubs',
    tasks: 'Facial tool handling, massage sequences, hygiene prep, workstation turnover.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Hub Onboarding & Verification',
    detail: 'Local field verification of lighting, chair layout, Wi-Fi readiness, and trade specialization across Bhopal.',
  },
  {
    step: '02',
    title: 'Bilingual DPDP Consent & Notice',
    detail: 'In-shop QR notice in Hindi and English. Explicit opt-in records for staff, customers, and bystanders.',
  },
  {
    step: '03',
    title: 'POV Capture or AI Try-On Execution',
    detail: 'Head-mounted 4K/1080p egocentric recording or supervised salon virtual try-on and WhatsApp booking sessions.',
  },
  {
    step: '04',
    title: 'Face-Blurring & QA Audit',
    detail: 'Automated bystander blurring and frame-level audit before any clip enters billable delivery status.',
  },
  {
    step: '05',
    title: 'Clean Dataset or Pilot Delivery',
    detail: 'Structured delivery with task metadata, consent receipt mapping, and reproducible QA logs.',
  },
];

const DELIVERABLE_SPECS = [
  { label: 'Video Format', value: '4K / 1080p at 60fps, egocentric head-mounted POV (MP4 / H.264 or H.265)' },
  { label: 'Capture Angles', value: 'Primary first-person tool-use view with optional secondary station angle' },
  { label: 'Privacy Processing', value: 'Automated bystander face-blurring verified prior to batch approval' },
  { label: 'Compliance Package', value: 'Immutable bilingual DPDP consent log mapped by hub code and notice version' },
  { label: 'Metadata & Taxonomy', value: 'Trade type, tool action labels, duration, QA status, and lighting note' },
  { label: 'Salon Tech Track', value: 'Virtual shade/haircut try-on rollout, WhatsApp booking flows, staff workshops' },
];

export const AiHubLandingPage: React.FC = () => {
  const [stats, setStats] = useState({ approvedHubs: 20, pipelineHubs: 100 });
  const [hubPreviews, setHubPreviews] = useState<PublicHubPreview[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);

  // Vendor & AI Buyer Pilot Brief Form
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState('');
  const [inquiryType, setInquiryType] = useState<VendorInquiryType>(VENDOR_INQUIRY_TYPES[0]);
  const [targetTrade, setTargetTrade] = useState<VendorTargetTrade>('All Hubs');
  const [targetVolume, setTargetVolume] = useState('');
  const [expectedTimeline, setExpectedTimeline] = useState('');
  const [projectNotes, setProjectNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [referenceCode, setReferenceCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicNetworkStats()
      .then((res) => {
        if (active) {
          setStats({ approvedHubs: res.approvedHubs, pipelineHubs: res.pipelineHubs });
        }
      })
      .catch(() => {
        // Keep initial verified fallback numbers.
      });

    fetchPublicHubPreviews()
      .then((rows) => {
        if (active) {
          setHubPreviews(rows.slice(0, 12));
        }
      })
      .catch(() => {
        if (active) setHubPreviews([]);
      })
      .finally(() => {
        if (active) setLoadingDirectory(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await postVendorInquiry({
        companyName: companyName.trim(),
        contactPerson: contactPerson.trim(),
        workEmail: workEmail.trim(),
        phoneWhatsapp: phoneWhatsapp.trim() || undefined,
        inquiryType,
        targetTrade,
        targetVolume: targetVolume.trim(),
        expectedTimeline: expectedTimeline.trim() || undefined,
        projectNotes: projectNotes.trim() || undefined,
      });
      setReferenceCode(res.referenceCode);
      setCompanyName('');
      setContactPerson('');
      setWorkEmail('');
      setPhoneWhatsapp('');
      setTargetVolume('');
      setExpectedTimeline('');
      setProjectNotes('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit brief.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AiHubShell variant="public">
      {/* Hero Section */}
      <Box
        sx={{
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid rgba(26, 26, 26, 0.08)',
          pt: { xs: 6, md: 9 },
          pb: { xs: 6, md: 8 },
        }}
      >
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Grid container spacing={{ xs: 4, md: 6 }} alignItems="center">
            <Grid item xs={12} md={6}>
              <Typography
                sx={{
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  color: '#8C4852',
                  mb: 2,
                }}
              >
                Bhopal Field Operations Network
              </Typography>
              <Typography
                component="h1"
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: { xs: '2.4rem', sm: '3rem', md: '3.5rem' },
                  fontWeight: 600,
                  lineHeight: 1.08,
                  color: '#1A1A1A',
                  mb: 2.5,
                }}
              >
                Real-World Beauty &amp; Barber Hubs for AI Data and Salon Tech
              </Typography>
              <Typography
                sx={{
                  fontSize: { xs: '0.95rem', md: '1.02rem' },
                  lineHeight: 1.7,
                  color: '#4F4B46',
                  maxWidth: 520,
                  mb: 4,
                }}
              >
                An active field network in Bhopal connecting Physical AI teams, robotics labs, and beauty-tech startups with verified barbershops, salons, makeup studios, and spas. Consent-first capture and supervised in-shop pilots, ready for rapid deployment.
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                <Button
                  variant="contained"
                  endIcon={<ArrowForwardIcon />}
                  onClick={() => {
                    document.getElementById('pilot-intake')?.scrollIntoView({ behavior: 'smooth' });
                  }}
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
                  Submit Pilot Brief
                </Button>
                <Button
                  component={Link}
                  to="/ai-hub/join"
                  variant="outlined"
                  sx={{
                    borderColor: 'rgba(26, 26, 26, 0.25)',
                    color: '#1A1A1A',
                    textTransform: 'none',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    px: 3,
                    py: 1.35,
                    borderRadius: '6px',
                    '&:hover': { borderColor: '#1A1A1A', bgcolor: 'rgba(26,26,26,0.03)' },
                  }}
                >
                  Register a Shop
                </Button>
              </Box>
            </Grid>
            <Grid item xs={12} md={6}>
              <Box
                sx={{
                  borderRadius: '8px',
                  overflow: 'hidden',
                  border: '1px solid rgba(26, 26, 26, 0.08)',
                  aspectRatio: '16 / 10',
                  bgcolor: '#F0ECE7',
                }}
              >
                <Box
                  component="img"
                  src={heroImage}
                  alt="Verified barber and beauty hub workspace in daylight"
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </Box>
            </Grid>
          </Grid>

          {/* 4-Metric Proof Strip */}
          <Box
            sx={{
              mt: { xs: 5, md: 7 },
              pt: { xs: 4, md: 4.5 },
              borderTop: '1px solid rgba(26, 26, 26, 0.08)',
            }}
          >
            <Grid container spacing={3}>
              <Grid item xs={6} md={3}>
                <Typography
                  sx={{
                    fontFamily: '"Cormorant Garamond", Georgia, serif',
                    fontSize: { xs: '2rem', md: '2.35rem' },
                    fontWeight: 600,
                    color: '#1A1A1A',
                    lineHeight: 1.1,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {stats.approvedHubs}+
                </Typography>
                <Typography sx={{ fontSize: '0.8rem', color: '#5D5852', mt: 0.75, lineHeight: 1.45 }}>
                  Approved Beauty &amp; Barber Hubs Ready for Pilot
                </Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography
                  sx={{
                    fontFamily: '"Cormorant Garamond", Georgia, serif',
                    fontSize: { xs: '2rem', md: '2.35rem' },
                    fontWeight: 600,
                    color: '#1A1A1A',
                    lineHeight: 1.1,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {stats.pipelineHubs}+
                </Typography>
                <Typography sx={{ fontSize: '0.8rem', color: '#5D5852', mt: 0.75, lineHeight: 1.45 }}>
                  Shops in Active Bhopal Pipeline
                </Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography
                  sx={{
                    fontFamily: '"Cormorant Garamond", Georgia, serif',
                    fontSize: { xs: '2rem', md: '2.35rem' },
                    fontWeight: 600,
                    color: '#1A1A1A',
                    lineHeight: 1.1,
                  }}
                >
                  4K POV
                </Typography>
                <Typography sx={{ fontSize: '0.8rem', color: '#5D5852', mt: 0.75, lineHeight: 1.45 }}>
                  4K POV Task Data &amp; AI Upskilling
                </Typography>
              </Grid>
              <Grid item xs={6} md={3}>
                <Typography
                  sx={{
                    fontFamily: '"Cormorant Garamond", Georgia, serif',
                    fontSize: { xs: '2rem', md: '2.35rem' },
                    fontWeight: 600,
                    color: '#8C4852',
                    lineHeight: 1.1,
                  }}
                >
                  DPDP Act
                </Typography>
                <Typography sx={{ fontSize: '0.8rem', color: '#5D5852', mt: 0.75, lineHeight: 1.45 }}>
                  DPDP Act Compliant Workflow
                </Typography>
              </Grid>
            </Grid>
          </Box>
        </Container>
      </Box>

      {/* Two Core Tracks */}
      <Box sx={{ py: { xs: 7, md: 9 } }}>
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Typography
            sx={{
              fontSize: '0.74rem',
              fontWeight: 600,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: '#8C4852',
              mb: 1,
            }}
          >
            Core Programs
          </Typography>
          <Typography
            component="h2"
            sx={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontSize: { xs: '2rem', md: '2.5rem' },
              fontWeight: 600,
              color: '#1A1A1A',
              mb: 4,
            }}
          >
            Two Operational Tracks Built for Execution
          </Typography>
          <Grid container spacing={4}>
            <Grid item xs={12} md={6}>
              <Box
                sx={{
                  bgcolor: '#FFFFFF',
                  border: '1px solid rgba(26, 26, 26, 0.08)',
                  borderRadius: '8px',
                  p: { xs: 3, md: 4 },
                  height: '100%',
                }}
              >
                <VideocamOutlinedIcon sx={{ color: '#8C4852', fontSize: 28, mb: 2 }} />
                <Typography
                  component="h3"
                  sx={{
                    fontFamily: '"Cormorant Garamond", Georgia, serif',
                    fontSize: '1.65rem',
                    fontWeight: 600,
                    color: '#1A1A1A',
                    mb: 1.5,
                  }}
                >
                  Physical AI &amp; POV Task Data Collection
                </Typography>
                <Typography sx={{ fontSize: '0.92rem', color: '#4F4B46', lineHeight: 1.7, mb: 2.5 }}>
                  High-dexterity, real-world egocentric video of skilled grooming and beauty work recorded inside functioning shops across Bhopal. Every clip passes face-blur QA and links to a bilingual consent log.
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.1 }}>
                  {[
                    'Head-mounted 4K / 1080p 60fps capture of real tool use',
                    'Hindi and English QR consent for staff, customers, and bystanders',
                    'Mandatory bystander face-blurring gate prior to delivery',
                  ].map((item) => (
                    <Box key={item} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
                      <CheckIcon sx={{ fontSize: 16, color: '#8C4852', mt: 0.35, flexShrink: 0 }} />
                      <Typography sx={{ fontSize: '0.86rem', color: '#33312E' }}>{item}</Typography>
                    </Box>
                  ))}
                </Box>
              </Box>
            </Grid>

            <Grid item xs={12} md={6}>
              <Box
                sx={{
                  bgcolor: '#FFFFFF',
                  border: '1px solid rgba(26, 26, 26, 0.08)',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <Box sx={{ aspectRatio: '16 / 7', bgcolor: '#F0ECE7', overflow: 'hidden' }}>
                  <Box
                    component="img"
                    src={workshopImage}
                    alt="Salon AI upskilling and virtual try-on workshop station"
                    sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </Box>
                <Box sx={{ p: { xs: 3, md: 3.5 }, flex: 1 }}>
                  <StorefrontOutlinedIcon sx={{ color: '#8C4852', fontSize: 26, mb: 1.5 }} />
                  <Typography
                    component="h3"
                    sx={{
                      fontFamily: '"Cormorant Garamond", Georgia, serif',
                      fontSize: '1.65rem',
                      fontWeight: 600,
                      color: '#1A1A1A',
                      mb: 1.25,
                    }}
                  >
                    AI Upskilling &amp; Salon Tech Rollout
                  </Typography>
                  <Typography sx={{ fontSize: '0.92rem', color: '#4F4B46', lineHeight: 1.7 }}>
                    On-ground pilots for virtual haircut, beard, and makeup shade try-on tools, automated WhatsApp booking workflows, and hands-on workshops tailored for independent salon teams.
                  </Typography>
                </Box>
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Work & Capability Showcase */}
      <Box sx={{ bgcolor: '#FFFFFF', py: { xs: 7, md: 9 }, borderTop: '1px solid rgba(26, 26, 26, 0.07)', borderBottom: '1px solid rgba(26, 26, 26, 0.07)' }}>
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Typography
            sx={{
              fontSize: '0.74rem',
              fontWeight: 600,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: '#8C4852',
              mb: 1,
            }}
          >
            Skilled Trades Covered
          </Typography>
          <Typography
            component="h2"
            sx={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontSize: { xs: '2rem', md: '2.5rem' },
              fontWeight: 600,
              color: '#1A1A1A',
              mb: 4,
            }}
          >
            Work &amp; Capability Showcase
          </Typography>
          <Grid container spacing={3}>
            {TRADE_CAPABILITIES.map((trade) => {
              const Icon = trade.icon;
              return (
                <Grid item xs={12} sm={6} md={3} key={trade.title}>
                  <Box
                    sx={{
                      p: 3,
                      height: '100%',
                      border: '1px solid rgba(26, 26, 26, 0.08)',
                      borderRadius: '8px',
                      bgcolor: '#FAF8F5',
                    }}
                  >
                    <Icon sx={{ color: '#8C4852', fontSize: 24, mb: 1.75 }} />
                    <Typography sx={{ fontSize: '0.96rem', fontWeight: 600, color: '#1A1A1A', mb: 1 }}>
                      {trade.title}
                    </Typography>
                    <Typography sx={{ fontSize: '0.84rem', color: '#56514B', lineHeight: 1.6 }}>
                      {trade.tasks}
                    </Typography>
                  </Box>
                </Grid>
              );
            })}
          </Grid>

          {/* 5-Step Field Operations Workflow */}
          <Box sx={{ mt: { xs: 7, md: 8 } }}>
            <Typography
              component="h3"
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: { xs: '1.75rem', md: '2.1rem' },
                fontWeight: 600,
                color: '#1A1A1A',
                mb: 3,
              }}
            >
              How Our Field Operations Work
            </Typography>
            <Grid container spacing={2}>
              {WORKFLOW_STEPS.map((item) => (
                <Grid item xs={12} sm={6} md={2.4} key={item.step}>
                  <Box
                    sx={{
                      pt: 2.25,
                      borderTop: '1px solid rgba(26, 26, 26, 0.16)',
                      height: '100%',
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        color: '#8C4852',
                        fontVariantNumeric: 'tabular-nums',
                        mb: 0.75,
                      }}
                    >
                      STEP {item.step}
                    </Typography>
                    <Typography sx={{ fontSize: '0.9rem', fontWeight: 600, color: '#1A1A1A', mb: 0.75, lineHeight: 1.35 }}>
                      {item.title}
                    </Typography>
                    <Typography sx={{ fontSize: '0.81rem', color: '#5C5751', lineHeight: 1.55 }}>
                      {item.detail}
                    </Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>
          </Box>

          {/* Sample Deliverable & Spec Matrix */}
          <Box
            sx={{
              mt: { xs: 7, md: 8 },
              border: '1px solid rgba(26, 26, 26, 0.1)',
              borderRadius: '8px',
              bgcolor: '#FAF8F5',
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                px: { xs: 2.5, md: 4 },
                py: 2.5,
                bgcolor: '#1A1A1A',
                color: '#FFFFFF',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
              }}
            >
              <Typography
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: '1.45rem',
                  fontWeight: 600,
                }}
              >
                Sample Deliverable &amp; Spec Matrix
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <SecurityOutlinedIcon sx={{ fontSize: 16, color: '#D4A373' }} />
                <Typography sx={{ fontSize: '0.76rem', color: '#D8D4CE' }}>
                  No raw unblurred footage or contact PII released publicly
                </Typography>
              </Box>
            </Box>
            <Box sx={{ px: { xs: 2.5, md: 4 }, py: 1 }}>
              {DELIVERABLE_SPECS.map((row, idx) => (
                <Box
                  key={row.label}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '210px 1fr' },
                    gap: { xs: 0.5, sm: 3 },
                    py: 2,
                    borderBottom: idx === DELIVERABLE_SPECS.length - 1 ? 'none' : '1px solid rgba(26, 26, 26, 0.08)',
                  }}
                >
                  <Typography sx={{ fontSize: '0.82rem', fontWeight: 600, color: '#1A1A1A' }}>
                    {row.label}
                  </Typography>
                  <Typography sx={{ fontSize: '0.86rem', color: '#4F4B46', lineHeight: 1.55 }}>
                    {row.value}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Container>
      </Box>

      {/* Verified Bhopal Hub Directory Preview (Strictly Anonymized) */}
      <Box sx={{ py: { xs: 7, md: 9 } }}>
        <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              justifyContent: 'space-between',
              alignItems: { xs: 'flex-start', sm: 'flex-end' },
              gap: 2,
              mb: 4,
            }}
          >
            <Box>
              <Typography
                sx={{
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  color: '#8C4852',
                  mb: 1,
                }}
              >
                Anonymized Directory
              </Typography>
              <Typography
                component="h2"
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: { xs: '2rem', md: '2.4rem' },
                  fontWeight: 600,
                  color: '#1A1A1A',
                }}
              >
                Verified Bhopal Hub Directory Preview
              </Typography>
            </Box>
            <Typography sx={{ fontSize: '0.82rem', color: '#5D5852', maxWidth: 360 }}>
              Exact shop names, owner identities, and phone numbers remain hidden until NDA or pilot approval.
            </Typography>
          </Box>

          {loadingDirectory ? (
            <Box sx={{ py: 5, display: 'flex', justifyContent: 'center' }}>
              <CircularProgress size={26} sx={{ color: '#8C4852' }} />
            </Box>
          ) : hubPreviews.length === 0 ? (
            <Box
              sx={{
                p: 4,
                bgcolor: '#FFFFFF',
                border: '1px solid rgba(26, 26, 26, 0.08)',
                borderRadius: '8px',
                textAlign: 'center',
              }}
            >
              <Typography sx={{ fontSize: '0.9rem', color: '#5D5852' }}>
                Verified hub directory is currently syncing. Submit a pilot brief below to request the full sheet under NDA.
              </Typography>
            </Box>
          ) : (
            <Grid container spacing={2.5}>
              {hubPreviews.map((hub) => (
                <Grid item xs={12} sm={6} md={4} key={hub.id}>
                  <Box
                    sx={{
                      bgcolor: '#FFFFFF',
                      border: '1px solid rgba(26, 26, 26, 0.08)',
                      borderRadius: '8px',
                      p: 2.5,
                      height: '100%',
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                      <Typography
                        sx={{
                          fontSize: '0.88rem',
                          fontWeight: 700,
                          letterSpacing: '0.05em',
                          color: '#1A1A1A',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {hub.hubCode}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          color: hub.cameraReady ? '#2D5A3D' : '#6B655E',
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                        }}
                      >
                        {hub.cameraReady ? 'Camera Ready' : 'Scheduled Setup'}
                      </Typography>
                    </Box>
                    <Typography sx={{ fontSize: '0.95rem', fontWeight: 600, color: '#1A1A1A', mb: 0.4 }}>
                      {hub.locality}, Bhopal
                    </Typography>
                    <Typography sx={{ fontSize: '0.82rem', color: '#5D5852' }}>
                      {hub.tradeType}
                    </Typography>
                    <Divider sx={{ my: 1.75, borderColor: 'rgba(26, 26, 26, 0.07)' }} />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography sx={{ fontSize: '0.78rem', color: '#6A655E', fontVariantNumeric: 'tabular-nums' }}>
                        {hub.chairCount} {hub.chairCount === 1 ? 'chair' : 'chairs'}
                      </Typography>
                      <Typography sx={{ fontSize: '0.75rem', fontWeight: 600, color: '#8C4852', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {hub.stage === 'pilot_active' ? 'Pilot Active' : 'Verified Hub'}
                      </Typography>
                    </Box>
                  </Box>
                </Grid>
              ))}
            </Grid>
          )}
        </Container>
      </Box>

      {/* Direct Vendor & AI Buyer Contact / Pilot Brief Form */}
      <Box
        id="pilot-intake"
        sx={{
          bgcolor: '#FFFFFF',
          borderTop: '1px solid rgba(26, 26, 26, 0.08)',
          py: { xs: 7, md: 9 },
        }}
      >
        <Container maxWidth="md" sx={{ px: { xs: 2, md: 4 } }}>
          <Typography
            sx={{
              fontSize: '0.74rem',
              fontWeight: 600,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: '#8C4852',
              mb: 1,
            }}
          >
            Vendor &amp; AI Buyer Desk
          </Typography>
          <Typography
            component="h2"
            sx={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontSize: { xs: '2rem', md: '2.5rem' },
              fontWeight: 600,
              color: '#1A1A1A',
              mb: 1.5,
            }}
          >
            Submit a Pilot Brief
          </Typography>
          <Typography sx={{ fontSize: '0.94rem', color: '#534E48', lineHeight: 1.65, mb: 4 }}>
            Share your required hours, shop count, target trade, and timeline. Our Bhopal field operations desk replies with matched hub availability, sample QA specs, and commercial terms.
          </Typography>

          {referenceCode ? (
            <Box
              sx={{
                p: { xs: 3, md: 4 },
                borderRadius: '8px',
                border: '1px solid rgba(45, 90, 61, 0.28)',
                bgcolor: '#F5FAF6',
              }}
            >
              <Typography sx={{ fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#2D5A3D', mb: 1 }}>
                Pilot Brief Received
              </Typography>
              <Typography
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: '1.85rem',
                  fontWeight: 600,
                  color: '#1A1A1A',
                  mb: 1,
                }}
              >
                Reference ID: {referenceCode}
              </Typography>
              <Typography sx={{ fontSize: '0.9rem', color: '#3F4A41', lineHeight: 1.6, mb: 3 }}>
                Your vendor inquiry has been logged in our CRM. Keep this reference code handy when coordinating NDA review and Bhopal hub scheduling.
              </Typography>
              <Button
                variant="outlined"
                onClick={() => setReferenceCode(null)}
                sx={{
                  borderColor: '#1A1A1A',
                  color: '#1A1A1A',
                  textTransform: 'none',
                  fontWeight: 600,
                  borderRadius: '6px',
                }}
              >
                Submit Another Brief
              </Button>
            </Box>
          ) : (
            <Box
              component="form"
              onSubmit={handleSubmit}
              sx={{
                p: { xs: 2.5, md: 4 },
                border: '1px solid rgba(26, 26, 26, 0.1)',
                borderRadius: '8px',
                bgcolor: '#FAF8F5',
              }}
            >
              {submitError && (
                <Alert severity="error" sx={{ mb: 3 }}>
                  {submitError}
                </Alert>
              )}
              <Grid container spacing={2.5}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Company / Lab Name"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    required
                    fullWidth
                    size="small"
                    sx={{ bgcolor: '#FFFFFF' }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Contact Person"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    required
                    fullWidth
                    size="small"
                    sx={{ bgcolor: '#FFFFFF' }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Work Email"
                    type="email"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    required
                    fullWidth
                    size="small"
                    sx={{ bgcolor: '#FFFFFF' }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Phone / WhatsApp (Optional)"
                    value={phoneWhatsapp}
                    onChange={(e) => setPhoneWhatsapp(e.target.value)}
                    fullWidth
                    size="small"
                    placeholder="+91 98XXXXXXXX"
                    sx={{ bgcolor: '#FFFFFF' }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Project Type"
                    value={inquiryType}
                    onChange={(e) => setInquiryType(e.target.value as VendorInquiryType)}
                    required
                    fullWidth
                    size="small"
                    sx={{ bgcolor: '#FFFFFF' }}
                  >
                    {VENDOR_INQUIRY_TYPES.map((t) => (
                      <MenuItem key={t} value={t}>
                        {t}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Target Trade"
                    value={targetTrade}
                    onChange={(e) => setTargetTrade(e.target.value as VendorTargetTrade)}
                    required
                    fullWidth
                    size="small"
                    sx={{ bgcolor: '#FFFFFF' }}
                  >
                    {VENDOR_TARGET_TRADES.map((trade) => (
                      <MenuItem key={trade} value={trade}>
                        {trade}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Target Volume (Hours or Shops)"
                    value={targetVolume}
                    onChange={(e) => setTargetVolume(e.target.value)}
                    required
                    fullWidth
                    size="small"
                    placeholder="e.g., 50 hours POV or 12 pilot salons"
                    sx={{ bgcolor: '#FFFFFF' }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Expected Timeline (Optional)"
                    value={expectedTimeline}
                    onChange={(e) => setExpectedTimeline(e.target.value)}
                    fullWidth
                    size="small"
                    placeholder="e.g., Start within 2 weeks"
                    sx={{ bgcolor: '#FFFFFF' }}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    label="Project Notes & Spec Requirements"
                    value={projectNotes}
                    onChange={(e) => setProjectNotes(e.target.value)}
                    multiline
                    rows={3}
                    fullWidth
                    size="small"
                    placeholder="Specify camera angle, task taxonomy, consent requirements, or workshop goals."
                    sx={{ bgcolor: '#FFFFFF' }}
                  />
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
                    {submitting ? 'Submitting Brief...' : 'Submit Pilot Brief'}
                  </Button>
                </Grid>
              </Grid>
            </Box>
          )}
        </Container>
      </Box>
    </AiHubShell>
  );
};
