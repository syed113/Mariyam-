import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Container,
  FormControl,
  Grid,
  InputAdornment,
  InputLabel,
  MenuItem,
  Pagination,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ImageNotSupportedOutlinedIcon from '@mui/icons-material/ImageNotSupportedOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { BPC_SUBCATEGORIES } from '../data/beautyPersonalCareData';
import { Product } from '../types';
import { formatCurrency } from '../utils/format';

const PAGE_SIZE = 15;

type SortOption = 'sku' | 'price-asc' | 'price-desc' | 'newest';
type AvailabilityFilter = 'all' | 'in-stock' | 'has-image';
type PriceFilter = 'all' | 'under-300' | '300-700' | '700-1500' | 'above-1500';

export const BeautyPersonalCarePage: React.FC = () => {
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [brand, setBrand] = useState('All');
  const [subcategory, setSubcategory] = useState('All');
  const [priceRange, setPriceRange] = useState<PriceFilter>('all');
  const [availability, setAvailability] = useState<AvailabilityFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('sku');
  const [page, setPage] = useState(1);
  const [imgStage, setImgStage] = useState<Record<string, 'thumb' | 'full' | 'error'>>({});

  useEffect(() => {
    let active = true;
    fetch('/api/bpc-products')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (active) {
          setItems(Array.isArray(data) ? data : []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setItems([]);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const brands = useMemo(
    () => Array.from(new Set(items.map((p) => p.brand))).sort((a, b) => a.localeCompare(b)),
    [items]
  );

  const stats = useMemo(() => {
    const published = items.filter((p) => p.publishStatus === 'Published' && p.isPublished).length;
    const inStock = items.filter((p) => p.inStock && p.stockCount > 0).length;
    return { total: items.length, published, inStock };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((p) => {
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q) ||
        (p.searchKeywords || []).some((k) => k.toLowerCase().includes(q));

      const matchBrand = brand === 'All' || p.brand === brand;
      const matchSub = subcategory === 'All' || p.subcategory === subcategory;

      const price = p.b2cPrice ?? p.price;
      let matchPrice = true;
      if (priceRange === 'under-300') matchPrice = price < 300;
      else if (priceRange === '300-700') matchPrice = price >= 300 && price <= 700;
      else if (priceRange === '700-1500') matchPrice = price > 700 && price <= 1500;
      else if (priceRange === 'above-1500') matchPrice = price > 1500;

      let matchAvail = true;
      if (availability === 'in-stock') matchAvail = Boolean(p.inStock && p.stockCount > 0);
      else if (availability === 'has-image') matchAvail = p.images.length > 0;

      return matchSearch && matchBrand && matchSub && matchPrice && matchAvail;
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => (a.b2cPrice ?? a.price) - (b.b2cPrice ?? b.price));
    else if (sortBy === 'price-desc') sorted.sort((a, b) => (b.b2cPrice ?? b.price) - (a.b2cPrice ?? a.price));
    else if (sortBy === 'newest') sorted.sort((a, b) => b.sku.localeCompare(a.sku));
    else sorted.sort((a, b) => a.sku.localeCompare(b.sku));

    return sorted;
  }, [items, search, brand, subcategory, priceRange, availability, sortBy]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const resetFilters = () => {
    setSearch('');
    setBrand('All');
    setSubcategory('All');
    setPriceRange('all');
    setAvailability('all');
    setSortBy('sku');
    setPage(1);
  };

  return (
    <Box sx={{ bgcolor: '#FAF8F5', minHeight: '100vh', py: { xs: 4, md: 6 } }}>
      <Container maxWidth="xl">
        {/* Collection Header */}
        <Box sx={{ mb: 4 }}>
          <Typography
            variant="overline"
            sx={{ color: '#B76E79', fontWeight: 700, letterSpacing: '0.18em' }}
          >
            SEPARATE COLLECTION • VERIFIED RATE SHEET
          </Typography>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              justifyContent: 'space-between',
              alignItems: { xs: 'flex-start', md: 'flex-end' },
              gap: 2,
              mt: 0.5,
            }}
          >
            <Box>
              <Typography
                variant="h3"
                sx={{
                  fontFamily: '"Cormorant Garamond", Georgia, serif',
                  fontWeight: 700,
                  color: '#161616',
                  fontSize: { xs: '2rem', md: '2.75rem' },
                }}
              >
                Beauty &amp; Personal Care
              </Typography>
              <Typography variant="body1" sx={{ color: '#555', maxWidth: 680, mt: 0.5 }}>
                Curated cosmetics and skincare essentials kept separate from our signature gifting catalogue. Only verified, in-stock products with approved imagery are published for checkout.
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip label={`${stats.total} Live`} size="small" sx={{ bgcolor: '#161616', color: '#FAF8F5', fontWeight: 600 }} />
              <Chip label={`${stats.inStock} In Stock`} size="small" color="success" variant="outlined" />
            </Stack>
          </Box>
        </Box>

        {/* Verification / Draft Notice */}
        <Alert
          severity="info"
          icon={<VerifiedUserOutlinedIcon />}
          sx={{
            mb: 4,
            borderRadius: 2,
            border: '1px solid rgba(46, 125, 50, 0.25)',
            bgcolor: '#fff',
            flexWrap: { xs: 'wrap', sm: 'nowrap' },
            '& .MuiAlert-action': {
              width: { xs: '100%', sm: 'auto' },
              pl: { xs: 0, sm: 2 },
              pt: { xs: 1, sm: 0.5 },
              mr: 0,
            },
          }}
          action={
            <Button component={Link} to="/admin" size="small" variant="outlined" sx={{ color: '#8C4852', borderColor: '#8C4852', whiteSpace: 'nowrap' }}>
              Review in Admin
            </Button>
          }
        >
          <strong>Verified Collection:</strong> Only published, customer-ready items with confirmed MRP, stock, and approved supplier images appear publicly. Draft SKUs and wholesale trade rates remain protected inside Admin Review.
        </Alert>

        {/* Subcategory Quick Chips */}
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 3 }}>
          <Chip
            label="All Categories"
            onClick={() => {
              setSubcategory('All');
              setPage(1);
            }}
            sx={{
              bgcolor: subcategory === 'All' ? '#161616' : '#fff',
              color: subcategory === 'All' ? '#fff' : '#333',
              border: '1px solid rgba(0,0,0,0.12)',
              fontWeight: 600,
            }}
          />
          {BPC_SUBCATEGORIES.map((sub) => {
            const count = items.filter((p) => p.subcategory === sub).length;
            if (count === 0) return null;
            return (
              <Chip
                key={sub}
                label={`${sub} (${count})`}
                onClick={() => {
                  setSubcategory(sub);
                  setPage(1);
                }}
                sx={{
                  bgcolor: subcategory === sub ? '#B76E79' : '#fff',
                  color: subcategory === sub ? '#fff' : '#333',
                  border: '1px solid rgba(183,110,121,0.28)',
                  fontWeight: 500,
                }}
              />
            );
          })}
        </Box>

        {/* Search & Filter Controls */}
        <Box
          sx={{
            bgcolor: '#fff',
            p: 2.5,
            borderRadius: 2,
            border: '1px solid rgba(0,0,0,0.08)',
            mb: 4,
          }}
        >
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                size="small"
                placeholder="Search brand, product, SKU..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" sx={{ color: '#888' }} />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>
            <Grid item xs={6} sm={3} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Brand</InputLabel>
                <Select
                  label="Brand"
                  value={brand}
                  onChange={(e) => {
                    setBrand(e.target.value);
                    setPage(1);
                  }}
                >
                  <MenuItem value="All">All Brands</MenuItem>
                  {brands.map((b) => (
                    <MenuItem key={b} value={b}>
                      {b}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={3} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Price (B2C)</InputLabel>
                <Select
                  label="Price (B2C)"
                  value={priceRange}
                  onChange={(e) => {
                    setPriceRange(e.target.value as PriceFilter);
                    setPage(1);
                  }}
                >
                  <MenuItem value="all">All Prices</MenuItem>
                  <MenuItem value="under-300">Under ₹300</MenuItem>
                  <MenuItem value="300-700">₹300 – ₹700</MenuItem>
                  <MenuItem value="700-1500">₹700 – ₹1,500</MenuItem>
                  <MenuItem value="above-1500">Above ₹1,500</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={3} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Status</InputLabel>
                <Select
                  label="Status"
                  value={availability}
                  onChange={(e) => {
                    setAvailability(e.target.value as AvailabilityFilter);
                    setPage(1);
                  }}
                >
                  <MenuItem value="all">All Live Items</MenuItem>
                  <MenuItem value="in-stock">In Stock Only</MenuItem>
                  <MenuItem value="has-image">Has Image</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={3} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Sort By</InputLabel>
                <Select
                  label="Sort By"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                >
                  <MenuItem value="sku">SKU (001–050)</MenuItem>
                  <MenuItem value="price-asc">Price: Low to High</MenuItem>
                  <MenuItem value="price-desc">Price: High to Low</MenuItem>
                  <MenuItem value="newest">Newest (SKU Desc)</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={1}>
              <Button fullWidth size="small" variant="text" onClick={resetFilters} sx={{ color: '#8C4852', fontWeight: 600 }}>
                Reset
              </Button>
            </Grid>
          </Grid>
        </Box>

        {/* Results summary */}
        <Typography variant="body2" sx={{ color: '#666', mb: 2.5 }}>
          Showing <strong>{paginated.length}</strong> of <strong>{filtered.length}</strong> products
          {subcategory !== 'All' ? ` in ${subcategory}` : ''}
          {brand !== 'All' ? ` · ${brand}` : ''}
        </Typography>

        {/* Product Grid */}
        {loading ? (
          <Box sx={{ bgcolor: '#fff', p: 6, textAlign: 'center', borderRadius: 2, border: '1px solid rgba(0,0,0,0.08)' }}>
            <Typography variant="body1" sx={{ color: '#666' }}>
              Loading Beauty &amp; Personal Care catalogue...
            </Typography>
          </Box>
        ) : items.length === 0 ? (
          <Box sx={{ bgcolor: '#fff', p: { xs: 4, sm: 6 }, textAlign: 'center', borderRadius: 2, border: '1px solid rgba(0,0,0,0.08)' }}>
            <VerifiedUserOutlinedIcon sx={{ fontSize: 44, color: '#B76E79', mb: 1.5 }} />
            <Typography variant="h5" sx={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 700, mb: 1 }}>
              Draft Collection Under Admin Review
            </Typography>
            <Typography variant="body2" sx={{ color: '#666', maxWidth: 520, mx: 'auto', mb: 2.5 }}>
              Imported Beauty &amp; Personal Care SKUs are currently kept unpublished until MRP, physical stock, ingredients, usage instructions, and shade/pack variants are finalized in the Admin Dashboard.
            </Typography>
            <Stack direction="row" spacing={1.5} justifyContent="center" flexWrap="wrap" useFlexGap>
              <Button component={Link} to="/admin" variant="contained" sx={{ bgcolor: '#161616' }}>
                Open Admin Review
              </Button>
              <Button component={Link} to="/shop" variant="outlined" sx={{ borderColor: '#B76E79', color: '#8C4852' }}>
                Browse Main Store
              </Button>
            </Stack>
          </Box>
        ) : paginated.length === 0 ? (
          <Box sx={{ bgcolor: '#fff', p: 6, textAlign: 'center', borderRadius: 2, border: '1px solid rgba(0,0,0,0.08)' }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              No matching products
            </Typography>
            <Typography variant="body2" sx={{ color: '#666', mb: 2 }}>
              Try adjusting your search or filter selection.
            </Typography>
            <Button variant="outlined" onClick={resetFilters}>
              Clear all filters
            </Button>
          </Box>
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'repeat(2, minmax(0, 1fr))',
                sm: 'repeat(3, minmax(0, 1fr))',
                md: 'repeat(4, minmax(0, 1fr))',
                xl: 'repeat(5, minmax(0, 1fr))',
              },
              gap: { xs: 1.5, sm: 2, md: 2.5 },
            }}
          >
            {paginated.map((product) => {
              const isDraft = product.publishStatus !== 'Published' || !product.isPublished;
              const b2c = product.b2cPrice ?? product.price;
              const b2b = product.b2bPrice;
              return (
                <Box key={product.sku} sx={{ minWidth: 0 }}>
                  <Card
                    elevation={0}
                    sx={{
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      border: '1px solid rgba(0,0,0,0.09)',
                      borderRadius: 2,
                      bgcolor: '#fff',
                      transition: 'box-shadow 0.2s ease, transform 0.2s ease',
                      '&:hover': {
                        boxShadow: '0 8px 24px rgba(22,22,22,0.08)',
                        transform: 'translateY(-2px)',
                      },
                    }}
                  >
                    <CardActionArea
                      component={Link}
                      to={`/beauty-personal-care/${product.sku}`}
                      sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
                    >
                      <Box
                        sx={{
                          position: 'relative',
                          width: '100%',
                          aspectRatio: '1 / 1',
                          bgcolor: '#FFFFFF',
                          borderBottom: '1px solid rgba(0,0,0,0.06)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          p: 2,
                          overflow: 'hidden',
                        }}
                      >
                        {(() => {
                          const stage = imgStage[product.sku] || 'thumb';
                      const primaryFull = product.primaryImage || product.images[0];
                      const activeSrc =
                        stage === 'error'
                          ? undefined
                          : stage === 'full'
                          ? primaryFull
                          : product.thumbnail || primaryFull;
                      return activeSrc ? (
                        <Box
                          component="img"
                          src={activeSrc}
                          alt={product.name}
                          loading="lazy"
                          onError={() =>
                            setImgStage((prev) => ({
                              ...prev,
                              [product.sku]:
                                stage === 'thumb' && primaryFull && primaryFull !== activeSrc ? 'full' : 'error',
                            }))
                          }
                          sx={{
                            maxWidth: '100%',
                            maxHeight: '100%',
                            width: 'auto',
                            height: 'auto',
                            objectFit: 'contain',
                            display: 'block',
                          }}
                        />
                      ) : (
                        <Box sx={{ textAlign: 'center', color: '#999', p: 2 }}>
                          <ImageNotSupportedOutlinedIcon sx={{ fontSize: 40, mb: 1, opacity: 0.6 }} />
                          <Typography variant="caption" display="block" fontWeight={600}>
                            No supplier image yet
                          </Typography>
                          <Typography variant="caption" display="block" sx={{ fontSize: '0.68rem' }}>
                            {product.sku}
                          </Typography>
                        </Box>
                      );
                    })()}
                        <Chip
                          label={isDraft ? 'Draft' : product.inStock ? 'Live' : 'Out of Stock'}
                          size="small"
                          sx={{
                            position: 'absolute',
                            top: 10,
                            left: 10,
                            fontWeight: 700,
                            fontSize: '0.68rem',
                            bgcolor: isDraft ? '#FFF3E0' : product.inStock ? '#E8F5E9' : '#FFEBEE',
                            color: isDraft ? '#9A5B00' : product.inStock ? '#1B5E20' : '#B71C1C',
                            border: '1px solid rgba(0,0,0,0.08)',
                          }}
                        />
                        {product.images.length > 0 && (
                          <Chip
                            label={`${product.images.length} img`}
                            size="small"
                            sx={{
                              position: 'absolute',
                              top: 10,
                              right: 10,
                              fontSize: '0.65rem',
                              bgcolor: 'rgba(22,22,22,0.75)',
                              color: '#fff',
                            }}
                          />
                        )}
                      </Box>

                      <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 0.8, p: 2 }}>
                        <Typography variant="caption" sx={{ color: '#B76E79', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                          {product.brand}
                        </Typography>
                        <Typography
                          variant="subtitle2"
                          sx={{
                            fontWeight: 600,
                            color: '#161616',
                            lineHeight: 1.35,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            minHeight: '2.7em',
                          }}
                        >
                          {product.name.replace(product.brand, '').trim() || product.name}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#777' }}>
                          {product.sku} · {product.packSize || product.sizeVolume} · {product.subcategory}
                        </Typography>

                        <Box sx={{ mt: 'auto', pt: 1.2, borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#161616' }}>
                              {formatCurrency(b2c)}
                            </Typography>
                            {b2b !== undefined && (
                              <Typography variant="caption" sx={{ color: '#2E7D32', fontWeight: 700 }}>
                                B2B: {formatCurrency(b2b)}
                              </Typography>
                            )}
                          </Box>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.4 }}>
                            <Typography variant="caption" sx={{ color: '#888', fontSize: '0.68rem' }}>
                              {product.stockKnown ? `Stock: ${product.stockCount}` : 'Stock pending'}
                            </Typography>
                            {product.variantVerificationStatus && product.variantVerificationStatus !== 'Not Required' && (
                              <Typography variant="caption" sx={{ color: '#9A5B00', fontSize: '0.66rem', fontWeight: 600 }}>
                                {product.variantVerificationStatus === 'Verified' ? (
                                  <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.3, color: '#2E7D32' }}>
                                    <VerifiedUserOutlinedIcon sx={{ fontSize: 12 }} /> Variant OK
                                  </Box>
                                ) : (
                                  'Verify Variant'
                                )}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Box>
              );
            })}
          </Box>
        )}

        {/* Pagination */}
        {pageCount > 1 && (
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 5 }}>
            <Pagination
              count={pageCount}
              page={currentPage}
              onChange={(_, value) => {
                setPage(value);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              color="primary"
              shape="rounded"
            />
          </Box>
        )}
      </Container>
    </Box>
  );
};
