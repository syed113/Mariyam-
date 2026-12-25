import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Grid,
  TextField,
  MenuItem,
  Button,
  RadioGroup,
  FormControlLabel,
  Radio,
  FormControl,
  FormLabel,
  Alert,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import { AiHubShell } from '../components/aiHub/AiHubShell';
import { postJoinNetwork } from '../services/aiHubClient';
import {
  BHOPAL_LOCALITIES,
  TRADE_TYPES,
  HubTradeType,
  HubOpportunity,
} from '../types/aiHub';

export const AiHubJoinPage: React.FC = () => {
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [locality, setLocality] = useState<string>('Shahjahanabad');
  const [tradeType, setTradeType] = useState<HubTradeType>('Barber');
  const [chairCount, setChairCount] = useState<string>('3');
  const [smartphoneWifi, setSmartphoneWifi] = useState<'yes' | 'no'>('yes');
  const [preferredOpportunity, setPreferredOpportunity] = useState<HubOpportunity>('both');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<{ hubCode: string; shopName: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const parsedChairs = parseInt(chairCount, 10);
      const res = await postJoinNetwork({
        shopName,
        ownerName,
        phone,
        locality,
        tradeType,
        chairCount: Number.isNaN(parsedChairs) ? 0 : parsedChairs,
        smartphoneWifiAvailable: smartphoneWifi === 'yes',
        preferredOpportunity,
      });
      setSubmitted({ hubCode: res.hubCode, shopName: res.shopName });
      setShopName('');
      setOwnerName('');
      setPhone('');
      setChairCount('3');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register your shop.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AiHubShell variant="public">
      <Container maxWidth="md" sx={{ px: { xs: 2, md: 4 }, py: { xs: 5, md: 8 } }}>
        <Box sx={{ mb: 4.5 }}>
          <Typography sx={{ fontSize: '0.8rem', fontWeight: 600, color: '#8C4852', mb: 1 }}>
            Bhopal Partner Onboarding
          </Typography>
          <Typography
            variant="h1"
            sx={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontSize: 'clamp(2.1rem, 3.8vw, 3.1rem)',
              fontWeight: 600,
              color: '#1A1A1A',
              lineHeight: 1.12,
              mb: 1.5,
            }}
          >
            Join the Bhopal beauty hub pipeline
          </Typography>
          <Typography sx={{ fontSize: '0.96rem', color: '#55504B', lineHeight: 1.65, maxWidth: 620 }}>
            Register your barbershop, salon, makeup studio, or spa to participate in paid POV recording pilots, virtual try-on demos, and practical AI workshops. New registrations enter the pipeline for a short site check.
          </Typography>
        </Box>

        <Box
          sx={{
            bgcolor: '#FFFFFF',
            border: '1px solid rgba(26, 26, 26, 0.1)',
            borderRadius: '10px',
            p: { xs: 3, md: 4.5 },
          }}
        >
          {submitted ? (
            <Box sx={{ py: 2 }}>
              <CheckCircleOutlineIcon sx={{ fontSize: 40, color: '#16A34A', mb: 1.5 }} />
              <Typography
                variant="h3"
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontSize: '1.9rem',
                  fontWeight: 600,
                  mb: 1,
                }}
              >
                Registration received
              </Typography>
              <Typography sx={{ fontSize: '0.94rem', color: '#4E4A46', lineHeight: 1.7, mb: 2 }}>
                <strong>{submitted.shopName}</strong> has been added to the Bhopal hub pipeline with ID{' '}
                <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 700, color: '#1A1A1A' }}>
                  {submitted.hubCode}
                </Box>
                . Our local coordinator will contact you to schedule a chair and lighting check.
              </Typography>
              <Typography sx={{ fontSize: '0.84rem', color: '#6E6862', mb: 3 }}>
                Status: Pipeline (phone number is kept private inside our protected operations dashboard).
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                <Button
                  variant="contained"
                  onClick={() => setSubmitted(null)}
                  sx={{
                    bgcolor: '#1A1A1A',
                    backgroundImage: 'none',
                    color: '#FFFFFF',
                    textTransform: 'none',
                    fontWeight: 600,
                    '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                  }}
                >
                  Register Another Shop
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
                  }}
                >
                  Back to AI Hub
                </Button>
              </Box>
            </Box>
          ) : (
            <Box component="form" onSubmit={handleSubmit} noValidate>
              <Grid container spacing={2.5}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Shop Name"
                    fullWidth
                    required
                    size="small"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="e.g., Classic Hair Studio"
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Owner or Lead Name"
                    fullWidth
                    required
                    size="small"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Full name"
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Phone Number"
                    fullWidth
                    required
                    size="small"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98260 00000"
                    helperText="Used only by our Bhopal coordinator."
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Bhopal Locality"
                    fullWidth
                    required
                    size="small"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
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
                    label="Trade Type"
                    fullWidth
                    required
                    size="small"
                    value={tradeType}
                    onChange={(e) => setTradeType(e.target.value as HubTradeType)}
                  >
                    {TRADE_TYPES.map((t) => (
                      <MenuItem key={t} value={t}>
                        {t}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    label="Number of Chairs"
                    fullWidth
                    required
                    size="small"
                    type="number"
                    inputProps={{ min: 1, max: 200 }}
                    value={chairCount}
                    onChange={(e) => setChairCount(e.target.value)}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl component="fieldset">
                    <FormLabel sx={{ fontSize: '0.82rem', fontWeight: 600, color: '#33302D', mb: 0.5 }}>
                      Smartphone and Wi-Fi Available?
                    </FormLabel>
                    <RadioGroup
                      row
                      value={smartphoneWifi}
                      onChange={(e) => setSmartphoneWifi(e.target.value as 'yes' | 'no')}
                    >
                      <FormControlLabel value="yes" control={<Radio size="small" />} label="Yes" />
                      <FormControlLabel value="no" control={<Radio size="small" />} label="No" />
                    </RadioGroup>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Preferred Opportunity"
                    fullWidth
                    required
                    size="small"
                    value={preferredOpportunity}
                    onChange={(e) => setPreferredOpportunity(e.target.value as HubOpportunity)}
                  >
                    <MenuItem value="pov_recording">Earn via AI POV Recording</MenuItem>
                    <MenuItem value="ai_training">AI Salon Training</MenuItem>
                    <MenuItem value="both">Both</MenuItem>
                  </TextField>
                </Grid>

                {error && (
                  <Grid item xs={12}>
                    <Alert severity="error">{error}</Alert>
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
                      fontSize: '0.92rem',
                      py: 1.35,
                      borderRadius: '6px',
                      '&:hover': { bgcolor: '#333333', backgroundImage: 'none', boxShadow: 'none' },
                    }}
                  >
                    {submitting ? 'Registering Shop...' : 'Submit Shop Registration'}
                  </Button>
                </Grid>
              </Grid>
            </Box>
          )}
        </Box>
      </Container>
    </AiHubShell>
  );
};
