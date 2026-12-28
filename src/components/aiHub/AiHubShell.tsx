import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Box, Container, Typography, Button, Divider } from '@mui/material';

interface AiHubShellProps {
  children: React.ReactNode;
  variant?: 'public' | 'ops';
  hideFooter?: boolean;
}

const NAV_LINKS = [
  { label: 'Overview', to: '/ai-hub' },
  { label: 'Join Network', to: '/ai-hub/join' },
  { label: 'DPDP Consent', to: '/ai-hub/consent' },
  { label: 'Admin Ops', to: '/admin/ai-hub' },
];

export const AiHubShell: React.FC<AiHubShellProps> = ({
  children,
  variant = 'public',
  hideFooter = false,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const handlePrimaryAction = () => {
    if (location.pathname === '/ai-hub') {
      const el = document.getElementById('pilot-intake');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    navigate('/ai-hub#pilot-intake');
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        overflowX: 'clip',
        bgcolor: variant === 'ops' ? '#F6F5F3' : '#FAF8F5',
        color: '#1F1F1F',
      }}
    >
      {/* Top Bar: 3 clean zones (wordmark, nav links, single primary action) */}
      <Box
        component="header"
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          bgcolor: variant === 'ops' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid rgba(26, 26, 26, 0.08)',
        }}
      >
        <Container maxWidth={variant === 'ops' ? false : 'lg'} sx={{ px: { xs: 1.5, sm: 2, md: 4 } }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: { xs: 1, sm: 2, md: 4 },
              height: { xs: 58, md: 68 },
            }}
          >
            {/* Zone 1: Single-line Wordmark */}
            <Typography
              component={Link}
              to="/"
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: { xs: '1.05rem', sm: '1.25rem', md: '1.45rem' },
                fontWeight: 700,
                letterSpacing: { xs: '0.03em', sm: '0.06em' },
                color: '#1A1A1A',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                flexShrink: 1,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Mariyam Maquillage
            </Typography>

            {/* Zone 2: Concise single-line nav links */}
            <Box
              component="nav"
              aria-label="AI Hub navigation"
              sx={{
                display: { xs: 'none', md: 'flex' },
                alignItems: 'center',
                gap: 4,
              }}
            >
              {NAV_LINKS.map((item) => {
                const active = location.pathname === item.to;
                return (
                  <Typography
                    key={item.to}
                    component={Link}
                    to={item.to}
                    sx={{
                      fontSize: '0.84rem',
                      fontWeight: active ? 600 : 500,
                      color: active ? '#1A1A1A' : '#636363',
                      textDecoration: 'none',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      borderBottom: active ? '1.5px solid #8C4852' : '1.5px solid transparent',
                      py: 0.5,
                      transition: 'color 0.15s ease, border-color 0.15s ease',
                      '&:hover': {
                        color: '#1A1A1A',
                      },
                    }}
                  >
                    {item.label}
                  </Typography>
                );
              })}
            </Box>

            {/* Zone 3: Single Primary Action */}
            <Box sx={{ flexShrink: 0 }}>
              <Button
                variant="contained"
                onClick={handlePrimaryAction}
                sx={{
                  bgcolor: '#1A1A1A',
                  backgroundImage: 'none',
                  color: '#FFFFFF',
                  fontSize: { xs: '0.72rem', sm: '0.78rem' },
                  fontWeight: 600,
                  letterSpacing: '0.03em',
                  textTransform: 'none',
                  px: { xs: 1.5, sm: 2, md: 2.6 },
                  py: { xs: 0.75, sm: 1 },
                  borderRadius: '6px',
                  whiteSpace: 'nowrap',
                  minHeight: { xs: 36, sm: 40 },
                  '&:hover': {
                    bgcolor: '#333333',
                    backgroundImage: 'none',
                    boxShadow: 'none',
                  },
                }}
              >
                Request Pilot
              </Button>
            </Box>
          </Box>
        </Container>
      </Box>

      {/* Mobile inline link row (compact, single-line scrollable) */}
      <Box
        sx={{
          display: { xs: 'flex', md: 'none' },
          gap: { xs: 1.3, sm: 2.5 },
          px: { xs: 1.25, sm: 2 },
          py: 1.1,
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid rgba(26, 26, 26, 0.06)',
          overflowX: 'auto',
          justifyContent: { xs: 'space-between', sm: 'center' },
        }}
      >
        {NAV_LINKS.map((item) => {
          const active = location.pathname === item.to;
          return (
            <Typography
              key={item.to}
              component={Link}
              to={item.to}
              sx={{
                fontSize: { xs: '0.72rem', sm: '0.8rem' },
                fontWeight: active ? 600 : 500,
                color: active ? '#8C4852' : '#555555',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {item.label}
            </Typography>
          );
        })}
      </Box>

      <Box component="main" sx={{ flex: 1 }}>
        {children}
      </Box>

      {!hideFooter && (
        <Box
          component="footer"
          sx={{
            bgcolor: '#161616',
            color: '#D8D4CE',
            py: 5,
            mt: 'auto',
          }}
        >
          <Container maxWidth="lg" sx={{ px: { xs: 2, md: 4 } }}>
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: { xs: 'flex-start', sm: 'center' },
                gap: 3,
              }}
            >
              <Box>
                <Typography
                  sx={{
                    fontFamily: '"Cormorant Garamond", Georgia, serif',
                    fontSize: '1.35rem',
                    fontWeight: 600,
                    color: '#FFFFFF',
                    letterSpacing: '0.05em',
                  }}
                >
                  Mariyam Maquillage Field Operations
                </Typography>
                <Typography sx={{ fontSize: '0.82rem', color: '#9F9A93', mt: 0.5 }}>
                  Bhopal, Madhya Pradesh. Isolated B2B partner portal.
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                <Typography component={Link} to="/" sx={{ fontSize: '0.82rem', color: '#C9C4BC', textDecoration: 'none', '&:hover': { color: '#FFFFFF' } }}>
                  Consumer Storefront
                </Typography>
                <Typography component={Link} to="/ai-hub" sx={{ fontSize: '0.82rem', color: '#C9C4BC', textDecoration: 'none', '&:hover': { color: '#FFFFFF' } }}>
                  AI Hub Overview
                </Typography>
                <Typography component={Link} to="/ai-hub/join" sx={{ fontSize: '0.82rem', color: '#C9C4BC', textDecoration: 'none', '&:hover': { color: '#FFFFFF' } }}>
                  Register Shop
                </Typography>
                <Typography component={Link} to="/ai-hub/consent" sx={{ fontSize: '0.82rem', color: '#C9C4BC', textDecoration: 'none', '&:hover': { color: '#FFFFFF' } }}>
                  DPDP Consent
                </Typography>
                <Typography component={Link} to="/admin/ai-hub" sx={{ fontSize: '0.82rem', color: '#C9C4BC', textDecoration: 'none', '&:hover': { color: '#FFFFFF' } }}>
                  Admin Tracker
                </Typography>
              </Box>
            </Box>
            <Divider sx={{ my: 3, borderColor: 'rgba(255,255,255,0.08)' }} />
            <Typography sx={{ fontSize: '0.76rem', color: '#8A857E' }}>
              © {new Date().getFullYear()} Mariyam Maquillage. Notice version v1.0-DPDP. Contact details are never exposed on public endpoints.
            </Typography>
          </Container>
        </Box>
      )}
    </Box>
  );
};
