import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ThemeProvider, CssBaseline, Box, CircularProgress } from '@mui/material';
import { theme } from './theme/theme';
import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ScrollToTop } from './components/ScrollToTop';
import { CartDrawer } from './components/cart/CartDrawer';
import { SearchOverlay } from './components/search/SearchOverlay';
import { BeautyAdvisorChatbot } from './components/ai/BeautyAdvisorChatbot';
import { FindMyShadeModal } from './components/ai/FindMyShadeModal';
import { QuickViewModal } from './components/product/QuickViewModal';
import { MobileBottomNav } from './components/common/MobileBottomNav';
import { SeoHead } from './components/common/SeoHead';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const ProductsPage = lazy(() => import('./pages/ProductsPage').then((m) => ({ default: m.ProductsPage })));
const LiliumCatalogPage = lazy(() => import('./pages/LiliumCatalogPage').then((m) => ({ default: m.LiliumCatalogPage })));
const BeautyPersonalCarePage = lazy(() => import('./pages/BeautyPersonalCarePage').then((m) => ({ default: m.BeautyPersonalCarePage })));
const BeautyPersonalCareDetailPage = lazy(() => import('./pages/BeautyPersonalCareDetailPage').then((m) => ({ default: m.BeautyPersonalCareDetailPage })));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })));
const BeautyQuizPage = lazy(() => import('./pages/BeautyQuizPage').then((m) => ({ default: m.BeautyQuizPage })));
const RoutineBuilderPage = lazy(() => import('./pages/RoutineBuilderPage').then((m) => ({ default: m.RoutineBuilderPage })));
const BridalStudioPage = lazy(() => import('./pages/BridalStudioPage').then((m) => ({ default: m.BridalStudioPage })));
const GiftingPage = lazy(() => import('./pages/GiftingPage').then((m) => ({ default: m.GiftingPage })));
const ComparePage = lazy(() => import('./pages/ComparePage').then((m) => ({ default: m.ComparePage })));
const SupportPage = lazy(() => import('./pages/SupportPage').then((m) => ({ default: m.SupportPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const OrderSuccessPage = lazy(() => import('./pages/OrderSuccessPage').then((m) => ({ default: m.OrderSuccessPage })));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })));
const ContentHubPage = lazy(() => import('./pages/ContentHubPage').then((m) => ({ default: m.ContentHubPage })));
const ServicesPage = lazy(() => import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const BookingPage = lazy(() => import('./pages/BookingPage').then((m) => ({ default: m.BookingPage })));
const PortfolioPage = lazy(() => import('./pages/PortfolioPage').then((m) => ({ default: m.PortfolioPage })));
const AboutContactPage = lazy(() => import('./pages/AboutContactPage').then((m) => ({ default: m.AboutContactPage })));
const TutorialsPage = lazy(() => import('./pages/TutorialsPage').then((m) => ({ default: m.TutorialsPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));
const AiHubLandingPage = lazy(() => import('./pages/AiHubLandingPage').then((m) => ({ default: m.AiHubLandingPage })));
const AiHubJoinPage = lazy(() => import('./pages/AiHubJoinPage').then((m) => ({ default: m.AiHubJoinPage })));
const AiHubConsentPage = lazy(() => import('./pages/AiHubConsentPage').then((m) => ({ default: m.AiHubConsentPage })));
const AiHubAdminPage = lazy(() => import('./pages/AiHubAdminPage').then((m) => ({ default: m.AiHubAdminPage })));

const RouteFallback: React.FC = () => (
  <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh', bgcolor: '#FAF8F5' }}>
    <CircularProgress size={32} sx={{ color: '#B76E79' }} />
  </Box>
);

const OpenCartRedirect: React.FC = () => {
  const { setIsCartOpen } = useStore();
  useEffect(() => {
    setIsCartOpen(true);
  }, [setIsCartOpen]);
  return <Navigate to="/shop" replace />;
};

const AppRoutes: React.FC = () => {
  const location = useLocation();
  const isAiHubRoute =
    location.pathname === '/ai-hub' ||
    location.pathname.startsWith('/ai-hub/') ||
    location.pathname === '/admin/ai-hub' ||
    location.pathname.startsWith('/admin/ai-hub/');

  if (isAiHubRoute) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/ai-hub" element={<AiHubLandingPage />} />
          <Route path="/ai-hub/join" element={<AiHubJoinPage />} />
          <Route path="/ai-hub/consent" element={<AiHubConsentPage />} />
          <Route path="/admin/ai-hub" element={<AiHubAdminPage />} />
          <Route path="*" element={<AiHubLandingPage />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh', width: '100%', overflowX: 'clip', pb: { xs: 8, md: 0 } }}>
      <Navbar />
      <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/shop" element={<ProductsPage />} />
            <Route path="/cart" element={<OpenCartRedirect />} />
            <Route path="/login" element={<Navigate to="/account" replace />} />
            <Route path="/register" element={<Navigate to="/account" replace />} />
            <Route path="/ai-beauty-suite" element={<Navigate to="/quiz" replace />} />
            <Route path="/lilium" element={<ProductsPage defaultLiliumTab />} />
            <Route path="/lilium/catalog" element={<LiliumCatalogPage />} />
            <Route path="/beauty-personal-care" element={<BeautyPersonalCarePage />} />
            <Route path="/beauty-personal-care/:sku" element={<BeautyPersonalCareDetailPage />} />
            <Route path="/product/:slug" element={<ProductDetailPage />} />
            <Route path="/quiz" element={<BeautyQuizPage />} />
            <Route path="/routine-builder" element={<RoutineBuilderPage />} />
            <Route path="/bridal-studio" element={<BridalStudioPage />} />
            <Route path="/gifting" element={<GiftingPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/order-success" element={<OrderSuccessPage />} />
            <Route path="/order/:orderId" element={<OrderSuccessPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/journal" element={<ContentHubPage />} />
            <Route path="/journal/:slug" element={<ContentHubPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/booking" element={<BookingPage />} />
            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/about" element={<AboutContactPage />} />
            <Route path="/contact" element={<AboutContactPage />} />
            <Route path="/tutorials" element={<TutorialsPage />} />
            <Route path="/404" element={<NotFoundPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </Box>
      <Footer />
      <CartDrawer />
      <SearchOverlay />
      <BeautyAdvisorChatbot />
      <FindMyShadeModal />
      <QuickViewModal />
      <MobileBottomNav />
    </Box>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <StoreProvider>
        <BrowserRouter>
          <SeoHead />
          <ScrollToTop />
          <AppRoutes />
        </BrowserRouter>
      </StoreProvider>
    </ThemeProvider>
  );
};

export default App;
