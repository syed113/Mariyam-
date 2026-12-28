import React, { useState, useMemo, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Box,
  Container,
  Typography,
  Grid,
  TextField,
  InputAdornment,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  FormGroup,
  FormControlLabel,
  Checkbox,
  Slider,
  Button,
  Paper,
  Tabs,
  Tab,
  IconButton,
  Drawer,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import FilterListIcon from '@mui/icons-material/FilterList';
import CloseIcon from '@mui/icons-material/Close';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/product/ProductCard';
import { LiliumCatalogModal } from '../components/product/LiliumCatalogModal';
import { ProductCategory } from '../types';
import { formatCurrency } from '../utils/format';

type ShopTabValue = ProductCategory | 'Lilium';
const CATEGORIES: ShopTabValue[] = ['All', 'Lilium', 'Makeup', 'Skincare', 'Haircare', 'Fragrance', 'Bath & Body', "Men's Grooming"];
const SKIN_TYPES = ['Oily', 'Dry', 'Combination', 'Normal', 'Sensitive'];

interface ProductsPageProps {
  defaultLiliumTab?: boolean;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({ defaultLiliumTab = false }) => {
  const { products } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const availableBrands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
    }
    const pinned = ['Mariyam Maquillage', 'Lilium'];
    const rest = Array.from(counts.keys())
      .filter((b) => !pinned.includes(b))
      .sort((a, b) => a.localeCompare(b));
    return [...pinned.filter((b) => counts.has(b)), ...rest];
  }, [products]);

  const categoryParam = (searchParams.get('cat') as ProductCategory) || 'All';
  const searchParam = searchParams.get('search') || '';
  const brandParam = searchParams.get('brand') || (defaultLiliumTab ? 'Lilium' : '');

  const [category, setCategory] = useState<ProductCategory>(defaultLiliumTab ? 'All' : categoryParam);
  const [searchQuery, setSearchQuery] = useState(searchParam);
  const [selectedBrands, setSelectedBrands] = useState<string[]>(brandParam ? [brandParam] : []);
  const [selectedSkinTypes, setSelectedSkinTypes] = useState<string[]>([]);
  const [priceRange, setPriceRange] = useState<number[]>([0, 10000]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('featured');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [liliumCatalogOpen, setLiliumCatalogOpen] = useState(false);

  const activeTab: ShopTabValue =
    selectedBrands.length === 1 && selectedBrands[0] === 'Lilium' && category === 'All'
      ? 'Lilium'
      : category;

  useEffect(() => {
    if (defaultLiliumTab) {
      setCategory('All');
      setSelectedBrands(['Lilium']);
      return;
    }
    setCategory(categoryParam || 'All');
  }, [categoryParam, defaultLiliumTab]);

  useEffect(() => {
    setSearchQuery(searchParam);
  }, [searchParam]);

  useEffect(() => {
    if (brandParam) {
      setSelectedBrands([brandParam]);
    } else if (!defaultLiliumTab) {
      setSelectedBrands([]);
    }
  }, [brandParam, defaultLiliumTab]);

  const handleCategoryChange = (newTab: ShopTabValue) => {
    if (newTab === 'Lilium') {
      setCategory('All');
      setSelectedBrands(['Lilium']);
      searchParams.delete('cat');
      searchParams.set('brand', 'Lilium');
      setSearchParams(searchParams);
      return;
    }
    setCategory(newTab);
    if (selectedBrands.length === 1 && selectedBrands[0] === 'Lilium') {
      setSelectedBrands([]);
      searchParams.delete('brand');
    }
    if (newTab === 'All') {
      searchParams.delete('cat');
    } else {
      searchParams.set('cat', newTab);
    }
    setSearchParams(searchParams);
  };

  const handleResetFilters = () => {
    setCategory('All');
    setSearchQuery('');
    setSelectedBrands([]);
    setSelectedSkinTypes([]);
    setPriceRange([0, 10000]);
    setInStockOnly(false);
    setSortBy('featured');
    setSearchParams({});
  };

  const filteredProducts = useMemo(() => {
    const result = products.filter((p) => {
      // Category
      if (category !== 'All' && p.category !== category) return false;
      // Search (matches name, brand, SKU, subcategory, concerns, and description)
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const haystack = [
          p.name,
          p.brand,
          p.sku,
          p.subcategory,
          p.category,
          p.description,
          ...(p.concerns || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      // Brand
      if (selectedBrands.length > 0 && !selectedBrands.includes(p.brand)) return false;
      // Skin Type
      if (selectedSkinTypes.length > 0) {
        const matchesSkin = selectedSkinTypes.some((st) => p.skinTypeCompatibility.includes(st as any));
        if (!matchesSkin) return false;
      }
      // Price
      if (p.price < priceRange[0] || p.price > priceRange[1]) return false;
      // Availability
      if (inStockOnly && (!p.inStock || p.stockCount <= 0)) return false;

      return true;
    });

    // Sort
    if (sortBy === 'price-low') {
      result.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-high') {
      result.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'rating') {
      result.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'newest') {
      result.sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));
    }

    return result;
  }, [products, category, searchQuery, selectedBrands, selectedSkinTypes, priceRange, inStockOnly, sortBy]);

  const filterSidebar = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3.5 }}>
      {/* Brands */}
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, letterSpacing: '0.04em' }}>
          Brand
        </Typography>
        <FormGroup>
          {availableBrands.map((brand) => (
            <FormControlLabel
              key={brand}
              control={
                <Checkbox
                  size="small"
                  checked={selectedBrands.includes(brand)}
                  onChange={(e) => {
                    if (e.target.checked) setSelectedBrands([...selectedBrands, brand]);
                    else setSelectedBrands(selectedBrands.filter((b) => b !== brand));
                  }}
                  sx={{ color: '#B76E79', '&.Mui-checked': { color: '#B76E79' }, p: 0.6 }}
                />
              }
              label={<Typography sx={{ fontSize: '0.85rem' }}>{brand}</Typography>}
            />
          ))}
        </FormGroup>
      </Box>

      {/* Price Slider */}
      <Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, letterSpacing: '0.04em' }}>
            Price Range
          </Typography>
          <Typography variant="caption" sx={{ fontWeight: 600, color: '#B76E79' }}>
            {formatCurrency(priceRange[0])} – {formatCurrency(priceRange[1])}
          </Typography>
        </Box>
        <Slider
          value={priceRange}
          onChange={(_, val) => setPriceRange(val as number[])}
          valueLabelDisplay="auto"
          min={0}
          max={10000}
          step={100}
          sx={{ color: '#B76E79' }}
        />
      </Box>

      {/* Skin Type Compatibility */}
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, letterSpacing: '0.04em' }}>
          Skin Type Suitability
        </Typography>
        <FormGroup>
          {SKIN_TYPES.map((st) => (
            <FormControlLabel
              key={st}
              control={
                <Checkbox
                  size="small"
                  checked={selectedSkinTypes.includes(st)}
                  onChange={(e) => {
                    if (e.target.checked) setSelectedSkinTypes([...selectedSkinTypes, st]);
                    else setSelectedSkinTypes(selectedSkinTypes.filter((s) => s !== st));
                  }}
                  sx={{ color: '#B76E79', '&.Mui-checked': { color: '#B76E79' }, p: 0.6 }}
                />
              }
              label={<Typography sx={{ fontSize: '0.85rem' }}>{st}</Typography>}
            />
          ))}
        </FormGroup>
      </Box>

      {/* Availability */}
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, letterSpacing: '0.04em' }}>
          Availability
        </Typography>
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              sx={{ color: '#B76E79', '&.Mui-checked': { color: '#B76E79' }, p: 0.6 }}
            />
          }
          label={<Typography sx={{ fontSize: '0.85rem' }}>In Stock Only</Typography>}
        />
      </Box>

      {/* Reset Button */}
      <Button
        variant="outlined"
        size="small"
        startIcon={<RestartAltIcon />}
        onClick={handleResetFilters}
        sx={{ borderRadius: 2, fontSize: '0.8rem', mt: 1 }}
      >
        Reset All Filters
      </Button>
    </Box>
  );

  return (
    <Box sx={{ py: { xs: 4, md: 8 }, bgcolor: '#FAF8F5', minHeight: '85vh' }}>
      <Container maxWidth="xl">
        {/* Header Title */}
        <Box sx={{ mb: 4, textAlign: 'center' }}>
          <Typography variant="overline" sx={{ color: '#B76E79', fontWeight: 700, letterSpacing: '0.2em' }}>
            Complete Collection
          </Typography>
          <Typography variant="h2" sx={{ fontSize: { xs: '2.4rem', md: '3.4rem' }, fontWeight: 700, color: '#1a1a1a', mt: 0.5 }}>
            {selectedBrands.length === 1 && selectedBrands[0] === 'Lilium'
              ? 'Lilium Collection'
              : category === 'All'
              ? 'All Beauty Formulations'
              : `${category} Collection`}
          </Typography>
          <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 1.5 }}>
            <Button
              size="small"
              variant={selectedBrands.includes('Lilium') ? 'contained' : 'outlined'}
              onClick={() => {
                if (selectedBrands.includes('Lilium')) {
                  setSelectedBrands(selectedBrands.filter((b) => b !== 'Lilium'));
                  searchParams.delete('brand');
                } else {
                  setSelectedBrands(['Lilium']);
                  searchParams.set('brand', 'Lilium');
                }
                setSearchParams(searchParams);
              }}
              sx={{
                borderRadius: 2,
                fontWeight: 700,
                bgcolor: selectedBrands.includes('Lilium') ? '#1A1A1A' : undefined,
                borderColor: '#8C4852',
                color: selectedBrands.includes('Lilium') ? '#FFFFFF' : '#8C4852',
                '&:hover': { bgcolor: selectedBrands.includes('Lilium') ? '#333333' : undefined },
              }}
            >
              {selectedBrands.includes('Lilium') ? 'Showing Lilium Collection' : 'Lilium Collection'}
            </Button>
            <Button
              size="small"
              variant="text"
              startIcon={<MenuBookOutlinedIcon />}
              onClick={() => setLiliumCatalogOpen(true)}
              sx={{ color: '#8C4852', fontWeight: 700, textAlign: 'center', lineHeight: 1.3 }}
            >
              View 40-Page Lilium Catalogue
            </Button>
            <Button
              component={Link}
              to="/beauty-personal-care"
              size="small"
              variant="outlined"
              sx={{
                borderRadius: 2,
                fontWeight: 700,
                textAlign: 'center',
                lineHeight: 1.3,
                borderColor: '#1A1A1A',
                color: '#1A1A1A',
                '&:hover': { bgcolor: 'rgba(26,26,26,0.06)', borderColor: '#1A1A1A' },
              }}
            >
              Beauty &amp; Personal Care (50 SKUs)
            </Button>
          </Box>
          {selectedBrands.length === 1 && selectedBrands[0] === 'Lilium' && (
            <Typography
              variant="caption"
              sx={{ mt: 1.2, display: 'inline-flex', alignItems: 'center', gap: 0.6, color: '#555555', fontWeight: 600 }}
            >
              <VerifiedUserOutlinedIcon sx={{ fontSize: 15, color: '#8C4852' }} />
              Authorized Seller &bull; Authentic Inventory
            </Typography>
          )}
        </Box>

        {/* Category Tabs */}
        <Box sx={{ mb: 5, borderBottom: '1px solid rgba(183, 110, 121, 0.18)' }}>
          <Tabs
            value={activeTab}
            onChange={(_, val) => handleCategoryChange(val as ShopTabValue)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            sx={{
              '& .MuiTabs-flexContainer': {
                justifyContent: { md: 'safe center' },
              },
              '& .MuiTabs-indicator': { bgcolor: '#B76E79', height: 3 },
              '& .MuiTab-root': {
                fontWeight: 600,
                fontSize: '0.9rem',
                letterSpacing: '0.06em',
                color: '#666',
                '&.Mui-selected': { color: '#8C4852' },
              },
            }}
          >
            {CATEGORIES.map((cat) => (
              <Tab key={cat} label={cat} value={cat} />
            ))}
          </Tabs>
        </Box>

        {/* Controls Bar: Search, Mobile Filter, Sort */}
        <Paper
          elevation={0}
          sx={{
            p: 2,
            mb: 4,
            borderRadius: 2.5,
            bgcolor: '#ffffff',
            border: '1px solid rgba(183, 110, 121, 0.14)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 2,
          }}
        >
          {/* Search Field */}
          <Box sx={{ flex: 1, minWidth: { xs: '100%', sm: 260 } }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Search by product name, ingredient, or brand..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ color: '#B76E79', fontSize: 20 }} />
                  </InputAdornment>
                ),
              }}
              sx={{ '& .MuiOutlinedInput-root': { bgcolor: '#FAF8F5', borderRadius: 2 } }}
            />
          </Box>

          {/* Mobile Filter Button */}
          <Button
            variant="outlined"
            size="small"
            startIcon={<FilterListIcon />}
            onClick={() => setMobileFilterOpen(true)}
            sx={{ display: { xs: 'inline-flex', md: 'none' }, borderRadius: 2 }}
          >
            Filters
          </Button>

          {/* Results Count & Sort Dropdown */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ color: '#777', fontWeight: 600 }}>
              {filteredProducts.length} {filteredProducts.length === 1 ? 'Product' : 'Products'}
            </Typography>

            <FormControl size="small" sx={{ minWidth: { xs: 140, sm: 160 } }}>
              <InputLabel id="sort-label">Sort By</InputLabel>
              <Select
                labelId="sort-label"
                value={sortBy}
                label="Sort By"
                onChange={(e) => setSortBy(e.target.value)}
              >
                <MenuItem value="featured">Featured First</MenuItem>
                <MenuItem value="rating">Highest Rated</MenuItem>
                <MenuItem value="price-low">Price: Low to High</MenuItem>
                <MenuItem value="price-high">Price: High to Low</MenuItem>
                <MenuItem value="newest">New Arrivals</MenuItem>
              </Select>
            </FormControl>
          </Box>
        </Paper>

        {/* Main Layout: Sidebar + Grid */}
        <Grid container spacing={4}>
          {/* Desktop Filter Sidebar */}
          <Grid item xs={12} md={3} sx={{ display: { xs: 'none', md: 'block' } }}>
            <Paper
              elevation={0}
              sx={{
                p: 3,
                borderRadius: 3,
                bgcolor: '#ffffff',
                border: '1px solid rgba(183, 110, 121, 0.15)',
              }}
            >
              {filterSidebar}
            </Paper>
          </Grid>

          {/* Products Grid */}
          <Grid item xs={12} md={9}>
            {filteredProducts.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 10, bgcolor: '#ffffff', borderRadius: 3, p: 4, border: '1px solid #eee' }}>
                <Typography variant="h5" sx={{ fontWeight: 600, color: '#1a1a1a', mb: 1 }}>
                  No products found
                </Typography>
                <Typography variant="body2" sx={{ color: '#666', mb: 3 }}>
                  Try relaxing your search terms or resetting price filters.
                </Typography>
                <Button variant="contained" onClick={handleResetFilters} sx={{ borderRadius: 2, fontWeight: 700 }}>
                  Reset Filters
                </Button>
              </Box>
            ) : (
              <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }}>
                {filteredProducts.map((p) => (
                  <Grid item xs={6} sm={4} md={4} lg={3} key={p.id}>
                    <ProductCard product={p} />
                  </Grid>
                ))}
              </Grid>
            )}
          </Grid>
        </Grid>
      </Container>

      {/* Mobile Filter Drawer */}
      <Drawer
        anchor="left"
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        PaperProps={{ sx: { width: 300, maxWidth: '85vw', p: 3, bgcolor: '#FAF8F5' } }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Filter Catalog
          </Typography>
          <IconButton onClick={() => setMobileFilterOpen(false)}>
            <CloseIcon />
          </IconButton>
        </Box>
        {filterSidebar}
      </Drawer>

      <LiliumCatalogModal
        open={liliumCatalogOpen}
        onClose={() => setLiliumCatalogOpen(false)}
      />
    </Box>
  );
};
