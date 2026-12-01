import React, { Component, lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useParams, Link, useLocation, Outlet, Navigate } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import ScrollToTop from './components/ScrollToTop';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import { AuthProvider } from './context/AuthContext';
import { WishlistProvider } from './context/WishlistContext';
import { CartProvider } from './context/CartContext';
import { ShopProvider } from './context/ShopContext';
import WhatsAppFloat from './components/WhatsAppFloat';
import MiniCartDrawer from './components/cart/MiniCartDrawer';
import CartToast from './components/cart/CartToast';
import SoldOutModal from './components/cart/SoldOutModal';
import BrandLoader from './components/common/BrandLoader';

// Critical First-Paint Pages
import HomePage from './pages/HomePage';

// Resilient Lazy Loader with auto-recovery on new deployment chunk updates
function lazyWithRetry(componentImport) {
  return lazy(async () => {
    try {
      return await componentImport();
    } catch (error) {
      console.warn('Lazy chunk import failed, checking deployment state:', error);
      const isChunkOrCssError =
        error?.message?.includes('Unable to preload CSS') ||
        error?.message?.includes('Failed to fetch dynamically imported module') ||
        error?.message?.includes('Loading chunk') ||
        error?.name === 'ChunkLoadError';

      const lastReload = sessionStorage.getItem('chunk_retry_reload');
      const now = Date.now();
      if (isChunkOrCssError && (!lastReload || now - Number(lastReload) > 8000)) {
        sessionStorage.setItem('chunk_retry_reload', String(now));
        window.location.reload();
        return new Promise(() => { });
      }
      throw error;
    }
  });
}

// Lazy Loaded Non-Critical & Heavy Routes for Ultra-Fast Initial Load Time
const ShopPage = lazyWithRetry(() => import('./pages/ShopPage'));
const NewArrivalsPage = lazyWithRetry(() => import('./pages/NewArrivalsPage'));
const SalePage = lazyWithRetry(() => import('./pages/SalePage'));
const AboutPage = lazyWithRetry(() => import('./pages/AboutPage'));
const AccessoriesPage = lazyWithRetry(() => import('./pages/AccessoriesPage'));
const ProductPage = lazyWithRetry(() => import('./pages/ProductPage'));
const CartPage = lazyWithRetry(() => import('./pages/CartPage'));
const CheckoutPage = lazyWithRetry(() => import('./pages/CheckoutPage'));
const OrderConfirmationPage = lazyWithRetry(() => import('./pages/OrderConfirmationPage'));
const WishlistPage = lazyWithRetry(() => import('./pages/WishlistPage'));
const ShippingPolicyPage = lazyWithRetry(() => import('./pages/ShippingPolicyPage'));
const ReturnsPolicyPage = lazyWithRetry(() => import('./pages/ReturnsPolicyPage'));
const PrivacyPolicyPage = lazyWithRetry(() => import('./pages/PrivacyPolicyPage'));
const TermsPage = lazyWithRetry(() => import('./pages/TermsPage'));
const TrackOrderPage = lazyWithRetry(() => import('./pages/TrackOrderPage'));
const NotFoundPage = lazyWithRetry(() => import('./pages/NotFoundPage'));

// Auth Pages (Lazy)
const Login = lazyWithRetry(() => import('./pages/Login'));
const Signup = lazyWithRetry(() => import('./pages/Signup'));
const Profile = lazyWithRetry(() => import('./pages/Profile'));
const CompleteProfile = lazyWithRetry(() => import('./pages/CompleteProfile'));
import ProtectedRoute from './components/auth/ProtectedRoute';

// Admin Dashboards (Heaviest chunks - Isolated via Lazy Loading)
const AdminRoute = lazyWithRetry(() => import('./components/auth/AdminRoute'));
const AdminLayout = lazyWithRetry(() => import('./pages/admin/AdminLayout'));
const AdminDashboard = lazyWithRetry(() => import('./pages/admin/AdminDashboard'));
const AdminProducts = lazyWithRetry(() => import('./pages/admin/AdminProducts'));
const AdminProductForm = lazyWithRetry(() => import('./pages/admin/AdminProductForm'));
const AdminOrders = lazyWithRetry(() => import('./pages/admin/AdminOrders'));
const AdminExchanges = lazyWithRetry(() => import('./pages/admin/AdminExchanges'));
const AdminCustomers = lazyWithRetry(() => import('./pages/admin/AdminCustomers'));
const AdminInventory = lazyWithRetry(() => import('./pages/admin/AdminInventory'));
const AdminCoupons = lazyWithRetry(() => import('./pages/admin/AdminCoupons'));
const AdminSettings = lazyWithRetry(() => import('./pages/admin/AdminSettings'));
const AdminReviews = lazyWithRetry(() => import('./pages/admin/AdminReviews'));
const AdminHomepage = lazyWithRetry(() => import('./pages/admin/AdminHomepage'));

// Branded Kinetic Route Fallback Loader
function PageLoadingFallback() {
  return <BrandLoader variant="inline" />;
}

// Resilient ErrorBoundary with automatic cache recovery
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, isChunkError: false };
  }
  static getDerivedStateFromError(error) {
    const msg = error?.message || (typeof error === 'string' ? error : '');
    const isChunkError =
      msg.includes('Unable to preload CSS') ||
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Loading chunk') ||
      error?.name === 'ChunkLoadError';

    return { hasError: true, error, isChunkError };
  }
  componentDidCatch(error, errorInfo) {
    console.error("Global Error Caught:", error, errorInfo);
    const msg = error?.message || '';
    if (
      msg.includes('Unable to preload CSS') ||
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Loading chunk') ||
      error?.name === 'ChunkLoadError'
    ) {
      const lastReload = sessionStorage.getItem('eb_chunk_reload');
      const now = Date.now();
      if (!lastReload || now - Number(lastReload) > 8000) {
        sessionStorage.setItem('eb_chunk_reload', String(now));
        window.location.reload();
      }
    }
  }
  render() {
    if (this.state.hasError) {
      if (this.state.isChunkError) {
        return (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '70vh',
            padding: '24px',
            textAlign: 'center',
            fontFamily: 'var(--font-body, system-ui, sans-serif)'
          }}>
            <BrandLoader variant="compact" />
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
              Updating to latest version...
            </h3>
            <p style={{ fontSize: '14px', color: '#64748b', maxWidth: '380px', marginBottom: '20px' }}>
              A newer version of Brothers Outfit was just deployed. Refreshing automatically.
            </p>
            <button
              onClick={() => {
                sessionStorage.removeItem('eb_chunk_reload');
                window.location.reload();
              }}
              style={{
                background: '#0f172a',
                color: '#fff',
                padding: '10px 24px',
                borderRadius: '8px',
                border: 'none',
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer'
              }}
            >
              Refresh Now
            </button>
          </div>
        );
      }

      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '70vh',
          padding: '24px',
          textAlign: 'center',
          fontFamily: 'var(--font-body, system-ui, sans-serif)'
        }}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
            Something went wrong
          </h2>
          <p style={{ fontSize: '14px', color: '#64748b', maxWidth: '400px', marginBottom: '20px' }}>
            Please try refreshing the page. If the issue persists, our support team is available.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              background: '#0f172a',
              color: '#fff',
              padding: '10px 24px',
              borderRadius: '8px',
              border: 'none',
              fontWeight: 600,
              fontSize: '14px',
              cursor: 'pointer'
            }}
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Route-level ErrorBoundary that resets gracefully when navigating to another URL
class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.warn('[Route Error Intercepted]:', error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    if (this.props.pathname !== prevProps.pathname && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '60vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '40px 20px',
          textAlign: 'center',
          fontFamily: 'var(--font-body, system-ui, sans-serif)'
        }}>
          <h2 style={{ fontSize: '22px', fontWeight: 700, color: '#111827', marginBottom: '8px' }}>
            Content Temporarily Unavailable
          </h2>
          <p style={{ color: '#64748b', fontSize: '14px', maxWidth: '420px', marginBottom: '24px' }}>
            A temporary issue occurred while loading this section. You can retry or browse the collection.
          </p>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              style={{
                padding: '10px 22px',
                background: '#111827',
                color: '#fff',
                borderRadius: '6px',
                border: 'none',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer'
              }}
            >
              Try Again
            </button>
            <Link
              to="/shop"
              onClick={() => this.setState({ hasError: false, error: null })}
              style={{
                padding: '10px 22px',
                background: '#f1f5f9',
                color: '#111827',
                borderRadius: '6px',
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: '13px'
              }}
            >
              Explore Shop
            </Link>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RouteLayout() {
  const location = useLocation();
  return (
    <>
      <ScrollToTop />
      <div key={location.pathname} className="page-transition">
        <RouteErrorBoundary pathname={location.pathname}>
          <Suspense fallback={<PageLoadingFallback />}>
            <Outlet />
          </Suspense>
        </RouteErrorBoundary>
      </div>
    </>
  );
}


function AppContent() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');
  const [hasPreSplash] = useState(() =>
    typeof document !== 'undefined' && Boolean(document.getElementById('app-splash-loader'))
  );
  const [splashDone, setSplashDone] = useState(() => isAdmin || hasPreSplash);

  // Coordinate smooth exit of the instant index.html brand splash once React mounts
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const preSplash = document.getElementById('app-splash-loader');
    if (!preSplash) return undefined;

    if (isAdmin) {
      preSplash.remove();
      return undefined;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const minHoldMs = reducedMotion ? 120 : 1150;
    const fadeMs = reducedMotion ? 150 : 420;
    const startedAt = Number(window.__SPLASH_START__) || Date.now();
    const remainingMs = Math.max(0, minHoldMs - (Date.now() - startedAt));

    const exitTimer = window.setTimeout(() => {
      preSplash.classList.add('brand-loader--exiting');
    }, remainingMs);

    const removeTimer = window.setTimeout(() => {
      preSplash.remove();
    }, remainingMs + fadeMs);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(removeTimer);
    };
  }, [isAdmin]);

  return (
    <>
      {!isAdmin && !splashDone && (
        <BrandLoader variant="splash" onComplete={() => setSplashDone(true)} />
      )}
      {!isAdmin && <Navbar />}
      <main>
        <Routes>
          <Route element={<RouteLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/new-arrivals" element={<NewArrivalsPage />} />
            <Route path="/accessories" element={<AccessoriesPage />} />
            <Route path="/sale" element={<SalePage />} />

            <Route path="/about" element={<AboutPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/order-confirmation/:orderId" element={<OrderConfirmationPage />} />
            <Route path="/track-order" element={<TrackOrderPage />} />
            <Route path="/track-order/:orderId" element={<TrackOrderPage />} />

            {/* Policy & Legal Routes */}
            <Route path="/shipping" element={<ShippingPolicyPage />} />
            <Route path="/returns" element={<ReturnsPolicyPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsPage />} />

            {/* Standard Auth Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            {/* Protected Logged-in specific routes */}
            <Route path="/profile" element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            } />
            <Route path="/complete-profile" element={
              <ProtectedRoute>
                <CompleteProfile />
              </ProtectedRoute>
            } />
            <Route path="/exchanges" element={<Navigate to="/profile?tab=exchanges" replace />} />

            <Route path="/product/:slug" element={<ProductPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Admin Routes */}
          <Route path="/admin" element={
            <Suspense fallback={<PageLoadingFallback />}>
              <AdminRoute><AdminLayout /></AdminRoute>
            </Suspense>
          }>
            <Route index element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="products/new" element={<AdminProductForm />} />
            <Route path="products/:id/edit" element={<AdminProductForm />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="exchanges" element={<AdminExchanges />} />
            <Route path="customers" element={<AdminCustomers />} />
            <Route path="inventory" element={<AdminInventory />} />
            <Route path="coupons" element={<AdminCoupons />} />
            <Route path="homepage" element={<AdminHomepage />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="reviews" element={<AdminReviews />} />
          </Route>

        </Routes>
      </main>
      {!isAdmin && <Footer />}
      {!isAdmin && <MiniCartDrawer />}
      {!isAdmin && <CartToast />}
      {!isAdmin && <SoldOutModal />}
      {!isAdmin && <WhatsAppFloat />}
    </>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <WishlistProvider>
          <CartProvider>
            <ShopProvider>
              <BrowserRouter>
                <AppContent />
              </BrowserRouter>
            </ShopProvider>
          </CartProvider>
        </WishlistProvider>
      </AuthProvider>
      <Analytics />
    </ErrorBoundary>
  );
}

export default App;
