import { useEffect, useState } from 'react';
import './BrandLoader.css';

/**
 * SNITCH-inspired kinetic logo loader built around the Brother's Outfit Gallery
 * gold monogram and wordmark.
 *
 * - variant="splash": Full-viewport entrance preloader shown briefly on initial load.
 * - variant="inline": Continuous route/section loader for Suspense fallbacks.
 */
export default function BrandLoader({
  variant = 'inline',
  durationMs = 1150,
  onComplete,
}) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (variant !== 'splash') return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdMs = reducedMotion ? 120 : durationMs;
    const fadeMs = reducedMotion ? 150 : 420;

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, holdMs);

    const doneTimer = window.setTimeout(() => {
      if (onComplete) onComplete();
    }, holdMs + fadeMs);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [variant, durationMs, onComplete]);

  return (
    <div
      className={`brand-loader brand-loader--${variant}${exiting ? ' brand-loader--exiting' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Brother's Outfit Gallery"
    >
      <div className="brand-loader__inner">
        <div className="brand-loader__mark-wrap">
          <svg
            className="brand-loader__svg"
            viewBox="0 0 264 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Animated B Monogram Loops */}
            <path
              className="brand-loader__b-top"
              d="M 14 11 h 15 a 9.5 9.5 0 0 1 0 19 h -15 z"
              stroke="#B88A2E"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              className="brand-loader__b-bottom"
              d="M 14 34 h 15 a 9.5 9.5 0 0 1 0 19 h -15 z"
              stroke="#B88A2E"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Vertical Divider */}
            <line
              className="brand-loader__divider"
              x1="46"
              y1="11"
              x2="46"
              y2="53"
              stroke="#111111"
              strokeWidth="1.5"
              strokeOpacity="0.82"
            />

            {/* Masked Wordmark Reveal */}
            <g className="brand-loader__wordmark">
              <text
                className="brand-loader__title"
                x="60"
                y="35"
                fill="#111111"
                fontSize="24"
                fontWeight="500"
                letterSpacing="3.5"
              >
                BROTHER&apos;S
              </text>
              <text
                className="brand-loader__subtitle"
                x="62"
                y="51"
                fill="#111111"
                fillOpacity="0.78"
                fontSize="9.5"
                fontWeight="600"
                letterSpacing="4.6"
              >
                OUTFIT GALLERY
              </text>
            </g>
          </svg>
        </div>

        {/* Minimal Kinetic Gold Progress Sweeper */}
        <div className="brand-loader__track" aria-hidden="true">
          <span className="brand-loader__bar" />
        </div>
      </div>
    </div>
  );
}
