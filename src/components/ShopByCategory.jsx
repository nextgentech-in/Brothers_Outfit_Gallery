import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getOptimizedImageSrcSet, optimizeImage } from '../utils/imageUtils';
import './ShopByCategory.css';

// Exact storefront display priority:
// Slide 1 (1-9): Kurta, Shirts, T-Shirts, Jeans, Trousers, Jackets, Hoodies, Shorts, Ethnic Wear
// Slide 2 (10-15): Perfumes, Wallets, Belts, Sunglasses, Caps, Slippers
const CATEGORY_DISPLAY_ORDER = [
  'Kurta',
  'Shirts',
  'T-Shirts',
  'Jeans',
  'Trousers',
  'Jackets',
  'Hoodies',
  'Shorts',
  'Ethnic Wear',
  'Perfumes',
  'Wallets',
  'Belts',
  'Sunglasses',
  'Caps',
  'Slippers',
];

const CATEGORY_FALLBACK_IMAGES = {
  Kurta: '/images/category-rail/kurta-cutout.png',
  Shirts: '/images/category-rail/shirts-cutout-v2.png',
  'T-Shirts': '/images/category-rail/tshirts-cutout.png',
  Jeans: '/images/category-rail/jeans-cutout.png',
  Trousers: '/images/category-rail/trousers-cutout.png',
  Jackets: '/images/category-rail/jackets-cutout.png',
  Hoodies: '/images/category-rail/hoodies-cutout.png',
  Shorts: '/images/category-rail/shorts-cutout.png',
  'Ethnic Wear': '/images/category-rail/ethnic-wear-cutout.png',
  Perfumes: '/images/category-rail/perfumes-cutout.png',
  Wallets: '/images/category-rail/wallets-cutout.png',
  Belts: '/images/category-rail/belts-cutout.png',
  Sunglasses: '/images/category-rail/sunglasses-cutout.png',
  Caps: '/images/category-rail/caps-cutout.png',
  Slippers: '/images/category-rail/slippers-cutout.png',
};

const SLIDE_1_SIZE = 9;
const AUTO_SLIDE_DELAY_MS = 2000;
const DESKTOP_SCROLL_DURATION_MS = 650;
const SWIPE_THRESHOLD_PX = 40;
const WHEEL_COOLDOWN_MS = 520;
const MOBILE_BREAKPOINT_QUERY = '(max-width: 768px)';

const CURATED_CATEGORIES = CATEGORY_DISPLAY_ORDER.map((name) => ({
  name,
  imageUrl: CATEGORY_FALLBACK_IMAGES[name],
  fallbackImage: CATEGORY_FALLBACK_IMAGES[name],
}));

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export default function ShopByCategory() {
  const [isMobileView, setIsMobileView] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
      : false
  );
  const [activeSlide, setActiveSlide] = useState(0);
  const [hasAutoSlid, setHasAutoSlid] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [isAnimatingDesktop, setIsAnimatingDesktop] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [dragOffset, setDragOffset] = useState(0);

  const mobileViewportRef = useRef(null);
  const desktopRailRef = useRef(null);
  const desktopAnimRafRef = useRef(null);
  const desktopDragRef = useRef({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const mobileDragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    deltaX: 0,
    isHorizontal: null,
  });
  const didSwipeRef = useRef(false);
  const wheelLockUntilRef = useRef(0);

  const slides = useMemo(
    () => [
      CURATED_CATEGORIES.slice(0, SLIDE_1_SIZE),
      CURATED_CATEGORIES.slice(SLIDE_1_SIZE),
    ],
    []
  );

  const totalSlides = slides.length;
  const isPaused = isHovered || isFocused || isInteracting || isPageHidden;

  // Sync mobile vs desktop breakpoint
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
    const handleChange = (event) => setIsMobileView(event.matches);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  // Respect user's reduced-motion preference
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event) => setPrefersReducedMotion(event.matches);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  // Pause auto-sliding when the browser tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const handleVisibilityChange = () => setIsPageHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const cancelDesktopAnimation = useCallback(() => {
    if (desktopAnimRafRef.current !== null) {
      window.cancelAnimationFrame(desktopAnimRafRef.current);
      desktopAnimRafRef.current = null;
      setIsAnimatingDesktop(false);
    }
  }, []);

  // Cleanup any running animation on unmount
  useEffect(() => () => cancelDesktopAnimation(), [cancelDesktopAnimation]);

  // One-time automatic horizontal advance after 2 seconds (Desktop: scroll 1-row rail; Mobile: Slide 1 -> Slide 2)
  useEffect(() => {
    if (hasAutoSlid || isPaused || prefersReducedMotion) {
      return undefined;
    }

    if (isMobileView) {
      if (totalSlides <= 1 || activeSlide !== 0) return undefined;
      const timerId = window.setTimeout(() => {
        setActiveSlide(1);
        setHasAutoSlid(true);
      }, AUTO_SLIDE_DELAY_MS);
      return () => window.clearTimeout(timerId);
    }

    const rail = desktopRailRef.current;
    if (!rail) return undefined;

    const timerId = window.setTimeout(() => {
      const maxScrollLeft = rail.scrollWidth - rail.clientWidth;
      if (maxScrollLeft <= 0) {
        setHasAutoSlid(true);
        return;
      }

      const startLeft = rail.scrollLeft;
      const targetLeft = Math.min(maxScrollLeft, startLeft + Math.round(rail.clientWidth * 0.85));
      if (targetLeft <= startLeft) {
        setHasAutoSlid(true);
        return;
      }

      setHasAutoSlid(true);
      setIsAnimatingDesktop(true);
      const startTime = performance.now();

      const step = (now) => {
        const progress = Math.min(1, (now - startTime) / DESKTOP_SCROLL_DURATION_MS);
        rail.scrollLeft = startLeft + (targetLeft - startLeft) * easeInOutCubic(progress);
        if (progress < 1) {
          desktopAnimRafRef.current = window.requestAnimationFrame(step);
        } else {
          desktopAnimRafRef.current = null;
          setIsAnimatingDesktop(false);
        }
      };

      desktopAnimRafRef.current = window.requestAnimationFrame(step);
    }, AUTO_SLIDE_DELAY_MS);

    return () => window.clearTimeout(timerId);
  }, [hasAutoSlid, isPaused, prefersReducedMotion, isMobileView, totalSlides, activeSlide]);

  const goToSlide = useCallback(
    (nextSlide) => {
      const clamped = Math.max(0, Math.min(totalSlides - 1, nextSlide));
      setActiveSlide(clamped);
      setHasAutoSlid(true);
    },
    [totalSlides]
  );

  // Mobile horizontal wheel/trackpad support
  useEffect(() => {
    if (!isMobileView) return undefined;
    const viewport = mobileViewportRef.current;
    if (!viewport) return undefined;

    const handleWheel = (event) => {
      const horizontalDelta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.shiftKey
            ? event.deltaY
            : 0;

      if (Math.abs(horizontalDelta) <= 10) return;

      if (Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.2 || event.shiftKey) {
        event.preventDefault();
      }

      const now = Date.now();
      if (now < wheelLockUntilRef.current) return;

      if (horizontalDelta > 12 && activeSlide < totalSlides - 1) {
        wheelLockUntilRef.current = now + WHEEL_COOLDOWN_MS;
        goToSlide(activeSlide + 1);
      } else if (horizontalDelta < -12 && activeSlide > 0) {
        wheelLockUntilRef.current = now + WHEEL_COOLDOWN_MS;
        goToSlide(activeSlide - 1);
      }
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [isMobileView, activeSlide, totalSlides, goToSlide]);

  // Desktop: support Shift+Wheel horizontal scroll + cancel auto-scroll on manual wheel
  useEffect(() => {
    if (isMobileView) return undefined;
    const rail = desktopRailRef.current;
    if (!rail) return undefined;

    const handleWheel = (event) => {
      if (Math.abs(event.deltaX) > 2) {
        cancelDesktopAnimation();
        setHasAutoSlid(true);
      } else if (event.shiftKey && Math.abs(event.deltaY) > 2) {
        event.preventDefault();
        cancelDesktopAnimation();
        setHasAutoSlid(true);
        rail.scrollLeft += event.deltaY;
      }
    };

    rail.addEventListener('wheel', handleWheel, { passive: false });
    return () => rail.removeEventListener('wheel', handleWheel);
  }, [isMobileView, cancelDesktopAnimation]);

  // Desktop: support mouse click-and-drag horizontal scrolling so users can drag left/right smoothly
  const handleDesktopMouseDown = useCallback(
    (event) => {
      if (event.button !== 0 || isMobileView) return;
      const rail = desktopRailRef.current;
      if (!rail) return;

      cancelDesktopAnimation();
      setHasAutoSlid(true);
      desktopDragRef.current = {
        active: true,
        startX: event.clientX,
        startScrollLeft: rail.scrollLeft,
        moved: false,
      };
      didSwipeRef.current = false;
      setIsInteracting(true);
    },
    [isMobileView, cancelDesktopAnimation]
  );

  useEffect(() => {
    if (isMobileView) return undefined;

    const handleMouseMove = (event) => {
      const state = desktopDragRef.current;
      const rail = desktopRailRef.current;
      if (!state.active || !rail) return;

      const dx = event.clientX - state.startX;
      if (Math.abs(dx) > 6) {
        state.moved = true;
        didSwipeRef.current = true;
      }
      if (state.moved) {
        rail.scrollLeft = state.startScrollLeft - dx;
      }
    };

    const handleMouseUp = () => {
      if (desktopDragRef.current.active) {
        desktopDragRef.current.active = false;
        setIsInteracting(false);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isMobileView]);

  const handleDesktopKeyDown = useCallback(
    (event) => {
      const rail = desktopRailRef.current;
      if (!rail) return;
      const step = Math.round(rail.clientWidth * 0.45);
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        cancelDesktopAnimation();
        setHasAutoSlid(true);
        rail.scrollBy({ left: step, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        cancelDesktopAnimation();
        setHasAutoSlid(true);
        rail.scrollBy({ left: -step, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      }
    },
    [cancelDesktopAnimation, prefersReducedMotion]
  );

  // Mobile touch handlers
  const handleTouchStart = useCallback((event) => {
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    mobileDragRef.current = {
      active: true,
      startX: touch.clientX,
      startY: touch.clientY,
      deltaX: 0,
      isHorizontal: null,
    };
    didSwipeRef.current = false;
    setIsInteracting(true);
  }, []);

  const handleTouchMove = useCallback(
    (event) => {
      const state = mobileDragRef.current;
      if (!state.active || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;

      if (state.isHorizontal === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        state.isHorizontal = Math.abs(dx) > Math.abs(dy);
      }

      if (!state.isHorizontal) return;

      state.deltaX = dx;
      const atStartEdge = activeSlide === 0 && dx > 0;
      const atEndEdge = activeSlide === totalSlides - 1 && dx < 0;
      setDragOffset(atStartEdge || atEndEdge ? dx * 0.25 : dx);
    },
    [activeSlide, totalSlides]
  );

  const handleTouchEnd = useCallback(() => {
    const state = mobileDragRef.current;
    if (!state.active) return;

    if (state.isHorizontal && Math.abs(state.deltaX) > SWIPE_THRESHOLD_PX) {
      if (state.deltaX < 0 && activeSlide < totalSlides - 1) {
        goToSlide(activeSlide + 1);
        didSwipeRef.current = true;
      } else if (state.deltaX > 0 && activeSlide > 0) {
        goToSlide(activeSlide - 1);
        didSwipeRef.current = true;
      }
    }

    mobileDragRef.current = {
      active: false,
      startX: 0,
      startY: 0,
      deltaX: 0,
      isHorizontal: null,
    };
    setDragOffset(0);
    setIsInteracting(false);
  }, [activeSlide, totalSlides, goToSlide]);

  const handleFocusCapture = useCallback(() => {
    setIsFocused(true);
  }, []);

  const handleBlurCapture = useCallback((event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsFocused(false);
    }
  }, []);

  const handleMobileKeyDown = useCallback(
    (event) => {
      if (event.key === 'ArrowRight' && activeSlide < totalSlides - 1) {
        event.preventDefault();
        goToSlide(activeSlide + 1);
      } else if (event.key === 'ArrowLeft' && activeSlide > 0) {
        event.preventDefault();
        goToSlide(activeSlide - 1);
      }
    },
    [activeSlide, totalSlides, goToSlide]
  );

  const handleCardClick = useCallback((event) => {
    if (didSwipeRef.current) {
      event.preventDefault();
      didSwipeRef.current = false;
    }
  }, []);

  const trackStyle = useMemo(
    () => ({
      transform: `translate3d(calc(-${activeSlide * 100}% + ${dragOffset}px), 0, 0)`,
      transition: dragOffset !== 0 || prefersReducedMotion ? 'none' : undefined,
    }),
    [activeSlide, dragOffset, prefersReducedMotion]
  );

  const renderCategoryCard = (cat) => (
    <Link
      key={cat.name}
      to={`/shop?category=${encodeURIComponent(cat.name)}`}
      className="sbc-card"
      role="listitem"
      aria-label={`Shop ${cat.name}`}
      draggable={false}
      onClick={handleCardClick}
    >
      <img
        src={optimizeImage(cat.imageUrl, { width: 480, quality: 78 })}
        srcSet={getOptimizedImageSrcSet(cat.imageUrl, [240, 360, 480], 78)}
        sizes="(max-width: 768px) 30vw, 258px"
        alt={`${cat.name} collection`}
        className="sbc-card-bg"
        loading="eager"
        decoding="async"
        draggable={false}
        onError={(e) => {
          const image = e.currentTarget;
          if (cat.fallbackImage && image.dataset.fallbackApplied !== 'true') {
            image.dataset.fallbackApplied = 'true';
            image.src = cat.fallbackImage;
            image.removeAttribute('srcset');
            return;
          }
          image.style.opacity = '0';
        }}
      />
      <div className="sbc-card-info">
        <span className="sbc-card-name">{cat.name.toUpperCase()}</span>
      </div>
    </Link>
  );

  return (
    <section className="sbc-section" aria-label="Shop by Category">
      <div className="sbc-container">
        {/* Section Heading */}
        <div className="sbc-heading">
          <span className="sbc-heading-eyebrow">SHOP BY</span>
          <h2 className="sbc-heading-title">CATEGORY</h2>
          <div className="sbc-heading-line" aria-hidden="true" />
        </div>

        {isMobileView ? (
          /* Mobile: 3-column grid with one-time horizontal slide & touch swipe back */
          <div
            className="sbc-carousel"
            role="region"
            aria-roledescription="carousel"
            aria-label="Product categories"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onFocusCapture={handleFocusCapture}
            onBlurCapture={handleBlurCapture}
            onKeyDown={handleMobileKeyDown}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
          >
            <span className="sr-only" aria-live={hasAutoSlid ? 'polite' : 'off'}>
              Showing category page {activeSlide + 1} of {totalSlides}
            </span>

            <div className="sbc-carousel-viewport" ref={mobileViewportRef}>
              <div className="sbc-carousel-track" style={trackStyle}>
                {slides.map((slideCategories, slideIndex) => (
                  <div
                    key={`slide-${slideIndex}`}
                    className="sbc-slide"
                    role="group"
                    aria-roledescription="slide"
                    aria-label={`Categories ${slideIndex + 1} of ${totalSlides}`}
                    aria-hidden={slideIndex !== activeSlide}
                    onFocus={() => goToSlide(slideIndex)}
                  >
                    <div className="sbc-grid" role="list">
                      {slideCategories.map(renderCategoryCard)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Desktop: all 15 categories in 1 horizontal row with one-time auto scroll & left/right scroll */
          <div
            ref={desktopRailRef}
            className={`sbc-grid sbc-desktop-rail${isAnimatingDesktop ? ' sbc-rail--animating' : ''}`}
            role="list"
            aria-label="Product categories"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onFocusCapture={handleFocusCapture}
            onBlurCapture={handleBlurCapture}
            onMouseDown={handleDesktopMouseDown}
            onKeyDown={handleDesktopKeyDown}
          >
            {CURATED_CATEGORIES.map(renderCategoryCard)}
          </div>
        )}

        {/* Shop All CTA */}
        <div className="sbc-footer">
          <Link to="/shop" className="sbc-shop-all-btn">
            SHOP ALL
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
            </svg>
          </Link>
        </div>
      </div>
    </section>
  );
}
