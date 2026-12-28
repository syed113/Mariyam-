import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Container,
  Divider,
  Grid,
  IconButton,
  Link as MuiLink,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import ImageNotSupportedOutlinedIcon from '@mui/icons-material/ImageNotSupportedOutlined';
import { useStore } from '../context/StoreContext';
import { Product } from '../types';
import { formatCurrency } from '../utils/format';

export const BeautyPersonalCareDetailPage: React.FC = () => {
  const { sku } = useParams<{ sku: string }>();
  const navigate = useNavigate();
  const { addToCart, setIsCartOpen } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetch(`/api/bpc-products/${encodeURIComponent(sku || '')}`).then((res) =>
        res.ok ? res.json() : null
      ),
      fetch('/api/bpc-products').then((res) => (res.ok ? res.json() : [])),
    ])
      .then(([item, list]) => {
        if (!active) return;
        setProduct(item || null);
        setCatalog(Array.isArray(list) ? list : []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setProduct(null);
        setCatalog([]);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sku]);

  useEffect(() => {
    setSelectedImageIdx(0);
    setQuantity(1);
  }, [sku]);

  const related = useMemo(() => {
    if (!product) return [];
    return catalog
      .filter((p) => p.sku !== product.sku && (p.subcategory === product.subcategory || p.brand === product.brand))
      .slice(0, 4);
  }, [catalog, product]);

  if (loading) {
    return (
      <Box sx={{ bgcolor: '#FAF8F5', minHeight: '70vh', py: 10 }}>
        <Container maxWidth="md" sx={{ textAlign: 'center' }}>
          <Typography variant="body1" sx={{ color: '#666' }}>
            Loading product details...
          </Typography>
        </Container>
      </Box>
    );
  }

  if (!product) {
    return (
      <Box sx={{ bgcolor: '#FAF8F5', minHeight: '70vh', py: 10 }}>
        <Container maxWidth="md" sx={{ textAlign: 'center' }}>
          <Typography variant="h4" sx={{ fontFamily: '"Cormorant Garamond", serif', mb: 2 }}>
            Product Unavailable
          </Typography>
          <Typography variant="body2" sx={{ color: '#666', mb: 3 }}>
            SKU &ldquo;{sku}&rdquo; is either not found or is still in Draft verification awaiting admin publication.
          </Typography>
          <Stack direction="row" spacing={1.5} justifyContent="center" flexWrap="wrap" useFlexGap>
            <Button component={Link} to="/beauty-personal-care" variant="contained" startIcon={<ArrowBackIcon />}>
              Back to Beauty &amp; Personal Care
            </Button>
            <Button component={Link} to="/admin" variant="outlined">
              Review in Admin
            </Button>
          </Stack>
        </Container>
      </Box>
    );
  }

  const isDraft = product.publishStatus !== 'Published' || !product.isPublished;
  const canPurchase = !isDraft && product.inStock && product.stockCount > 0;
  const activeImage = product.images[selectedImageIdx] || product.images[0];
  const activeSource = product.imageSources?.[selectedImageIdx];
  const b2c = product.b2cPrice ?? product.price;
  const b2b = product.b2bPrice;
  const hasMrp = product.mrp > 0;

  const handleAddToCart = () => {
    if (!canPurchase) return;
    addToCart(product, quantity);
    setIsCartOpen(true);
  };

  const handleBuyNow = () => {
    if (!canPurchase) return;
    addToCart(product, quantity);
    navigate('/checkout');
  };

  return (
    <Box sx={{ bgcolor: '#FAF8F5', minHeight: '100vh', py: { xs: 3, md: 5 } }}>
      <Container maxWidth="xl">
        <Breadcrumbs sx={{ mb: 3, fontSize: '0.82rem' }}>
          <MuiLink component={Link} to="/" underline="hover" color="inherit">
            Home
          </MuiLink>
          <MuiLink component={Link} to="/beauty-personal-care" underline="hover" color="inherit">
            Beauty &amp; Personal Care
          </MuiLink>
          <Typography color="text.primary" fontSize="0.82rem">
            {product.sku}
          </Typography>
        </Breadcrumbs>

        {isDraft && (
          <Alert
            severity="info"
            sx={{ mb: 3, borderRadius: 2 }}
            action={
              <Button component={Link} to="/admin" size="small" color="inherit" variant="outlined">
                Admin Review
              </Button>
            }
          >
            <strong>Draft Preview:</strong> Authenticity and commercial image permissions are business-confirmed where matched. Enter physical stock, MRP, and any pending shade/pack details in Admin before publishing live.
          </Alert>
        )}

        <Grid container spacing={5}>
          {/* Gallery */}
          <Grid item xs={12} md={6}>
            <Paper
              elevation={0}
              sx={{
                bgcolor: '#FFFFFF',
                border: '1px solid rgba(0,0,0,0.08)',
                borderRadius: 2,
                aspectRatio: '1 / 1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                p: 3,
                overflow: 'hidden',
              }}
            >
              {activeImage && !failedUrls[activeImage] ? (
                <Box
                  component="img"
                  src={activeImage}
                  alt={product.name}
                  onError={() => setFailedUrls((prev) => ({ ...prev, [activeImage]: true }))}
                  sx={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', objectFit: 'contain' }}
                />
              ) : (
                <Box sx={{ textAlign: 'center', color: '#888' }}>
                  <ImageNotSupportedOutlinedIcon sx={{ fontSize: 64, mb: 1.5, opacity: 0.5 }} />
                  <Typography variant="subtitle1" fontWeight={600}>
                    No Usable Product Image Uploaded
                  </Typography>
                  <Typography variant="body2" sx={{ mt: 0.5 }}>
                    SKU {product.sku} is flagged for official supplier photography.
                  </Typography>
                </Box>
              )}
            </Paper>

            {product.images.length > 1 && (
              <Stack direction="row" spacing={1.5} sx={{ mt: 2, flexWrap: 'wrap' }}>
                {product.images.map((img, idx) => (
                  <Box
                    key={img}
                    onClick={() => setSelectedImageIdx(idx)}
                    sx={{
                      width: 78,
                      height: 78,
                      borderRadius: 1.5,
                      bgcolor: '#fff',
                      border: idx === selectedImageIdx ? '2px solid #B76E79' : '1px solid rgba(0,0,0,0.12)',
                      p: 0.75,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {(() => {
                      const thumbSrc = product.imageSources?.[idx]?.thumbUrl;
                      const showSrc = thumbSrc && !failedUrls[thumbSrc] ? thumbSrc : img;
                      return (
                        <Box
                          component="img"
                          src={showSrc}
                          alt={`${product.name} view ${idx + 1}`}
                          onError={() => setFailedUrls((prev) => ({ ...prev, [showSrc]: true }))}
                          sx={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', objectFit: 'contain' }}
                        />
                      );
                    })()}
                  </Box>
                ))}
              </Stack>
            )}

            {activeSource && (
              <Paper
                elevation={0}
                sx={{ mt: 2.5, p: 2, bgcolor: '#fff', borderRadius: 2, border: '1px solid rgba(0,0,0,0.08)' }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', color: '#161616', mb: 0.5 }}>
                  Image Source &amp; Permission Record ({activeSource.file})
                </Typography>
                <Typography variant="caption" sx={{ color: '#666', display: 'block' }}>
                  {activeSource.width > 0 ? `Dimensions: ${activeSource.width} × ${activeSource.height} px · ` : ''}
                  Permission:{' '}
                  <strong style={{ color: activeSource.rightsStatus === 'Approved' ? '#2E7D32' : '#9A5B00' }}>
                    {activeSource.rightsStatus === 'Approved' ? 'Business Confirmed' : activeSource.rightsStatus}
                  </strong>
                  {activeSource.sourceBasis ? ` (${activeSource.sourceBasis})` : ''}
                </Typography>
                {activeSource.permissionNote && (
                  <Typography variant="caption" sx={{ color: '#2E7D32', display: 'block', mt: 0.4 }}>
                    {activeSource.permissionNote}
                  </Typography>
                )}
                {activeSource.driveWebViewLink && (
                  <MuiLink
                    href={activeSource.driveWebViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="caption"
                    sx={{ display: 'inline-block', mt: 0.5, fontWeight: 600 }}
                  >
                    View Google Drive source file
                  </MuiLink>
                )}
                {activeSource.note && (
                  <Typography variant="caption" sx={{ color: '#9A5B00', display: 'block', mt: 0.5, fontWeight: 600 }}>
                    {activeSource.note}
                  </Typography>
                )}
              </Paper>
            )}

            {/* Business Authorisation & Supplier Source Record */}
            {(product.authorizationRecord || (product.supplierDocuments && product.supplierDocuments.length > 0)) && (
              <Paper
                elevation={0}
                sx={{ mt: 2, p: 2, bgcolor: '#F6FBF6', borderRadius: 2, border: '1px solid rgba(46,125,50,0.22)' }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', color: '#1B5E20', mb: 0.5 }}>
                  Source Document, SKU Mapping &amp; Authorisation Record
                </Typography>
                {product.authorizationRecord && (
                  <Typography variant="caption" sx={{ color: '#2E7D32', display: 'block', mb: 0.75 }}>
                    Authenticity: <strong>{product.authorizationRecord.authenticityConfirmed ? 'Confirmed' : 'Pending'}</strong>
                    {' · '}Supplier Authorised: <strong>{product.authorizationRecord.supplierAuthorized ? 'Yes' : 'No'}</strong>
                    {' · '}Confirmed {product.authorizationRecord.confirmedAt}
                  </Typography>
                )}
                {(product.supplierDocuments || []).map((doc) => (
                  <Typography key={`${doc.fileId}-${doc.docType}`} variant="caption" sx={{ color: '#444', display: 'block', mb: 0.25 }}>
                    • <strong>{doc.fileName}</strong> ({doc.docType.replace(/_/g, ' ')})
                    {doc.source === 'google_drive' ? ' · Google Drive' : ''}
                  </Typography>
                ))}
              </Paper>
            )}
          </Grid>

          {/* Details */}
          <Grid item xs={12} md={6}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
              <Chip label={product.brand} size="small" sx={{ bgcolor: '#161616', color: '#FAF8F5', fontWeight: 600 }} />
              <Chip label={product.subcategory} size="small" variant="outlined" />
              {product.marketTier && <Chip label={product.marketTier} size="small" variant="outlined" />}
              <Chip
                label={isDraft ? 'Draft (Unpublished)' : 'Published'}
                size="small"
                color={isDraft ? 'warning' : 'success'}
                variant="outlined"
              />
            </Stack>

            <Typography
              variant="h4"
              sx={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontWeight: 700,
                color: '#161616',
                fontSize: { xs: '1.8rem', md: '2.3rem' },
                lineHeight: 1.18,
                mb: 1,
              }}
            >
              {product.name}
            </Typography>

            <Typography variant="body2" sx={{ color: '#666', mb: 2.5 }}>
              SKU: <strong>{product.sku}</strong> · Pack Size: <strong>{product.packSize || product.sizeVolume}</strong>
            </Typography>

            {/* Pricing Panel */}
            <Paper
              elevation={0}
              sx={{ p: 2.5, bgcolor: '#fff', borderRadius: 2, border: '1px solid rgba(183,110,121,0.28)', mb: 3 }}
            >
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={6}>
                  <Typography variant="caption" sx={{ color: '#777', display: 'block' }}>
                    B2C Selling Rate
                  </Typography>
                  <Typography variant="h4" sx={{ fontWeight: 700, color: '#161616' }}>
                    {formatCurrency(b2c)}
                  </Typography>
                  <Typography variant="caption" sx={{ color: hasMrp ? '#666' : '#9A5B00', display: 'block' }}>
                    {hasMrp ? `MRP: ${formatCurrency(product.mrp)}` : 'MRP: Pending verification'}
                  </Typography>
                </Grid>
                {b2b !== undefined && (
                  <Grid item xs={6} sx={{ borderLeft: '1px solid rgba(0,0,0,0.08)' }}>
                    <Typography variant="caption" sx={{ color: '#777', display: 'block' }}>
                      Indicative B2B Trade Rate
                    </Typography>
                    <Typography variant="h5" sx={{ fontWeight: 700, color: '#2E7D32' }}>
                      {formatCurrency(b2b)}
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#555', display: 'block' }}>
                      {product.tradeMarginPercent ? `${product.tradeMarginPercent}% trade margin · ` : ''}
                      {product.gstInfo || 'Excl. 18% GST on B2B'}
                    </Typography>
                  </Grid>
                )}
              </Grid>
            </Paper>

            {/* Verified Variants only */}
            {product.shades && product.shades.length > 0 ? (
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                  Verified Variants
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {product.shades.map((sh) => (
                    <Chip key={sh.id} label={sh.name} size="small" variant="outlined" />
                  ))}
                </Stack>
              </Box>
            ) : (
              <Box sx={{ mb: 3 }}>
                <Typography variant="caption" sx={{ color: '#666' }}>
                  Variant / Shade Status:{' '}
                  <strong>{product.variantVerificationStatus || 'Not Required'}</strong>
                </Typography>
              </Box>
            )}

            {/* Quantity & Purchase Controls */}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'stretch', sm: 'center' }} sx={{ mb: 2 }}>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  border: '1px solid rgba(0,0,0,0.18)',
                  borderRadius: 1.5,
                  bgcolor: '#fff',
                  justifyContent: 'space-between',
                }}
              >
                <IconButton size="small" disabled={!canPurchase || quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
                  <RemoveIcon fontSize="small" />
                </IconButton>
                <Typography sx={{ px: 2, fontWeight: 700 }}>{quantity}</Typography>
                <IconButton size="small" disabled={!canPurchase} onClick={() => setQuantity((q) => q + 1)}>
                  <AddIcon fontSize="small" />
                </IconButton>
              </Box>
              <Button
                variant="contained"
                fullWidth
                size="large"
                disabled={!canPurchase}
                startIcon={<ShoppingBagOutlinedIcon />}
                onClick={handleAddToCart}
                sx={{ bgcolor: '#161616', '&:hover': { bgcolor: '#333' }, py: 1.4, fontWeight: 700 }}
              >
                {canPurchase ? 'Add to Cart' : 'Unavailable (Draft)'}
              </Button>
              <Button
                variant="outlined"
                fullWidth
                size="large"
                disabled={!canPurchase}
                onClick={handleBuyNow}
                sx={{ borderColor: '#B76E79', color: '#8C4852', py: 1.4, fontWeight: 700 }}
              >
                Buy Now
              </Button>
            </Stack>

            <Stack spacing={1} sx={{ mb: 3, color: '#555' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <LocalShippingOutlinedIcon fontSize="small" sx={{ color: '#B76E79' }} />
                <Typography variant="body2">
                  Availability: {product.stockKnown ? (product.stockCount > 0 ? `In Stock (${product.stockCount} units)` : 'Out of Stock') : 'Pending physical stock verification'}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <VerifiedUserOutlinedIcon fontSize="small" sx={{ color: '#B76E79' }} />
                <Typography variant="body2">
                  Delivery timeline &amp; return policy confirmed prior to live publication.
                </Typography>
              </Box>
            </Stack>

            <Divider sx={{ my: 2.5 }} />

            {product.description && !product.description.startsWith('Imported from') && (
              <Box sx={{ mb: 2.5 }}>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                  Product Details
                </Typography>
                <Typography variant="body2" sx={{ color: '#444', lineHeight: 1.7 }}>
                  {product.description}
                </Typography>
              </Box>
            )}

            {product.benefits && product.benefits.length > 0 && (
              <Box sx={{ mb: 2.5 }}>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.75 }}>
                  Key Features
                </Typography>
                <Box component="ul" sx={{ m: 0, pl: 2.2 }}>
                  {product.benefits.map((b) => (
                    <Typography component="li" variant="body2" key={b} sx={{ color: '#444', mb: 0.4 }}>
                      {b}
                    </Typography>
                  ))}
                </Box>
              </Box>
            )}

            {product.ingredients && (
              <Box sx={{ mb: 2.5 }}>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.75 }}>
                  Ingredients (INCI)
                </Typography>
                <Typography variant="body2" sx={{ color: '#444', lineHeight: 1.65 }}>
                  {product.ingredients}
                </Typography>
              </Box>
            )}

            {product.howToUse && (
              <Box sx={{ mb: 2.5 }}>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.75 }}>
                  How to Use
                </Typography>
                <Typography variant="body2" sx={{ color: '#444', lineHeight: 1.65 }}>
                  {product.howToUse}
                </Typography>
              </Box>
            )}

            {product.warnings && product.warnings.length > 0 && (
              <Paper elevation={0} sx={{ p: 2, bgcolor: '#FFF8F0', border: '1px solid rgba(154,91,0,0.2)', borderRadius: 2, mb: 2.5 }}>
                <Typography variant="caption" fontWeight={700} sx={{ color: '#9A5B00', display: 'block', mb: 0.75 }}>
                  Warnings &amp; Precautions
                </Typography>
                <Box component="ul" sx={{ m: 0, pl: 2.2 }}>
                  {product.warnings.map((w) => (
                    <Typography component="li" variant="caption" key={w} sx={{ color: '#5c4119', mb: 0.35 }}>
                      {w}
                    </Typography>
                  ))}
                </Box>
              </Paper>
            )}

            <Box sx={{ mb: 2.5, p: 2, bgcolor: '#fff', borderRadius: 2, border: '1px solid rgba(0,0,0,0.08)' }}>
              <Typography variant="caption" fontWeight={700} sx={{ color: '#161616', display: 'block', mb: 0.5 }}>
                Product Specifications
              </Typography>
              <Typography variant="caption" sx={{ color: '#555', display: 'block' }}>
                Manufacturer: <strong>{product.authenticity?.manufacturer || product.brand}</strong>
                {product.authenticity?.countryOfOrigin ? ` · Country of Origin: ${product.authenticity.countryOfOrigin}` : ''}
                {product.packSize ? ` · Net Quantity: ${product.packSize}` : ''}
              </Typography>
            </Box>

            {product.reviewFlags && product.reviewFlags.length > 0 && (
              <Paper elevation={0} sx={{ p: 2, bgcolor: '#FFF8F0', border: '1px solid rgba(154,91,0,0.2)', borderRadius: 2, mb: 2 }}>
                <Typography variant="caption" fontWeight={700} sx={{ color: '#9A5B00', display: 'block', mb: 0.75 }}>
                  Verification Flags ({product.reviewFlags.length})
                </Typography>
                <Box component="ul" sx={{ m: 0, pl: 2.2 }}>
                  {product.reviewFlags.map((flag) => (
                    <Typography component="li" variant="caption" key={flag} sx={{ color: '#5c4119', mb: 0.3 }}>
                      {flag}
                    </Typography>
                  ))}
                </Box>
              </Paper>
            )}

            {product.incompleteFields && product.incompleteFields.length > 0 && (
              <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: '#666', display: 'block', mb: 0.75 }}>
                  Fields Pending Admin Entry:
                </Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  {product.incompleteFields.map((f) => (
                    <Chip key={f} label={f} size="small" color="warning" variant="outlined" />
                  ))}
                </Stack>
              </Box>
            )}
          </Grid>
        </Grid>

        {/* Related Products */}
        {related.length > 0 && (
          <Box sx={{ mt: 7 }}>
            <Typography variant="h5" sx={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 700, mb: 2.5 }}>
              Related in Beauty &amp; Personal Care
            </Typography>
            <Grid container spacing={{ xs: 1.5, sm: 2.5 }}>
              {related.map((item) => (
                <Grid item key={item.sku} xs={6} sm={4} md={3}>
                  <Card elevation={0} sx={{ height: '100%', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
                    <CardActionArea component={Link} to={`/beauty-personal-care/${item.sku}`}>
                      <Box sx={{ aspectRatio: '1 / 1', bgcolor: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2 }}>
                        {(() => {
                          const relThumb = item.thumbnail && !failedUrls[item.thumbnail] ? item.thumbnail : undefined;
                          const relSrc = relThumb || (item.primaryImage && !failedUrls[item.primaryImage] ? item.primaryImage : undefined);
                          return relSrc ? (
                            <Box
                              component="img"
                              src={relSrc}
                              alt={item.name}
                              loading="lazy"
                              onError={() => setFailedUrls((prev) => ({ ...prev, [relSrc]: true }))}
                              sx={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', objectFit: 'contain' }}
                            />
                          ) : (
                            <ImageNotSupportedOutlinedIcon sx={{ color: '#bbb', fontSize: 36 }} />
                          );
                        })()}
                      </Box>
                      <CardContent sx={{ p: 1.5 }}>
                        <Typography variant="caption" sx={{ color: '#B76E79', fontWeight: 700 }}>
                          {item.brand}
                        </Typography>
                        <Typography variant="body2" fontWeight={600} noWrap>
                          {item.name.replace(item.brand, '').trim() || item.name}
                        </Typography>
                        <Typography variant="body2" fontWeight={700} sx={{ mt: 0.4 }}>
                          {formatCurrency(item.b2cPrice ?? item.price)}
                        </Typography>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </Box>
        )}
      </Container>
    </Box>
  );
};
