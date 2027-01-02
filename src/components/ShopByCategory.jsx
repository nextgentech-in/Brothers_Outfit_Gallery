import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getOptimizedImageSrcSet, optimizeImage } from '../utils/imageUtils';
import './ShopByCategory.css';

// Storefront category priority order:
// Desktop (>768px): all categories in 1 horizontal row
// Mobile (<=768px): slides of a 3x3 grid (9, 9)
const CATEGORY_DISPLAY_ORDER = [
  'Kurta',
  'Kurta With Koti',
  'Shirts',
  'T-Shirts',
  'Polo T-Shirts',
  'FULL SLEEVE T SHIRT',
  'FULL SLEEVE POLO T SHIRT',
  'DROP SHOULDER T SHIRT',
  'Jeans',
  'Trousers',
  'Cargo Pants',
  'Formal Pant',
  'Track Pant',
  'Pyjama',
  'Undergarments',
  'Socks',
  'HANDKERCHIEF',
  'GOGGLES',
  'Perfumes',
  'Attar',
  'Deo',
];

const CATEGORY_FALLBACK_IMAGES = {
  Kurta: '/images/category-rail/kurta-cutout.webp?v=20261223',
  'Kurta With Koti': '/images/category-rail/kurta-with-koti-cutout.webp?v=20261223',
  Shirts: '/images/category-rail/shirts-cutout-v2.webp?v=20261223',
  'T-Shirts': '/images/category-rail/tshirts-cutout.webp?v=20261223',
  'Polo T-Shirts': '/images/category-rail/polo-tshirts-cutout.webp?v=20261223',
  'FULL SLEEVE T SHIRT': '/images/category-rail/full-sleeve-tshirt-cutout.webp?v=20261223',
  'FULL SLEEVE POLO T SHIRT': '/images/category-rail/full-sleeve-polo-tshirt-cutout.webp?v=20261223',
  'DROP SHOULDER T SHIRT': '/images/category-rail/drop-shoulder-tshirt-cutout.webp',
  Jeans: '/images/category-rail/jeans-cutout.webp',
  Trousers: '/images/category-rail/trousers-cutout.webp',
  'Cargo Pants': '/images/category-rail/cargo-pants-cutout.webp',
  'Formal Pant': '/images/category-rail/formal-pant-cutout.webp',
  'Track Pant': '/images/category-rail/track-pant-cutout.webp',
  Pyjama: '/images/category-rail/pajamas-cutout.webp',
  Undergarments: '/images/category-rail/undergarments-cutout.webp',
  Socks: '/images/category-rail/socks-cutout.webp',
  HANDKERCHIEF: '/images/category-rail/accessories-cutout.webp',
  GOGGLES: '/images/category-rail/sunglasses-cutout.webp',
  Perfumes: '/images/category-rail/perfumes-cutout.webp',
  Attar: '/images/category-rail/attar-cutout.webp',
  Deo: '/images/category-rail/deo-cutout.webp',
};

const SLIDE_SIZE = 9;
const AUTO_SLIDE_INTERVAL_MS = 2000;
const DESKTOP_SCROLL_DURATION_MS = 480;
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

  const slides = useMemo(() => {
    const chunks = [];
    for (let i = 0; i < CURATED_CATEGORIES.length; i += SLIDE_SIZE) {
      chunks.push(CURATED_CATEGORIES.slice(i, i + SLIDE_SIZE));
    }
    return chunks;
  }, []);

  const totalSlides = slides.length;
  const isPaused = isHovered || isFocused || isInteracting || isPageHidden;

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

  useEffect(() => () => cancelDesktopAnimation(), [cancelDesktopAnimation]);

  // Smoothly animate desktop 1-row horizontal scroll to a target offset
  const animateDesktopScrollTo = useCallback(
    (targetLeft) => {
      const rail = desktopRailRef.current;
      if (!rail) return;
      cancelDesktopAnimation();

      const startLeft = rail.scrollLeft;
      if (Math.abs(targetLeft - startLeft) < 2) return;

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
    },
    [cancelDesktopAnimation]
  );

  // Infinite 2-second auto-advance:
  // Mobile: 3-slide carousel (Slide 1 -> Slide 2 -> Slide 3 -> Slide 1)
  // Desktop: 1-row horizontal rail scrolling smoothly across all categories and wrapping cleanly
  useEffect(() => {
    if (isPaused || prefersReducedMotion) {
      return undefined;
    }

    if (isMobileView) {
      if (totalSlides <= 1) return undefined;
      const intervalId = window.setInterval(() => {
        setActiveSlide((prev) => (prev + 1) % totalSlides);
      }, AUTO_SLIDE_INTERVAL_MS);
      return () => window.clearInterval(intervalId);
    }

    const intervalId = window.setInterval(() => {
      const rail = desktopRailRef.current;
      if (!rail) return;
      const maxScrollLeft = rail.scrollWidth - rail.clientWidth;
      if (maxScrollLeft <= 4) return;

      const stepPx = Math.max(260, Math.round(rail.clientWidth * 0.72));
      const nextLeft =
        rail.scrollLeft >= maxScrollLeft - 8
          ? 0
          : Math.min(maxScrollLeft, rail.scrollLeft + stepPx);

      animateDesktopScrollTo(nextLeft);
    }, AUTO_SLIDE_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [isPaused, prefersReducedMotion, isMobileView, totalSlides, animateDesktopScrollTo]);

  const goToSlide = useCallback(
    (nextSlide) => {
      const wrapped = ((nextSlide % totalSlides) + totalSlides) % totalSlides;
      setActiveSlide(wrapped);
    },
    [totalSlides]
  );

  // Mobile horizontal trackpad/wheel support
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

  // Desktop: support Shift+Wheel and cancel auto-animation on manual horizontal scroll
  useEffect(() => {
    if (isMobileView) return undefined;
    const rail = desktopRailRef.current;
    if (!rail) return undefined;

    const handleWheel = (event) => {
      if (Math.abs(event.deltaX) > 2) {
        cancelDesktopAnimation();
      } else if (event.shiftKey && Math.abs(event.deltaY) > 2) {
        event.preventDefault();
        cancelDesktopAnimation();
        rail.scrollLeft += event.deltaY;
      }
    };

    rail.addEventListener('wheel', handleWheel, { passive: false });
    return () => rail.removeEventListener('wheel', handleWheel);
  }, [isMobileView, cancelDesktopAnimation]);

  // Desktop arrow buttons: the rail's scrollbar is hidden and plain wheel scrolls
  // the page, so these are how mouse users reach the categories off screen.
  const scrollDesktopBy = useCallback(
    (direction) => {
      const rail = desktopRailRef.current;
      if (!rail) return;
      const maxScrollLeft = rail.scrollWidth - rail.clientWidth;
      if (maxScrollLeft <= 4) return;
      const stepPx = Math.max(260, Math.round(rail.clientWidth * 0.72));
      let nextLeft;
      if (direction > 0) {
        nextLeft = rail.scrollLeft >= maxScrollLeft - 8 ? 0 : Math.min(maxScrollLeft, rail.scrollLeft + stepPx);
      } else {
        nextLeft = rail.scrollLeft <= 8 ? maxScrollLeft : Math.max(0, rail.scrollLeft - stepPx);
      }
      animateDesktopScrollTo(nextLeft);
    },
    [animateDesktopScrollTo]
  );

  // Desktop mouse click-and-drag horizontal scroll
  const handleDesktopMouseDown = useCallback(
    (event) => {
      if (event.button !== 0 || isMobileView) return;
      const rail = desktopRailRef.current;
      if (!rail) return;

      cancelDesktopAnimation();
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
        rail.scrollBy({ left: step, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        cancelDesktopAnimation();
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
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToSlide(activeSlide + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToSlide(activeSlide - 1);
      }
    },
    [activeSlide, goToSlide]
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
          /* Mobile: 3-column × 3-row 3-slide horizontal carousel */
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
            <span className="sr-only" aria-live={isPaused ? 'polite' : 'off'}>
              Showing category slide {activeSlide + 1} of {totalSlides}
            </span>

            <div className="sbc-carousel-viewport" ref={mobileViewportRef}>
              <div className="sbc-carousel-track" style={trackStyle}>
                {slides.map((slideCategories, slideIndex) => {
                  const isPartialSlide = slideCategories.length < 3;
                  return (
                    <div
                      key={`slide-${slideIndex}`}
                      className={`sbc-slide${isPartialSlide ? ' sbc-slide--centered' : ''}`}
                      role="group"
                      aria-roledescription="slide"
                      aria-label={`Categories ${slideIndex + 1} of ${totalSlides}`}
                      aria-hidden={slideIndex !== activeSlide}
                      onFocus={() => setActiveSlide(slideIndex)}
                    >
                      <div
                        className={`sbc-grid${isPartialSlide ? ' sbc-grid--centered' : ''}`}
                        role="list"
                      >
                        {slideCategories.map(renderCategoryCard)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Desktop: All categories in 1 horizontal scrolling row */
          <div
            className="sbc-rail-wrap"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            <button
              type="button"
              className="sbc-rail-arrow sbc-rail-arrow--prev"
              aria-label="Previous categories"
              onClick={() => scrollDesktopBy(-1)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
            </button>
            <div
              ref={desktopRailRef}
              className={`sbc-grid sbc-desktop-rail${isAnimatingDesktop ? ' sbc-rail--animating' : ''}`}
              role="list"
              aria-label="Product categories"
              onFocusCapture={handleFocusCapture}
              onBlurCapture={handleBlurCapture}
              onMouseDown={handleDesktopMouseDown}
              onKeyDown={handleDesktopKeyDown}
            >
              {CURATED_CATEGORIES.map(renderCategoryCard)}
            </div>
            <button
              type="button"
              className="sbc-rail-arrow sbc-rail-arrow--next"
              aria-label="Next categories"
              onClick={() => scrollDesktopBy(1)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
            </button>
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
