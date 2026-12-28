import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  IconButton,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Box,
  Container,
  Badge,
  InputBase,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import FavoriteBorderOutlinedIcon from '@mui/icons-material/FavoriteBorderOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { useStore } from '../context/StoreContext';

const navItems = [
  { label: 'Shop All', path: '/shop' },
  { label: 'Lilium', path: '/lilium' },
  { label: 'Makeup', path: '/shop?cat=Makeup' },
  { label: 'Skincare', path: '/shop?cat=Skincare' },
  { label: 'Bridal Studio', path: '/bridal-studio' },
  { label: 'Gifting', path: '/gifting' },
  { label: 'AI Matcher', path: '/quiz', highlight: true },
  { label: 'Routine', path: '/routine-builder' },
  { label: 'AI Hub', path: '/ai-hub' },
  { label: 'Admin', path: '/admin' },
];

export const Navbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const { cartCount, wishlist, setIsCartOpen, setIsAdvisorOpen, user } = useStore();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/shop?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
    }
  };

  return (
    <>
      {/* Top Luxury Announcement Bar */}
      <Box
        sx={{
          bgcolor: '#161616',
          color: '#FAF8F5',
          py: { xs: 0.75, sm: 0.85 },
          px: { xs: 1.5, sm: 2 },
          textAlign: 'center',
          fontSize: { xs: '0.64rem', sm: '0.72rem', md: '0.76rem' },
          fontWeight: 600,
          letterSpacing: { xs: '0.05em', sm: '0.1em' },
          lineHeight: 1.4,
          borderBottom: '1px solid rgba(212, 163, 115, 0.25)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          columnGap: { xs: 1, sm: 1.5 },
          rowGap: 0.25,
        }}
      >
        <span>COMPLIMENTARY EXPRESS SHIPPING OVER ₹999</span>
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, color: '#D4A373' }}>·</Box>
        <span style={{ color: '#D4A373' }}>USE CODE <strong>LUXE20</strong> FOR 20% OFF</span>
        <Box
          component="button"
          onClick={() => setIsAdvisorOpen(true)}
          sx={{
            display: { xs: 'none', lg: 'inline-flex' },
            alignItems: 'center',
            gap: 0.5,
            ml: 1,
            background: 'none',
            border: 'none',
            color: '#fff',
            cursor: 'pointer',
            fontSize: '0.72rem',
            textDecoration: 'underline',
            whiteSpace: 'nowrap',
            '&:hover': { color: '#D4A373' },
          }}
        >
          <AutoAwesomeIcon sx={{ fontSize: 13, color: '#D4A373' }} />
          Chat with Beauty Advisor
        </Box>
      </Box>

      {/* Main App Bar */}
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: '#ffffff',
          color: '#1a1a1a',
          borderBottom: '1px solid rgba(183, 110, 121, 0.16)',
        }}
      >
        <Container maxWidth="xl" sx={{ px: { xs: 1, sm: 2, lg: 2.5, xl: 3 } }}>
          <Toolbar
            disableGutters
            sx={{
              justifyContent: 'space-between',
              minHeight: { xs: 58, sm: 68, lg: 76 },
              gap: { xs: 0.5, sm: 1, lg: 1.5 },
            }}
          >
            {/* Mobile & Tablet Menu Icon */}
            <Box sx={{ display: { xs: 'flex', lg: 'none' }, flexShrink: 0 }}>
              <IconButton onClick={() => setMobileOpen(true)} sx={{ color: '#1a1a1a', p: { xs: 0.75, sm: 1 } }} aria-label="Open menu">
                <MenuIcon />
              </IconButton>
            </Box>

            {/* Zone 1: Brand Wordmark */}
            <Box
              component={Link}
              to="/"
              sx={{
                textDecoration: 'none',
                color: 'inherit',
                display: 'flex',
                alignItems: 'center',
                gap: { xs: 0.6, sm: 0.85 },
                minWidth: 0,
                flexShrink: { xs: 1, lg: 0 },
              }}
            >
              <AutoAwesomeIcon sx={{ color: '#B76E79', fontSize: { xs: 16, sm: 20, lg: 20, xl: 22 }, flexShrink: 0 }} />
              <Typography
                variant="h5"
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  letterSpacing: { xs: '0.05em', sm: '0.1em', lg: '0.06em', xl: '0.12em' },
                  fontWeight: 700,
                  fontSize: { xs: '0.96rem', sm: '1.28rem', lg: '1.22rem', xl: '1.5rem' },
                  color: '#1a1a1a',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                Mariyam <span style={{ color: '#B76E79', fontStyle: 'italic', fontWeight: 300 }}>Maquillage</span>
              </Typography>
            </Box>

            {/* Zone 2: Navigation Links (Desktop >= 1200px) */}
            <Box sx={{ display: { xs: 'none', lg: 'flex' }, alignItems: 'center', gap: { lg: 0.15, xl: 0.6 }, minWidth: 0 }}>
              {navItems.map((item) => {
                const [itemPath, itemQuery] = item.path.split('?');
                const isActive = itemQuery
                  ? location.pathname === itemPath && location.search.includes(itemQuery)
                  : location.pathname === itemPath && (!location.search || itemPath !== '/shop');
                return (
                  <Button
                    key={item.label}
                    component={Link}
                    to={item.path}
                    sx={{
                      color: isActive ? '#B76E79' : '#2c2c2c',
                      fontWeight: isActive ? 700 : 500,
                      fontSize: { lg: '0.69rem', xl: '0.78rem' },
                      letterSpacing: { lg: '0.02em', xl: '0.03em' },
                      minWidth: 0,
                      px: { lg: 0.72, xl: 1.05 },
                      py: 0.75,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      position: 'relative',
                      ...(item.highlight && {
                        color: '#8C4852',
                        fontWeight: 700,
                      }),
                      '&:hover': {
                        color: '#B76E79',
                        bgcolor: 'transparent',
                      },
                    }}
                  >
                    {item.highlight && <AutoAwesomeIcon sx={{ fontSize: 12, mr: 0.35, color: '#D4A373' }} />}
                    {item.label}
                  </Button>
                );
              })}
            </Box>

            {/* Zone 3: Actions (Search, Wishlist, Account, Cart) */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.25, sm: 0.75, lg: 0.35, xl: 1 }, flexShrink: 0 }}>
              {/* Desktop Search expander */}
              {searchOpen ? (
                <Box
                  component="form"
                  onSubmit={handleSearchSubmit}
                  sx={{
                    display: { xs: 'none', lg: 'flex' },
                    alignItems: 'center',
                    bgcolor: '#FAF8F5',
                    borderRadius: 2,
                    px: 1.2,
                    py: 0.3,
                    border: '1px solid #B76E79',
                  }}
                >
                  <InputBase
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoFocus
                    sx={{ fontSize: '0.8rem', width: 135 }}
                  />
                  <IconButton type="submit" size="small" aria-label="Submit search">
                    <SearchIcon sx={{ fontSize: 17, color: '#B76E79' }} />
                  </IconButton>
                  <IconButton size="small" onClick={() => setSearchOpen(false)} aria-label="Close search">
                    <CloseIcon sx={{ fontSize: 15, color: '#888' }} />
                  </IconButton>
                </Box>
              ) : (
                <IconButton onClick={() => setSearchOpen(true)} sx={{ color: '#2c2c2c', p: { xs: 0.75, sm: 0.9, lg: 0.7 } }} aria-label="Search">
                  <SearchIcon sx={{ fontSize: { xs: 21, sm: 22 } }} />
                </IconButton>
              )}

              {/* Mobile toggle when search is open */}
              {searchOpen && (
                <IconButton onClick={() => setSearchOpen(false)} sx={{ display: { xs: 'inline-flex', lg: 'none' }, color: '#2c2c2c', p: 0.75 }} aria-label="Close search">
                  <CloseIcon sx={{ fontSize: 21 }} />
                </IconButton>
              )}

              {/* Wishlist (hidden on tiny <600px phones; available in Account & Drawer) */}
              <IconButton
                component={Link}
                to="/account?tab=wishlist"
                sx={{ display: { xs: 'none', sm: 'inline-flex' }, color: '#2c2c2c', p: { sm: 0.9, lg: 0.7 } }}
                aria-label="Wishlist"
              >
                <Badge badgeContent={wishlist.length} color="primary" sx={{ '& .MuiBadge-badge': { bgcolor: '#B76E79' } }}>
                  <FavoriteBorderOutlinedIcon sx={{ fontSize: 21 }} />
                </Badge>
              </IconButton>

              {/* Account (hidden on tiny <600px phones; available in Bottom Nav & Drawer) */}
              <IconButton
                component={Link}
                to="/account"
                sx={{ display: { xs: 'none', sm: 'inline-flex' }, color: '#2c2c2c', p: { sm: 0.9, lg: 0.7 } }}
                aria-label="Account"
                title={user ? `Signed in as ${user.name}` : 'My Account'}
              >
                <PersonOutlineOutlinedIcon sx={{ fontSize: 22 }} />
              </IconButton>

              {/* Cart Drawer Button */}
              <IconButton
                onClick={() => setIsCartOpen(true)}
                sx={{
                  bgcolor: 'rgba(183, 110, 121, 0.1)',
                  color: '#8C4852',
                  p: { xs: 0.75, sm: 0.9, lg: 0.75 },
                  '&:hover': { bgcolor: 'rgba(183, 110, 121, 0.2)' },
                }}
                aria-label="Shopping Bag"
              >
                <Badge badgeContent={cartCount} color="error" sx={{ '& .MuiBadge-badge': { bgcolor: '#E91E63' } }}>
                  <ShoppingBagOutlinedIcon sx={{ fontSize: { xs: 20, sm: 21 } }} />
                </Badge>
              </IconButton>
            </Box>
          </Toolbar>

          {/* Mobile & Tablet Search Row (prevents toolbar overflow) */}
          {searchOpen && (
            <Box
              component="form"
              onSubmit={handleSearchSubmit}
              sx={{
                display: { xs: 'flex', lg: 'none' },
                alignItems: 'center',
                bgcolor: '#FAF8F5',
                borderRadius: 2,
                px: 1.5,
                py: 0.5,
                mb: 1.25,
                border: '1px solid #B76E79',
              }}
            >
              <InputBase
                placeholder="Search lipstick, serum, shade..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
                sx={{ fontSize: '0.88rem', flex: 1 }}
              />
              <IconButton type="submit" size="small" aria-label="Submit search">
                <SearchIcon sx={{ fontSize: 19, color: '#B76E79' }} />
              </IconButton>
            </Box>
          )}
        </Container>
      </AppBar>

      {/* Mobile Drawer */}
      <Drawer
        anchor="left"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        PaperProps={{ sx: { width: 300, maxWidth: '85vw', bgcolor: '#FAF8F5', p: 3 } }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box>
            <Typography variant="h6" sx={{ color: '#1a1a1a', fontWeight: 700, letterSpacing: '0.1em' }}>
              Mariyam
            </Typography>
            <Typography variant="caption" sx={{ color: '#B76E79', letterSpacing: '0.2em' }}>
              MAQUILLAGE
            </Typography>
          </Box>
          <IconButton onClick={() => setMobileOpen(false)}>
            <CloseIcon />
          </IconButton>
        </Box>

        <List>
          {navItems.map((item) => (
            <ListItem key={item.label} disablePadding sx={{ mb: 1 }}>
              <ListItemButton
                component={Link}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                sx={{
                  borderRadius: 2,
                  bgcolor: location.pathname === item.path ? 'rgba(183, 110, 121, 0.12)' : 'transparent',
                  color: location.pathname === item.path ? '#B76E79' : '#333',
                }}
              >
                <ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: 600 }} />
              </ListItemButton>
            </ListItem>
          ))}
          <ListItem disablePadding sx={{ mt: 1 }}>
            <ListItemButton
              component={Link}
              to="/beauty-personal-care"
              onClick={() => setMobileOpen(false)}
              sx={{
                borderRadius: 2,
                border: '1px solid rgba(183,110,121,0.2)',
                bgcolor: location.pathname.startsWith('/beauty-personal-care') ? 'rgba(183, 110, 121, 0.12)' : 'transparent',
              }}
            >
              <ListItemText primary="Beauty & Personal Care (50)" primaryTypographyProps={{ fontWeight: 600 }} />
            </ListItemButton>
          </ListItem>
          <ListItem disablePadding sx={{ mt: 1 }}>
            <ListItemButton
              component={Link}
              to="/ai-hub/join"
              onClick={() => setMobileOpen(false)}
              sx={{ borderRadius: 2, border: '1px solid rgba(183,110,121,0.2)' }}
            >
              <ListItemText primary="Join AI Hub Network" primaryTypographyProps={{ fontWeight: 600 }} />
            </ListItemButton>
          </ListItem>
          <ListItem disablePadding sx={{ mt: 1 }}>
            <ListItemButton
              component={Link}
              to="/account"
              onClick={() => setMobileOpen(false)}
              sx={{ borderRadius: 2, border: '1px solid rgba(183,110,121,0.2)' }}
            >
              <PersonOutlineOutlinedIcon sx={{ mr: 1, color: '#B76E79' }} />
              <ListItemText primary="My Account / Orders" primaryTypographyProps={{ fontWeight: 600 }} />
            </ListItemButton>
          </ListItem>
        </List>

        <Box sx={{ mt: 4 }}>
          <Button
            variant="contained"
            fullWidth
            onClick={() => {
              setMobileOpen(false);
              setIsAdvisorOpen(true);
            }}
            startIcon={<AutoAwesomeIcon />}
            sx={{ py: 1.4, borderRadius: 2, fontWeight: 700 }}
          >
            Chat with Beauty Advisor
          </Button>
        </Box>
      </Drawer>
    </>
  );
};
