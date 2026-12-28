import React, { useMemo, useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  Box,
  Typography,
  IconButton,
  Button,
  Chip,
  Divider,
  TextField,
  InputAdornment,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SearchIcon from '@mui/icons-material/Search';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import { LILIUM_BRAND_META } from '../../data/liliumCatalogData';
import {
  LILIUM_PAGE_MANIFEST,
  LILIUM_FALLBACK_IMAGE,
  handleLiliumImageError,
} from '../../data/liliumCatalog';

interface LiliumCatalogViewerProps {
  initialPage?: number;
  embedded?: boolean;
  onClose?: () => void;
}

const CATALOG_CATEGORIES = ['All', 'Skincare', 'Bath & Body', 'Haircare', "Men's Grooming", 'Overview'];

export const LiliumCatalogViewer: React.FC<LiliumCatalogViewerProps> = ({
  initialPage = 1,
  embedded = false,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(
    Math.min(40, Math.max(1, initialPage))
  );

  useEffect(() => {
    setCurrentPage(Math.min(40, Math.max(1, initialPage)));
  }, [initialPage]);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return LILIUM_PAGE_MANIFEST.filter((p) => {
      if (activeCategory !== 'All' && p.category !== activeCategory) return false;
      if (!q) return true;
      const numericMatch = q.replace(/^p\.?\s*/i, '');
      if (/^\d+$/.test(numericMatch) && String(p.page) === numericMatch) return true;
      if (String(p.page).includes(numericMatch) && /^\d+$/.test(numericMatch)) return true;
      if (p.title.toLowerCase().includes(q)) return true;
      if (p.category.toLowerCase().includes(q)) return true;
      if (p.skus.some((sku) => sku.toLowerCase().includes(q))) return true;
      if (p.productNames.some((name) => name.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [activeCategory, searchQuery]);

  const activeEntry = useMemo(() => {
    const exact = filteredPages.find((p) => p.page === currentPage);
    if (exact) return exact;
    if (filteredPages.length > 0) return filteredPages[0];
    return LILIUM_PAGE_MANIFEST.find((p) => p.page === currentPage) || LILIUM_PAGE_MANIFEST[0];
  }, [filteredPages, currentPage]);

  const currentIdxInFiltered = filteredPages.findIndex((p) => p.page === activeEntry.page);

  const handlePrev = () => {
    if (filteredPages.length === 0) return;
    const prevIdx = currentIdxInFiltered <= 0 ? filteredPages.length - 1 : currentIdxInFiltered - 1;
    setCurrentPage(filteredPages[prevIdx].page);
  };

  const handleNext = () => {
    if (filteredPages.length === 0) return;
    const nextIdx =
      currentIdxInFiltered < 0 || currentIdxInFiltered >= filteredPages.length - 1
        ? 0
        : currentIdxInFiltered + 1;
    setCurrentPage(filteredPages[nextIdx].page);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', bgcolor: '#FAF8F5', height: '100%' }}>
      {/* Header */}
      <Box
        sx={{
          px: { xs: 2, sm: 3 },
          py: 2,
          bgcolor: '#1A1A1A',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
          <MenuBookOutlinedIcon sx={{ color: '#D4A373', fontSize: 22 }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="h6"
              noWrap
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontWeight: 600,
                fontSize: { xs: '1.15rem', sm: '1.45rem' },
                lineHeight: 1.1,
              }}
            >
              Lilium Official 40-Page Product Catalogue
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: 'rgba(255,255,255,0.76)', display: 'flex', alignItems: 'center', gap: 0.5 }}
            >
              <VerifiedUserOutlinedIcon sx={{ fontSize: 13, color: '#D4A373' }} />
              Authorized Seller &bull; Authentic Inventory
            </Typography>
          </Box>
        </Box>
        {!embedded && onClose && (
          <IconButton onClick={onClose} aria-label="Close catalog viewer" sx={{ color: '#FFFFFF' }}>
            <CloseIcon />
          </IconButton>
        )}
      </Box>

      {/* Search & Category Jump Bar */}
      <Box
        sx={{
          px: { xs: 2, sm: 3 },
          py: 1.5,
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid rgba(183, 110, 121, 0.16)',
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          alignItems: { xs: 'stretch', md: 'center' },
          gap: 1.5,
        }}
      >
        <TextField
          size="small"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search page # (e.g. 13), product name, or SKU..."
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ fontSize: 18, color: '#8C4852' }} />
              </InputAdornment>
            ),
            endAdornment: searchQuery ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => setSearchQuery('')} aria-label="Clear search">
                  <CloseIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          }}
          sx={{
            minWidth: { xs: '100%', md: 280 },
            '& .MuiOutlinedInput-root': { bgcolor: '#FAF8F5', borderRadius: 2, fontSize: '0.84rem' },
          }}
        />

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, overflowX: 'auto', flex: 1 }}>
          {CATALOG_CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              label={cat}
              size="small"
              onClick={() => {
                setActiveCategory(cat);
                const first =
                  cat === 'All'
                    ? LILIUM_PAGE_MANIFEST[0]
                    : LILIUM_PAGE_MANIFEST.find((p) => p.category === cat);
                if (first) setCurrentPage(first.page);
              }}
              sx={{
                fontWeight: 600,
                fontSize: '0.75rem',
                cursor: 'pointer',
                bgcolor: activeCategory === cat ? '#1A1A1A' : '#FAF8F5',
                color: activeCategory === cat ? '#FFFFFF' : '#444444',
                border: '1px solid rgba(26,26,26,0.12)',
                '&:hover': {
                  bgcolor: activeCategory === cat ? '#333333' : 'rgba(183, 110, 121, 0.1)',
                },
              }}
            />
          ))}
        </Box>

        <Box sx={{ flexShrink: 0, textAlign: { xs: 'left', md: 'right' } }}>
          <Typography variant="caption" sx={{ fontWeight: 700, color: '#8C4852' }}>
            Page {activeEntry.page} / {LILIUM_BRAND_META.totalPages}
            {searchQuery.trim() && ` (${filteredPages.length} match${filteredPages.length === 1 ? '' : 'es'})`}
          </Typography>
        </Box>
      </Box>

      {/* Main Sheet Viewer */}
      <Box sx={{ p: { xs: 2, sm: 3 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {filteredPages.length === 0 ? (
          <Box sx={{ py: 8, textAlign: 'center', bgcolor: '#FFFFFF', borderRadius: 2, border: '1px solid rgba(183,110,121,0.16)' }}>
            <Typography variant="h6" sx={{ fontWeight: 600, color: '#1A1A1A', mb: 1 }}>
              No catalog pages match &ldquo;{searchQuery}&rdquo;
            </Typography>
            <Button
              size="small"
              variant="outlined"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('All');
              }}
            >
              Show All 40 Pages
            </Button>
          </Box>
        ) : (
          <>
            <Box
              sx={{
                position: 'relative',
                bgcolor: '#FFFFFF',
                borderRadius: 2,
                border: '1px solid rgba(183, 110, 121, 0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: { xs: 300, sm: embedded ? 520 : 460 },
                p: { xs: 1, sm: 2 },
              }}
            >
              <IconButton
                onClick={handlePrev}
                aria-label="Previous page"
                sx={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  bgcolor: 'rgba(26,26,26,0.75)',
                  color: '#FFFFFF',
                  '&:hover': { bgcolor: '#1A1A1A' },
                  zIndex: 2,
                }}
              >
                <ChevronLeftIcon />
              </IconButton>

              <Box
                component="img"
                src={activeEntry.url}
                width={activeEntry.width}
                height={activeEntry.height}
                alt={activeEntry.alt}
                onError={(e: React.SyntheticEvent<HTMLImageElement>) =>
                  handleLiliumImageError(e, LILIUM_FALLBACK_IMAGE)
                }
                sx={{
                  maxWidth: '100%',
                  width: 'auto',
                  height: 'auto',
                  maxHeight: { xs: 360, sm: embedded ? 620 : 540 },
                  objectFit: 'contain',
                  borderRadius: 1,
                  display: 'block',
                }}
              />

              <IconButton
                onClick={handleNext}
                aria-label="Next page"
                sx={{
                  position: 'absolute',
                  right: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  bgcolor: 'rgba(26,26,26,0.75)',
                  color: '#FFFFFF',
                  '&:hover': { bgcolor: '#1A1A1A' },
                  zIndex: 2,
                }}
              >
                <ChevronRightIcon />
              </IconButton>
            </Box>

            {/* Caption & Controls */}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#1A1A1A' }}>
                  p.{activeEntry.page} &mdash; {activeEntry.title}
                </Typography>
                <Typography variant="caption" sx={{ color: '#666666', display: 'block' }}>
                  {activeEntry.category} &bull; {LILIUM_BRAND_META.manufacturer}
                </Typography>
                {activeEntry.skus.length > 0 && (
                  <Typography variant="caption" sx={{ color: '#8C4852', fontWeight: 600 }}>
                    SKUs on sheet: {activeEntry.skus.join(', ')}
                  </Typography>
                )}
              </Box>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" variant="outlined" onClick={handlePrev} startIcon={<ChevronLeftIcon />}>
                  Previous
                </Button>
                <Button size="small" variant="outlined" onClick={handleNext} endIcon={<ChevronRightIcon />}>
                  Next
                </Button>
              </Box>
            </Box>

            {/* Thumbnail Strip */}
            <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 0.5 }}>
              {filteredPages.map((pg) => {
                const isSelected = pg.page === activeEntry.page;
                return (
                  <Box
                    key={pg.page}
                    onClick={() => setCurrentPage(pg.page)}
                    sx={{
                      flexShrink: 0,
                      width: 64,
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    <Box
                      component="img"
                      src={pg.url}
                      width={64}
                      height={64}
                      alt={pg.alt}
                      loading="lazy"
                      onError={(e: React.SyntheticEvent<HTMLImageElement>) =>
                        handleLiliumImageError(e, LILIUM_FALLBACK_IMAGE)
                      }
                      sx={{
                        width: 64,
                        height: 64,
                        objectFit: 'contain',
                        bgcolor: '#fff',
                        borderRadius: 1,
                        border: isSelected ? '2px solid #8C4852' : '1px solid rgba(26,26,26,0.14)',
                        opacity: isSelected ? 1 : 0.72,
                        display: 'block',
                      }}
                    />
                    <Typography
                      variant="caption"
                      sx={{
                        fontSize: '0.68rem',
                        fontWeight: isSelected ? 700 : 500,
                        color: isSelected ? '#8C4852' : '#666666',
                      }}
                    >
                      p.{pg.page}
                    </Typography>
                  </Box>
                );
              })}
            </Box>
          </>
        )}

        <Divider />
        <Typography variant="caption" sx={{ color: '#777777', textAlign: 'center' }}>
          Pricing reflects highest-tier pack MRP estimates with 10-20% discount pending final printed MRP confirmation.
          Unit 2: {LILIUM_BRAND_META.unit2}
        </Typography>
      </Box>
    </Box>
  );
};

interface LiliumCatalogModalProps {
  open: boolean;
  onClose: () => void;
  initialPage?: number;
}

export const LiliumCatalogModal: React.FC<LiliumCatalogModalProps> = ({
  open,
  onClose,
  initialPage = 1,
}) => {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 3,
          bgcolor: '#FAF8F5',
          overflow: 'hidden',
          maxHeight: '94vh',
        },
      }}
    >
      <DialogContent sx={{ p: 0 }}>
        <LiliumCatalogViewer initialPage={initialPage} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
};
