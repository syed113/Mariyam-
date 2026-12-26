import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Box, Container, Typography, Button, Paper, Breadcrumbs } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { LiliumCatalogViewer } from '../components/product/LiliumCatalogModal';

export const LiliumCatalogPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const pageParam = Number(searchParams.get('page') || 1);
  const initialPage = Number.isFinite(pageParam) && pageParam >= 1 && pageParam <= 40 ? pageParam : 1;

  return (
    <Box sx={{ py: { xs: 4, md: 6 }, bgcolor: '#FAF8F5', minHeight: '85vh' }}>
      <Container maxWidth="xl">
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
          <Breadcrumbs separator={<NavigateNextIcon fontSize="small" sx={{ color: '#aaa' }} />}>
            <Link to="/" style={{ textDecoration: 'none', color: '#666', fontSize: '0.85rem' }}>
              Home
            </Link>
            <Link to="/lilium" style={{ textDecoration: 'none', color: '#666', fontSize: '0.85rem' }}>
              Lilium Collection
            </Link>
            <Typography sx={{ color: '#1a1a1a', fontWeight: 600, fontSize: '0.85rem' }}>
              40-Page Catalogue
            </Typography>
          </Breadcrumbs>

          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <Button
              component={Link}
              to="/lilium"
              size="small"
              variant="contained"
              startIcon={<StorefrontOutlinedIcon />}
              sx={{ bgcolor: '#1A1A1A', fontWeight: 700, '&:hover': { bgcolor: '#333333' } }}
            >
              Shop Lilium Products
            </Button>
            <Button
              component={Link}
              to="/shop"
              size="small"
              variant="outlined"
              startIcon={<ArrowBackIcon />}
            >
              All Collections
            </Button>
          </Box>
        </Box>

        <Paper
          elevation={0}
          sx={{
            borderRadius: 3,
            overflow: 'hidden',
            border: '1px solid rgba(183, 110, 121, 0.2)',
          }}
        >
          <LiliumCatalogViewer initialPage={initialPage} embedded />
        </Paper>
      </Container>
    </Box>
  );
};
