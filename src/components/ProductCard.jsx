import { useState, useEffect, useRef, useMemo, memo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getOptimizedImageSrcSet, optimizeImage, getCardImageUrl } from '../utils/imageUtils';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import { getAvailableProductSizes, getAvailableStock } from '../utils/productUtils';
import { flyProductToCart } from '../utils/cartFlyAnimation';
import { getColorSwatchStyle, getInStockColorOptions } from '../utils/productColors';
import { imageUrlOf, sortColorImages } from '../utils/colorImages';
import './ProductCard.css';



/**
 * Calculates the offer price based on compareAtPrice (base) and offer discount.
 * If compareAtPrice is null, uses price as base.
 */
function getOfferPrice(product) {
  const base = product.mrp || product.compareAtPrice || product.salePrice || product.price;
  return Math.round(base * (1 - product.offer_discount_percentage / 100));
}

/**
 * Checks if an offer is currently active.
 */
function isOfferActive(product) {
  if (!product.offer_enabled) return false;
  const now = new Date();
  const start = product.offer_start_at ? new Date(product.offer_start_at) : null;
  const end = product.offer_end_at ? new Date(product.offer_end_at) : null;
  if (start && now < start) return false;
  if (end && now > end) return false;
  return true;
}

/**
 * Returns remaining time string for an offer.
 */
function useCountdown(endDateStr) {
  const [remaining, setRemaining] = useState('');

  useEffect(() => {
    if (!endDateStr) return;

    function update() {
      const now = new Date();
      const end = new Date(endDateStr);
      const diff = end - now;

      if (diff <= 0) {
        setRemaining('');
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

      if (days > 0) {
        setRemaining(`${days}D ${String(hours).padStart(2, '0')}H LEFT`);
      } else if (hours > 0) {
        setRemaining(`${hours}H ${String(minutes).padStart(2, '0')}M LEFT`);
      } else {
        setRemaining(`${minutes}M LEFT`);
      }
    }

    update();
    const interval = setInterval(update, 60000); // Update every minute
    return () => clearInterval(interval);
  }, [endDateStr]);

  return remaining;
}

function ProductCard({ product, onAddToCart, showNewBadge = false, showOffer = false, priority = false }) {
  const navigate = useNavigate();
  const { currentUser } = useAuth() || {};
  const { addToCart: contextAddToCart, buyNowDirect } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist() || {};
  const [selectedSize, setSelectedSize] = useState(null);
  const [sizePrompt, setSizePrompt] = useState(false);
  const [selectedColor, setSelectedColor] = useState(null);
  const colorOptions = useMemo(() => getInStockColorOptions(product), [product]);
  const totalStock = product.variants?.length > 0
    ? product.variants.reduce((acc, v) => acc + getAvailableStock(v), 0)
    : getAvailableStock(product);
  
  // Strictly filter out discontinued and 0-stock sizes (matches ProductInfo)
  const availableSizes = getAvailableProductSizes(product, selectedColor);

  const isOutOfStock = totalStock <= 0 || product.active === false || product.isDeleted === true || (product.variants?.length > 0 && availableSizes.length === 0);
  const inWishlist = isInWishlist ? isInWishlist(product.id) : false;
  const hasMultipleSizes = availableSizes.length > 1;
  const needsSizeSelection = hasMultipleSizes && !selectedSize;

  // Auto-sync selected size if available sizes change
  useEffect(() => {
    if (selectedSize && !availableSizes.includes(selectedSize)) {
      setSelectedSize(availableSizes.length === 1 ? availableSizes[0] : null);
    }
  }, [availableSizes, selectedSize]);

  // Offer logic
  const offerActive = showOffer && isOfferActive(product);
  const offerPrice = offerActive ? getOfferPrice(product) : null;
  const countdown = useCountdown(offerActive ? product.offer_end_at : null);

  // Price display logic routing to new schema (mrp/salePrice) fallback legacy (compareAt/price)
  const defaultFrontVariant = product.variants?.find(v => v.isDefaultPrice);
  const defaultFrontPrice = (defaultFrontVariant?.price !== undefined && defaultFrontVariant?.price !== '' && !isNaN(Number(defaultFrontVariant?.price)))
    ? Number(defaultFrontVariant.price)
    : (defaultFrontVariant?.salePrice !== undefined && defaultFrontVariant?.salePrice !== '' && !isNaN(Number(defaultFrontVariant?.salePrice))
        ? Number(defaultFrontVariant.salePrice)
        : null);

  const baseMrp = product.mrp || product.compareAtPrice || 0;
  const baseSale = defaultFrontPrice !== null ? defaultFrontPrice : (product.salePrice || product.price || 0);

  // Selected size-wise price if applicable
  const sameColorName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const matchedVariant = selectedSize && product.variants
    ? product.variants.find(v => v.size === selectedSize && (!selectedColor || !v.color || sameColorName(v.color, selectedColor)))
      || product.variants.find(v => v.size === selectedSize)
    : null;
  // The colour added to the cart: the one tapped on the card, else the product's first colour.
  const cartColor = selectedColor || colorOptions[0]?.name || product.colors?.[0] || 'Default';
  const variantSale = matchedVariant?.price || matchedVariant?.salePrice;
  const activeProductSale = variantSale ? Number(variantSale) : baseSale;

  const displayPrice = offerActive ? offerPrice : activeProductSale;
  const displayCompare = offerActive ? baseMrp : (baseMrp > displayPrice ? baseMrp : null);
  
  const displayDiscount = offerActive
    ? product.offer_discount_percentage
    : (product.discountPercentage || (displayCompare ? Math.round(((displayCompare - displayPrice) / displayCompare) * 100) : 0));
    
  const hasDiscount = displayCompare && displayCompare > displayPrice;
  const [addedAnimation, setAddedAnimation] = useState(false);

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;
    
    if (needsSizeSelection) {
      setSizePrompt(true);
      setTimeout(() => setSizePrompt(false), 3000);
      return;
    }

    const sizeToUse = selectedSize || defaultFrontVariant?.size || (availableSizes.length > 0 ? availableSizes[0] : 'One Size');
    if (onAddToCart) {
      onAddToCart({
        ...product,
        selectedSize: sizeToUse,
        finalPrice: displayPrice,
      });
    } else {
      contextAddToCart(product, sizeToUse, cartColor, 1, displayPrice);
    }

    // Trigger visual flying animation from this card's image to the navbar cart
    const cardEl = e.currentTarget?.closest('.product-card');
    const imgEl = cardEl?.querySelector('.product-card__image');
    const fallbackImg = imagesList[activeImgIdx] || imagesList[0] || product.image;
    flyProductToCart(imgEl || cardEl || e.currentTarget, fallbackImg);

    setAddedAnimation(true);
    setTimeout(() => setAddedAnimation(false), 1500);
  };

  const executeBuyNow = () => {
    const sizeToUse = selectedSize || defaultFrontVariant?.size || (availableSizes.length > 0 ? availableSizes[0] : 'One Size');
    buyNowDirect(product, sizeToUse, cartColor, 1, displayPrice);
    navigate('/checkout');
  };

  const handleBuyNow = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;
    
    if (needsSizeSelection) {
      setSizePrompt(true);
      setTimeout(() => setSizePrompt(false), 3000);
      return;
    }

    executeBuyNow();
  };

  // Multiple photos support with primary image guaranteed first
  const rawImages = (product.images && product.images.length > 0)
    ? [...product.images]
    : [product.thumbnailUrl || product.image || '/images/hero.png'];

  const primaryTarget = product.thumbnailUrl || null;
  rawImages.sort((a, b) => {
    const aIsPrimary = Boolean(
      (typeof a === 'object' && a !== null && a.isPrimary) ||
      (primaryTarget && (a === primaryTarget || (typeof a === 'object' && a?.url === primaryTarget)))
    );
    const bIsPrimary = Boolean(
      (typeof b === 'object' && b !== null && b.isPrimary) ||
      (primaryTarget && (b === primaryTarget || (typeof b === 'object' && b?.url === primaryTarget)))
    );
    if (aIsPrimary && !bIsPrimary) return -1;
    if (!aIsPrimary && bIsPrimary) return 1;
    return 0;
  });

  const imagesList = rawImages.map(img => (typeof img === 'object' && img !== null && img.url) ? img.url : img).filter(Boolean);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const hasMultipleImages = imagesList.length > 1;

  // Colour dots: up to 6 shown; a longer list shows 5 and a "+N" link to the product page.
  const showColors = colorOptions.length > 1 && !isOutOfStock;
  const visibleColors = colorOptions.length > 6 ? colorOptions.slice(0, 5) : colorOptions;
  const hiddenColorCount = colorOptions.length - visibleColors.length;
  const chooseColor = (colorName) => {
    const next = selectedColor && sameColorName(selectedColor, colorName) ? null : colorName;
    setSelectedColor(next);
    if (!next) { setActiveImgIdx(0); return; }
    // Show the colour's own cover photo when the photos are tagged by colour.
    const coverUrl = imageUrlOf(sortColorImages(rawImages, next)[0]);
    const coverIdx = coverUrl ? imagesList.indexOf(coverUrl) : -1;
    if (coverIdx >= 0) setActiveImgIdx(coverIdx);
  };
  const touchStartX = useRef(null);

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (!touchStartX.current || !hasMultipleImages) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 30) {
      if (diff > 0) {
        setActiveImgIdx((prev) => (prev + 1) % imagesList.length);
      } else {
        setActiveImgIdx((prev) => (prev === 0 ? imagesList.length - 1 : prev - 1));
      }
    }
    touchStartX.current = null;
  };

  // Actual rating display logic
  const productRating = Number(product.rating || product.avgRating || 0);
  const reviewCount = Number(product.reviewsCount || product.reviewCount || (Array.isArray(product.reviews) ? product.reviews.length : 0));

  return (
    <div className={`product-card ${isOutOfStock ? 'product-card--oos' : ''}`}>
      {/* Image with multiple photos scroll option */}
      <div 
        className="product-card__image-wrap"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <Link to={`/product/${product.slug}`} className="product-card__image-link">
          <img
            src={getCardImageUrl(imagesList[activeImgIdx] || imagesList[0], 480)}
            srcSet={getOptimizedImageSrcSet(imagesList[activeImgIdx] || imagesList[0], [320, 480, 640])}
            sizes="(max-width: 480px) 48vw, (max-width: 1024px) 32vw, 290px"
            alt={`${product.name} - View ${activeImgIdx + 1}`}
            className="product-card__image"
            width="480"
            height="600"
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/images/product-tshirt-black.png';
            }}
          />
        </Link>

        {isOutOfStock && (
          <div className="product-card__oos-badge">OUT OF STOCK</div>
        )}

        {/* Badges row */}
        <div className="product-card__badges">
          {showNewBadge && (
            <span className="product-card__new-badge">NEW</span>
          )}
          {hasDiscount && !isOutOfStock && (
            <span className="product-card__discount-badge">
              {displayDiscount}% OFF
            </span>
          )}
        </div>

        {/* Wishlist Button */}
        <button
          type="button"
          className={`product-card__wishlist ${inWishlist ? 'product-card__wishlist--active' : ''}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (toggleWishlist) toggleWishlist(product);
          }}
          aria-label={inWishlist ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          title={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill={inWishlist ? "#c0392b" : "none"} stroke={inWishlist ? "#c0392b" : "currentColor"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </svg>
        </button>

        {/* Multiple Photo Scroll Arrows & Dots */}
        {hasMultipleImages && (
          <>
            <button
              type="button"
              className="card-img-arrow card-img-arrow--prev"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveImgIdx((prev) => (prev === 0 ? imagesList.length - 1 : prev - 1));
              }}
              aria-label="Previous image"
            >
              ‹
            </button>

            <button
              type="button"
              className="card-img-arrow card-img-arrow--next"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveImgIdx((prev) => (prev + 1) % imagesList.length);
              }}
              aria-label="Next image"
            >
              ›
            </button>



            {/* Screen-reader live update for slide changes */}
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              Showing photo {activeImgIdx + 1} of {imagesList.length}
            </span>

            {/* Photo Counter */}
            <span className="card-img-counter">
              {activeImgIdx + 1}/{imagesList.length}
            </span>
          </>
        )}
      </div>


      {/* Info */}
      <div className="product-card__info">
        <div className="product-card__meta-row">
          <span className="product-card__category">{product.category || "Men's Collection"}</span>
          {productRating > 0 && (
            <span className="product-card__rating">
              ★ {productRating.toFixed(1)}{reviewCount > 0 ? ` (${reviewCount})` : ''}
            </span>
          )}
        </div>

        <Link to={`/product/${product.slug}`} className="product-card__name">
          {product.name}
        </Link>

        {/* Colours */}
        {showColors && (
          <div className="product-card__colors" role="group" aria-label={`Colours for ${product.name}`}>
            {visibleColors.map((col) => {
              const isSelected = Boolean(selectedColor && sameColorName(selectedColor, col.name));
              return (
                <button
                  key={col.name}
                  type="button"
                  className={`product-card__color ${isSelected ? 'product-card__color--selected' : ''}`}
                  onClick={() => chooseColor(col.name)}
                  aria-label={`Colour ${col.name}`}
                  aria-pressed={isSelected}
                  title={col.name}
                >
                  <span className="product-card__color-dot" style={getColorSwatchStyle(col)} aria-hidden="true" />
                </button>
              );
            })}
            {hiddenColorCount > 0 && (
              <Link to={`/product/${product.slug}`} className="product-card__color-more" aria-label={`${hiddenColorCount} more colours`}>
                +{hiddenColorCount}
              </Link>
            )}
            {selectedColor && <span className="product-card__color-name">{selectedColor.toLowerCase()}</span>}
          </div>
        )}

        {/* Sizes */}
        {sizePrompt && (
          <div style={{ fontSize: '11px', color: 'var(--color-accent-gold-text)', fontWeight: '700', background: 'var(--color-accent-gold-light)', border: '1px solid #E4CE9F', padding: '3px 8px', borderRadius: '4px', textAlign: 'center' }}>
            Please select a size first
          </div>
        )}
        {/* Sizes - Only render in-stock sizes */}
        {availableSizes.length > 0 && !isOutOfStock && (
          <div 
            className="product-card__sizes"
            style={sizePrompt ? { outline: '2px solid var(--color-accent-gold)', borderRadius: '6px', padding: '4px' } : {}}
          >
            {availableSizes.map((size) => (
              <button
                key={size}
                className={`product-card__size ${selectedSize === size ? 'product-card__size--selected' : ''}`}
                onClick={() => {
                  setSelectedSize(size);
                  setSizePrompt(false);
                }}
              >
                {size}
              </button>
            ))}
          </div>
        )}

        {/* Offer Timer */}
        {offerActive && countdown && (
          <div className="product-card__offer-timer">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <polyline points="12 6 12 12 16 14"/>
            </svg>
            <span>{countdown}</span>
          </div>
        )}

        {/* Price mapped to user spec hierarchy */}
        <div className="product-card__price-area">
          {hasDiscount && (
            <div className="product-card__price-top">
              <span className="product-card__compare-price">
                ₹{displayCompare.toLocaleString('en-IN')}
              </span>
              <span className="product-card__discount">
                {Math.round(((displayCompare - displayPrice) / displayCompare) * 100)}% OFF
              </span>
            </div>
          )}
          <span className="product-card__price">
            ₹{displayPrice.toLocaleString('en-IN')}
          </span>
        </div>

        {/* Buttons Row: Add to Cart & Buy Now */}
        <div className="product-card__btn-group">
          <button
            className={`product-card__add-btn ${isOutOfStock ? 'product-card__add-btn--disabled' : ''} ${needsSizeSelection ? 'product-card__add-btn--options' : ''} ${addedAnimation ? 'product-card__add-btn--added' : ''}`}
            onClick={handleAddToCart}
            disabled={isOutOfStock}
          >
            {isOutOfStock ? 'OUT OF STOCK' : (addedAnimation ? 'ADDED ✓' : (needsSizeSelection ? 'CHOOSE OPTIONS' : 'ADD TO CART'))}
          </button>

          {!isOutOfStock && (
            <button
              className="product-card__buy-btn"
              onClick={handleBuyNow}
            >
              BUY NOW
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(ProductCard);
