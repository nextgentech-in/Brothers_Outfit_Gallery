import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useShop } from '../context/ShopContext';
import { useCart } from '../context/CartContext';
import { getShopProducts, subscribeToCatalog } from '../services/productService';
import ProductCard from '../components/ProductCard';
import { getProductSizes, getProductColors, isProductWebsiteVisible } from '../utils/productUtils';
import { normalizeToStandardColor } from '../data/colorMaster.js';
import SEO from '../components/common/SEO';
import './ShopPage.css';

const CATEGORIES = ['All', 'KURTA', 'KURTA WITH KOTI', 'SHIRTS', 'T-SHIRTS', 'POLO T-SHIRTS', 'FULL SLEEVE T SHIRT', 'FULL SLEEVE POLO T SHIRT', 'DROP SHOULDER T SHIRT', 'JEANS', 'TROUSERS', 'CARGO PANTS', 'FORMAL PANT', 'TRACK PANT', 'PYJAMA', 'JACKETS', 'HOODIES', 'SHORTS', 'SLIPPERS', 'WALLETS', 'BELTS', 'SUNGLASSES', 'GOGGLES', 'CAPS', 'UNDERGARMENTS', 'SOCKS', 'HANDKERCHIEF', 'PERFUMES', 'ATTAR', 'DEO', 'VEST', 'UNDERWEAR', 'WATCHES'];

const SUB_CATEGORIES = {
  'KURTA': ['All', 'LAKHNAVI KURTA', 'PRINTED KURTA', 'DAMAN WORK KURTA', 'PLAIN KURTA', 'KACHI WORK KURTA', 'BANDHANI KURTA', 'EMBROIDERY KURTA'],
  'KURTA WITH KOTI': ['All', 'KOTI KURTA', 'NEHRU JACKET SET', 'FESTIVE KURTA SET'],
  'T-SHIRTS': ['All', 'OVERSIZED', 'REGULAR FIT', 'SLIM FIT', 'POLO', 'GRAPHIC', 'DROP SHOULDER', 'ACID WASH', 'HENLEY', 'FULL SLEEVE', 'FULL SLEEVE COLLAR'],
  'POLO T-SHIRTS': ['All', 'CLASSIC POLO', 'PIQUE POLO', 'KNIT POLO', 'ZIPPER POLO', 'TIPPING POLO', 'FULL SLEEVE POLO'],
  'FULL SLEEVE T SHIRT': ['All', 'OVERSIZED', 'REGULAR FIT', 'SLIM FIT', 'HENLEY', 'GRAPHIC', 'SOLID'],
  'FULL SLEEVE POLO T SHIRT': ['All', 'CLASSIC POLO', 'PIQUE POLO', 'KNIT POLO', 'ZIPPER POLO', 'TIPPING POLO'],
  'DROP SHOULDER T SHIRT': ['All', 'OVERSIZED', 'PLAIN', 'PRINTED', 'GRAPHIC', 'ACID WASH', 'EMBROIDERED', 'BACK PRINT', 'HEAVYWEIGHT'],
  'SHIRTS': ['All', 'CASUAL', 'FORMAL', 'PRINTED', 'LINEN', 'DENIM', 'OXFORD', 'MANDARIN COLLAR', 'HALF SLEEVE'],
  'JEANS': ['All', 'SKINNY', 'SLIM FIT', 'REGULAR', 'BAGGY', 'WIDE LEG', 'RIPPED', 'BOOTCUT', 'TAPERED'],
  'TROUSERS': ['All', 'CARGO', 'CHINO', 'JOGGER', 'FORMAL', 'PLEATED', 'STRAIGHT FIT', 'SLIM FIT'],
  'CARGO PANTS': ['All', 'COTTON CARGO', 'SLIM FIT', 'REGULAR FIT', 'RELAXED FIT', 'BAGGY', 'STRAIGHT FIT', 'JOGGER CARGO', '6-POCKET'],
  'FORMAL PANT': ['All', 'SLIM FIT', 'REGULAR FIT', 'STRAIGHT FIT', 'PLEATED', 'FLAT FRONT'],
  'TRACK PANT': ['All', 'JOGGER', 'STRAIGHT', 'CUFFED', 'SIDE STRIPE', 'DRY FIT'],
  'PYJAMA': ['All', 'COTTON PYJAMA', 'LOUNGE PYJAMA', 'ALIGARHI PYJAMA', 'CHURIDAR PYJAMA'],
  'SHORTS': ['All', 'CARGO', 'CHINO', 'DENIM', 'SPORTS', 'CASUAL', 'BERMUDA', 'RUNNING'],
  'JACKETS': ['All', 'BOMBER', 'DENIM', 'PUFFER', 'WINDBREAKER', 'VARSITY', 'LEATHER', 'QUILTED'],
  'HOODIES': ['All', 'PULLOVER', 'ZIP-UP', 'CROPPED', 'OVERSIZED', 'SLEEVELESS', 'GRAPHIC'],
  'VEST': ['All', 'PLAIN', 'LINING', 'COLORING'],
  'UNDERWEAR': ['All', 'LONG TRUNK', 'MINI TRUNK', 'BRIEF'],
  'UNDERGARMENTS': ['All', 'LONG TRUNK', 'MINI TRUNK', 'BRIEF', 'VEST'],
  'SOCKS': ['All', 'CREW SOCKS', 'ANKLE SOCKS', 'NO-SHOW SOCKS', 'FORMAL SOCKS'],
  'HANDKERCHIEF': ['All', 'COTTON', 'CHECKED', 'SOLID', 'PACK OF 3', 'PACK OF 6'],
  'SLIPPERS': ['All', 'SLIDES', 'FLIP FLOPS', 'SPORTS', 'CASUAL', 'PLATFORM', 'MEMORY FOAM'],
  'PERFUMES': ['All', 'EAU DE PARFUM', 'EAU DE TOILETTE', 'BODY SPRAY', 'APPAREL SPRAY', 'ATTAR', 'AIR FRESHENER', 'ROOM FRESHENER'],
  'ATTAR': ['All', 'ROLL-ON ATTAR', 'OUD ATTAR', 'FLORAL ATTAR', 'MUSK ATTAR'],
  'DEO': ['All', 'BODY SPRAY', 'DEODORANT', 'NO GAS DEO'],
  'CAPS': ['All', 'BASEBALL CAP', 'SNAPBACK', 'TRUCKER HAT', 'BEANIE', 'BUCKET HAT', 'VISOR', 'DAD HAT'],
  'SUNGLASSES': ['All', 'AVIATOR', 'WAYFARER', 'ROUND', 'SQUARE', 'POLARIZED', 'CLUBMASTER', 'SPORT', 'HEXAGONAL'],
  'GOGGLES': ['All', 'RIDING', 'SPORTS', 'SWIMMING', 'SAFETY', 'NIGHT VISION', 'ANTI-GLARE', 'WRAPAROUND'],
  'WATCHES': ['All', 'ANALOG', 'DIGITAL', 'SMART WATCH', 'CHRONOGRAPH'],
  'WALLETS': ['All', 'BIFOLD', 'TRIFOLD', 'CARD HOLDER', 'MONEY CLIP'],
  'BELTS': ['All', 'LEATHER', 'CANVAS', 'REVERSIBLE', 'AUTO-LOCK'],
};

// The store spells it PYJAMA. Older products and links may still say PAJAMA(S) or PYJAMAS.
const normalizeCategoryName = (value) => String(value || '').replace(/\bp[ay]jamas?\b/gi, 'PYJAMA');

const getSubCategoriesForCat = (cat) => {
  if (!cat || cat.toLowerCase() === 'all') return ['All'];
  const matchKey = Object.keys(SUB_CATEGORIES).find(k => k.toLowerCase() === cat.toLowerCase());
  return matchKey ? SUB_CATEGORIES[matchKey] : ['All'];
};

const PRICE_RANGES = [
  { label: 'All Prices', min: 0, max: Infinity },
  { label: 'Under ₹500', min: 0, max: 499 },
  { label: '₹500 – ₹1,000', min: 500, max: 1000 },
  { label: '₹1,000 – ₹2,000', min: 1000, max: 2000 },
  { label: '₹2,000+', min: 2000, max: Infinity },
];
const LETTER_SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const WAIST_SIZES = ['28', '30', '32', '34', '36', '38', '40', '42'];
const WAIST_SIZE_CATEGORIES = new Set(['JEANS', 'TROUSERS', 'CARGO PANTS', 'FORMAL PANT', 'SHORTS']);
const MIXED_SIZE_CATEGORIES = new Set(['TRACK PANT', 'PYJAMA']);

// Which size chips make sense for the selected category: waist sizes for
// bottoms, letter sizes for tops, both for "All" and mixed categories.
const getSizeGroupsForCategory = (cat) => {
  const key = String(cat || 'All').toUpperCase().trim();
  if (WAIST_SIZE_CATEGORIES.has(key)) return [{ label: 'Waist', sizes: WAIST_SIZES }];
  if (key === 'ALL' || MIXED_SIZE_CATEGORIES.has(key)) {
    return [{ label: 'Tops', sizes: LETTER_SIZES }, { label: 'Waist', sizes: WAIST_SIZES }];
  }
  return [{ label: '', sizes: LETTER_SIZES }];
};

// "32W", "32 in", '32"' and "32" are all the same waist size; "xxxl" is 3XL.
const normalizeSizeLabel = (size) => {
  const s = String(size || '').toUpperCase().replace(/\s+/g, '');
  if (s === 'XXXL') return '3XL';
  const waist = s.match(/^(\d{2})(W|IN|INCH|INCHES|"|”)?$/);
  return waist ? waist[1] : s;
};
const SHOP_FILTER_COLORS = [
  { id: 'black', name: 'Black', hex: '#000000' },
  { id: 'white', name: 'White', hex: '#FFFFFF' },
  { id: 'navy-blue', name: 'Navy Blue', hex: '#1F2A44' },
  { id: 'rani', name: 'Rani', hex: '#C41242' },
  { id: 'maroon', name: 'Maroon', hex: '#800020' },
  { id: 'olive', name: 'Olive', hex: '#556B2F' },
  { id: 'beige', name: 'Beige', hex: '#D6C3A1' },
  { id: 'grey', name: 'Grey', hex: '#6B7280' },
  { id: 'royal-blue', name: 'Blue', hex: '#1E40AF' },
  { id: 'brown', name: 'Brown', hex: '#5C4033' },
  { id: 'mustard', name: 'Mustard', hex: '#D97706' },
  { id: 'sage-green', name: 'Sage', hex: '#9CAEA9' }
];
const SORT_OPTIONS = [
  { label: 'Featured', value: 'featured' },
  { label: 'Newest', value: 'newest' },
  { label: 'Price: Low to High', value: 'price-asc' },
  { label: 'Price: High to Low', value: 'price-desc' },
  { label: 'Best Selling', value: 'best-selling' },
];

export default function ShopPage() {
  const [searchParams] = useSearchParams();
  const {
    products, setProducts,
    setHasMore,
    loading, setLoading,
    setLoadingMore,
    search, setSearch,
    category, setCategory,
    priceRange, setPriceRange,
    selectedSizes = [], setSelectedSizes, toggleSize,
    selectedColors = [], setSelectedColors, toggleColor,
    sortBy, setSortBy,
    scrollPosition, setScrollPosition
  } = useShop();

  const { addToCart } = useCart();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [subCategory, setSubCategory] = useState('All');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [displayLimit, setDisplayLimit] = useState(12);

  // Sync URL search parameters if arriving from links
  useEffect(() => {
    const urlCategory = searchParams.get('category');
    const urlSearch = searchParams.get('search');
    const urlSort = searchParams.get('sort');

    if (urlCategory) {
      const wanted = normalizeCategoryName(urlCategory);
      setCategory(prev => prev !== wanted ? wanted : prev);
    }
    if (urlSearch) {
      setSearch(prev => prev !== urlSearch ? urlSearch : prev);
    }
    if (urlSort) {
      setSortBy(prev => prev !== urlSort ? urlSort : prev);
    }
  }, [searchParams, setCategory, setSearch, setSortBy]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset displayLimit on filter change
  useEffect(() => {
    setDisplayLimit(12);
  }, [category, subCategory, debouncedSearch, priceRange, selectedSizes, selectedColors, sortBy]);

  // Fetch complete active catalog from Firestore/cache
  const fetchProducts = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const result = await getShopProducts(
        'All',
        'newest',
        null,
        500
      );

      setProducts(result.products || []);
      setHasMore(false);
    } catch (error) {
      console.error("Error fetching products:", error);
    } finally {
      if (showLoading) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  // Listen for POS inventory changes while the shop is open. Keep the cached
  // initial render, but replace it with live Firebase snapshots as they arrive.
  useEffect(() => {
    if (products.length === 0) {
      setLoading(true);
    } else {
      // Products already exist in context, restore scroll position smoothly
      const position = scrollPosition || 0;
      requestAnimationFrame(() => {
        window.scrollTo({
          top: position,
          behavior: 'instant'
        });
      });
    }
    return subscribeToCatalog((catalog) => {
      setProducts(catalog.filter(isProductWebsiteVisible));
      setHasMore(false);
      setLoading(false);
      setLoadingMore(false);
    }, (error) => {
      console.error('Live inventory updates unavailable:', error);
      // Preserve the existing unordered-query fallback when the live query fails.
      fetchProducts(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save scroll position repeatedly before unmounting/navigating via a scroll listener
  useEffect(() => {
    const handleScroll = () => {
      setScrollPosition(window.scrollY);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [setScrollPosition]); 

  // Reset sub-category when category changes
  useEffect(() => {
    setSubCategory('All');
  }, [category]);

  const sizeGroups = useMemo(() => getSizeGroupsForCategory(category), [category]);

  // Drop selected sizes the new category does not offer (e.g. "M" after switching to Jeans)
  useEffect(() => {
    if (!setSelectedSizes) return;
    const offered = new Set(sizeGroups.flatMap(g => g.sizes));
    setSelectedSizes(prev => {
      const kept = (prev || []).filter(sz => offered.has(sz));
      return kept.length === (prev || []).length ? prev : kept;
    });
  }, [sizeGroups, setSelectedSizes]);

  // Comprehensive catalog filtering for category, search, price ranges, sizes, colors, and sorting
  const filtered = useMemo(() => {
    let result = products.filter(isProductWebsiteVisible);

    // Category Filter
    if (category && category !== 'All') {
      const catLower = category.toLowerCase().trim();
      result = result.filter(p => {
        const pCat = String(p.category || '').toLowerCase().trim();
        const pCatId = String(p.categoryId || '').toLowerCase().trim();
        const pSub = String(p.subCategory || '').toLowerCase().trim();
        if (catLower === 'kurta') {
          if (pCat === 'kurta with koti' || pCatId === 'kurta with koti' || pSub.includes('koti')) {
            return false;
          }
          return pCat === 'kurta' || pCatId === 'kurta' || pSub.includes('kurta') || (pCat.includes('ethnic') && pSub.includes('kurta'));
        }
        if (catLower === 'kurta with koti') {
          return pCat === 'kurta with koti' || pCatId === 'kurta with koti' || pSub.includes('koti');
        }
        if (catLower === 'polo t-shirts') {
          return pCat === 'polo t-shirts' || pCatId === 'polo t-shirts' || pCat === 'polo' || pCatId === 'polo' || pSub.includes('polo');
        }
        if (catLower === 'full sleeve t shirt') {
          return pCat === 'full sleeve t shirt' || pCatId === 'full sleeve t shirt' || pCat === 'full sleeve t-shirt' || pCatId === 'full sleeve t-shirt';
        }
        if (catLower === 'full sleeve polo t shirt') {
          return pCat === 'full sleeve polo t shirt' || pCatId === 'full sleeve polo t shirt' || pCat === 'full sleeve polo t-shirt' || pCatId === 'full sleeve polo t-shirt';
        }
        if (catLower === 'drop shoulder t shirt') {
          return pCat === 'drop shoulder t shirt' || pCatId === 'drop shoulder t shirt' || pCat === 'drop shoulder t-shirt' || pCatId === 'drop shoulder t-shirt' || pCat === 'drop shoulder' || pCatId === 'drop shoulder' || pSub.includes('drop shoulder');
        }
        if (catLower === 'handkerchief') {
          return pCat === 'handkerchief' || pCatId === 'handkerchief' || pCat === 'handkerchiefs' || pCatId === 'handkerchiefs' || pCat === 'hanky' || pCatId === 'hanky';
        }
        if (catLower === 'pyjama') {
          return [pCat, pCatId].some(c => normalizeCategoryName(c).toLowerCase() === 'pyjama') || normalizeCategoryName(pSub).toLowerCase().includes('pyjama');
        }
        if (catLower === 'undergarments') {
          return pCat === 'undergarments' || pCatId === 'undergarments' || pCat === 'underwear' || pCatId === 'underwear' || pCat === 'vest' || pCatId === 'vest';
        }
        if (catLower === 'attar') {
          return pCat === 'attar' || pCatId === 'attar' || pSub.includes('attar');
        }
        if (catLower === 'deo') {
          return pCat === 'deo' || pCatId === 'deo' || pCat === 'deodorant' || pCatId === 'deodorant' || pSub.includes('deo') || pSub.includes('body spray');
        }
        if (catLower === 'cargo pants') {
          return pCat === 'cargo pants' || pCatId === 'cargo pants' || pCat === 'cargo pant' || pCatId === 'cargo pant' || pCat === 'cargo' || pCatId === 'cargo' || (!pCat.includes('short') && !pCatId.includes('short') && pSub.includes('cargo'));
        }
        return pCat === catLower || pCatId === catLower;
      });
    }

    // Sub-Category Filter
    if (subCategory && subCategory !== 'All') {
      result = result.filter(p => {
        const pSub = normalizeCategoryName(p.subCategory).toLowerCase();
        return pSub === normalizeCategoryName(subCategory).toLowerCase();
      });
    }

    // Search (debounced across title, category, subCategory, and SKU)
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.toLowerCase().trim();
      result = result.filter(p =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.subCategory && p.subCategory.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q))
      );
    }

    // Price
    const range = PRICE_RANGES[priceRange];
    if (range) {
      result = result.filter(p => {
        const itemPrice = p.salePrice || p.price || 0;
        return itemPrice >= range.min && itemPrice <= range.max;
      });
    }

    // Multi-Size Filter (matches against in-stock sizes only)
    if (selectedSizes && selectedSizes.length > 0) {
      result = result.filter(p => {
        const pSizes = getProductSizes(p, true).map(normalizeSizeLabel);
        return selectedSizes.some(sz => pSizes.includes(normalizeSizeLabel(sz)));
      });
    }

    // Multi-Color Filter (standardized colorId matching + aliases + legacy strings)
    if (selectedColors && selectedColors.length > 0) {
      const targetStandardIds = new Set(
        selectedColors.map(clr => {
          const norm = normalizeToStandardColor(clr);
          return norm ? norm.id : String(clr).trim().toLowerCase();
        })
      );

      result = result.filter(p => {
        const rawColors = getProductColors(p);
        if (!rawColors || rawColors.length === 0) return false;

        const normalizedProdColors = rawColors
          .map(rc => normalizeToStandardColor(rc))
          .filter(Boolean);

        const prodIds = new Set(normalizedProdColors.map(c => c.id));
        const prodNames = rawColors.map(c => String(c).trim().toLowerCase());

        return Array.from(targetStandardIds).some(targetId => {
          if (prodIds.has(targetId)) return true;
          return prodNames.some(pName => pName === targetId || pName.includes(targetId) || targetId.includes(pName));
        });
      });
    }

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'price-asc') {
        const pA = a.salePrice || a.price || 0;
        const pB = b.salePrice || b.price || 0;
        return pA - pB;
      }
      if (sortBy === 'price-desc') {
        const pA = a.salePrice || a.price || 0;
        const pB = b.salePrice || b.price || 0;
        return pB - pA;
      }
      if (sortBy === 'best-selling') {
        return (b.rating || 0) - (a.rating || 0);
      }
      // Default newest
      const timeA = a.createdAt?.seconds || (typeof a.createdAt === 'number' ? a.createdAt : 0);
      const timeB = b.createdAt?.seconds || (typeof b.createdAt === 'number' ? b.createdAt : 0);
      return timeB - timeA;
    });

    return result;
  }, [products, category, subCategory, debouncedSearch, priceRange, selectedSizes, selectedColors, sortBy]);

  const displayCategories = useMemo(() => {
    const extra = new Set();
    products.forEach(p => {
      const c = normalizeCategoryName(p.category || p.categoryId || '').trim();
      if (c && !CATEGORIES.some(base => base.toLowerCase() === c.toLowerCase())) {
        extra.add(c.toUpperCase());
      }
    });
    return [...CATEGORIES, ...Array.from(extra)];
  }, [products]);

  const activeSubCategories = useMemo(() => {
    if (category === 'All') return null;
    const baseSubs = getSubCategoriesForCat(category);
    const extraSubs = new Set(baseSubs);
    products.forEach(p => {
      const pCat = normalizeCategoryName(p.category || p.categoryId || '').trim().toLowerCase();
      if (pCat === category.toLowerCase() && p.subCategory && typeof p.subCategory === 'string') {
        const sub = normalizeCategoryName(p.subCategory).trim().toUpperCase();
        if (sub && !Array.from(extraSubs).some(s => s.toLowerCase() === sub.toLowerCase())) {
          extraSubs.add(sub);
        }
      }
    });
    return Array.from(extraSubs);
  }, [category, products]);

  const clearFilters = () => {
    setSearch('');
    setCategory('All');
    setPriceRange(0);
    if (setSelectedSizes) setSelectedSizes([]);
    if (setSelectedColors) setSelectedColors([]);
    setSortBy('featured');
    setSubCategory('All');
  };

  const hasFilterTags = Boolean(
    (search && search.trim()) ||
    category !== 'All' ||
    priceRange !== 0 ||
    (selectedSizes && selectedSizes.length > 0) ||
    (selectedColors && selectedColors.length > 0) ||
    (subCategory && subCategory !== 'All')
  );

  const hasActiveFilters = hasFilterTags || sortBy !== 'featured';

  const handleAddToCart = (productData) => {
    const size = productData.selectedSize || (productData.sizes && productData.sizes[0]) || 'Default';
    const color = productData.colors?.[0]?.name || productData.variants?.[0]?.color || 'Default';
    addToCart(productData, size, color);
    
    // Optional: could implement a toast notification here later
  };

  // Dynamic SEO Computation
  const activeCategory = category && category !== 'All' ? category : null;
  const isSearchActive = Boolean(debouncedSearch && debouncedSearch.trim());

  const seoTitle = useMemo(() => {
    if (isSearchActive) return `Search: "${debouncedSearch.trim()}" | Brother’s Outfit Gallery`;
    if (activeCategory === 'Kurta') return "Men’s Designer Kurtas & Ethnic Wear | Brother’s Outfit Gallery";
    if (activeCategory === 'Shirts') return "Men's Casual, Formal & Linen Shirts | Brother’s Outfit Gallery";
    if (activeCategory === 'T-Shirts') return "Men's Oversized, Polo & Graphic T-Shirts | Brother’s Outfit";
    if (activeCategory === 'Jeans') return "Men’s Jeans: Baggy, Slim & Straight Fits | Brother’s Outfit Gallery";
    if (activeCategory === 'Trousers') return "Men's Trousers, Chinos & Cargo Pants | Brother’s Outfit Gallery";
    if (activeCategory === 'Ethnic Wear') return "Men’s Festive Ethnic Wear & Kurtas | Brother’s Outfit Gallery";
    if (activeCategory) return `Men's ${activeCategory} Collection | Brother’s Outfit Gallery`;
    return "Men's Fashion & Clothing Collection | Brother’s Outfit Gallery";
  }, [activeCategory, isSearchActive, debouncedSearch]);

  const seoDescription = useMemo(() => {
    if (activeCategory === 'Kurta') return "Shop men's designer kurtas online. Explore Lakhnavi embroidery, printed cotton, and festive ethnic wear crafted for celebrations. Express delivery across India.";
    if (activeCategory === 'Shirts') return "Upgrade your wardrobe with stylish casual, formal, printed, and linen shirts for men. Superior comfort and tailored fits. Shop online with fast shipping.";
    if (activeCategory === 'T-Shirts') return "Shop trendy oversized, drop-shoulder, polo, and graphic tees for men. Premium 220+ GSM heavy cotton fabric designed for streetwear comfort.";
    if (activeCategory === 'Jeans') return "Explore premium men's jeans in slim, straight, baggy, and relaxed fits. Durable stretch denim crafted for daily style. Order online today.";
    if (activeCategory === 'Trousers') return "Shop smart chinos, functional utility cargo pants, and formal trousers for men. Tailored fits with stretch comfort. Fast delivery across India.";
    if (activeCategory) return `Discover our curated men's ${activeCategory} collection at Brother’s Outfit Gallery. Premium craftsmanship, tailored fits, and fast pan-India express shipping.`;
    return "Explore our complete menswear catalog. Shop casual shirts, oversized t-shirts, ethnic kurtas & jeans crafted for comfort. Fast express delivery across India.";
  }, [activeCategory]);

  const displayH1 = useMemo(() => {
    if (isSearchActive) return `Search Results for "${debouncedSearch.trim()}"`;
    if (activeCategory === 'Kurta') return "Men's Designer Kurtas & Ethnic Wear";
    if (activeCategory === 'Shirts') return "Men's Casual, Formal & Linen Shirts";
    if (activeCategory === 'T-Shirts') return "Men's T-Shirts & Casual Streetwear";
    if (activeCategory === 'Jeans') return "Men's Jeans & Denim Pants";
    if (activeCategory === 'Trousers') return "Men's Trousers, Chinos & Cargos";
    if (activeCategory === 'Ethnic Wear') return "Men's Festive Ethnic Wear Collection";
    if (activeCategory) return `Men's ${activeCategory} Collection`;
    return "Men's Clothing & Style Collection";
  }, [activeCategory, isSearchActive, debouncedSearch]);

  const displaySubtitle = useMemo(() => {
    if (activeCategory === 'Kurta') return "Authentic Lakhnavi embroidery, printed cotton, and festive silhouettes tailored for celebrations and everyday elegance.";
    if (activeCategory === 'Shirts') return "From sharp corporate formals and crisp linens to relaxed printed casuals crafted for all-day comfort.";
    if (activeCategory === 'T-Shirts') return "Heavyweight 220+ GSM cotton, drop-shoulder oversized cuts, and classic polos designed for modern streetwear.";
    if (activeCategory === 'Jeans') return "Engineered stretch denim in baggy, slim, and straight fits for durable everyday style.";
    if (activeCategory) return `Explore handpicked ${activeCategory} crafted with premium fabrics and tailored for a modern fit.`;
    return "Discover our latest menswear collection curated for confidence, fit, and effortless individuality.";
  }, [activeCategory]);

  const canonicalUrl = useMemo(() => {
    if (isSearchActive) return '/shop';
    if (activeCategory) return `/shop?category=${encodeURIComponent(activeCategory)}`;
    return '/shop';
  }, [activeCategory, isSearchActive]);

  const collectionSchema = useMemo(() => {
    return {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "name": displayH1,
      "description": seoDescription,
      "url": `https://www.brothersoutfitgallery.com${canonicalUrl}`,
      "isPartOf": {
        "@type": "WebSite",
        "@id": "https://www.brothersoutfitgallery.com/#website"
      }
    };
  }, [displayH1, seoDescription, canonicalUrl]);

  return (
    <div className="shop-page">
      <SEO
        title={seoTitle}
        description={seoDescription}
        canonical={canonicalUrl}
        noindex={isSearchActive}
        jsonLd={collectionSchema}
      />
      {/* Header */}
      <div className="shop-header">
        <span className="shop-header__label">COLLECTION</span>
        <h1 className="shop-header__title">{displayH1}</h1>
        <p className="shop-header__subtitle">{displaySubtitle}</p>
      </div>

      {/* Controls */}
      <div className="shop-controls">
        {/* Search */}
        <div className="shop-search">
          <svg className="shop-search__icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"/>
            <line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input
            type="text"
            className="shop-search__input"
            placeholder="Search men's clothing..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button className="shop-search__clear" onClick={() => setSearch('')} aria-label="Clear search">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/>
                <line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          )}
        </div>

        {/* Filter Toggle (mobile) + Sort */}
        <div className="shop-controls__row">
          <button 
            type="button"
            className="shop-filter-toggle" 
            onClick={() => setFiltersOpen(!filtersOpen)}
            aria-expanded={filtersOpen}
            aria-controls="shop-filters-panel"
            aria-label={filtersOpen ? "Hide product filters" : "Show product filters"}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="4" y1="21" x2="4" y2="14"/>
              <line x1="4" y1="10" x2="4" y2="3"/>
              <line x1="12" y1="21" x2="12" y2="12"/>
              <line x1="12" y1="8" x2="12" y2="3"/>
              <line x1="20" y1="21" x2="20" y2="16"/>
              <line x1="20" y1="12" x2="20" y2="3"/>
              <line x1="1" y1="14" x2="7" y2="14"/>
              <line x1="9" y1="8" x2="15" y2="8"/>
              <line x1="17" y1="16" x2="23" y2="16"/>
            </svg>
            Filters
          </button>

          <div className="shop-sort">
            <label className="shop-sort__label" htmlFor="sort-select">Sort:</label>
            <select
              id="sort-select"
              className="shop-sort__select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort products by"
            >
              {SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <span className="shop-count" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? 'Product' : 'Products'}{hasActiveFilters ? ' Found' : ''}
          </span>
        </div>

        {/* Active Filter Tags */}
        {hasFilterTags && (
          <div className="shop-active-filters" role="region" aria-label="Active filters">
            <span className="shop-active-filters__label">Active Filters:</span>
            {search.trim() && (
              <span className="shop-active-tag">
                Search: "{search.trim()}"
                <button type="button" onClick={() => setSearch('')} aria-label="Clear search">✕</button>
              </span>
            )}
            {category !== 'All' && (
              <span className="shop-active-tag">
                Category: {category}
                <button type="button" onClick={() => { setCategory('All'); setSubCategory('All'); }} aria-label="Clear category">✕</button>
              </span>
            )}
            {subCategory && subCategory !== 'All' && (
              <span className="shop-active-tag">
                Type: {subCategory}
                <button type="button" onClick={() => setSubCategory('All')} aria-label="Clear type filter">✕</button>
              </span>
            )}
            {priceRange !== 0 && PRICE_RANGES[priceRange] && (
              <span className="shop-active-tag">
                Price: {PRICE_RANGES[priceRange].label}
                <button type="button" onClick={() => setPriceRange(0)} aria-label="Clear price filter">✕</button>
              </span>
            )}
            {selectedSizes.map(size => (
              <span key={size} className="shop-active-tag">
                Size: {size}
                <button type="button" onClick={() => toggleSize(size)} aria-label={`Remove size ${size}`}>✕</button>
              </span>
            ))}
            {selectedColors.map(color => (
              <span key={color} className="shop-active-tag">
                Color: {color}
                <button type="button" onClick={() => toggleColor(color)} aria-label={`Remove color ${color}`}>✕</button>
              </span>
            ))}
            <button
              type="button"
              onClick={clearFilters}
              className="shop-active-filters__reset"
              aria-label="Reset all filters"
            >
              Reset All
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div 
        id="shop-filters-panel"
        className={`shop-filters ${filtersOpen ? 'shop-filters--open' : ''}`}
        role="region"
        aria-label="Product catalog filters"
      >
        {/* Category */}
        <div className="shop-filters__group">
          <h4 className="shop-filters__heading">Category</h4>
          <div className="shop-filters__options" role="group" aria-label="Filter by category">
            {displayCategories.map(cat => (
              <button
                key={cat}
                type="button"
                className={`shop-filters__chip ${category === cat ? 'shop-filters__chip--active' : ''}`}
                onClick={() => setCategory(cat)}
                aria-pressed={category === cat}
                aria-label={`Category ${cat}`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Sub-Category (shown when a category with sub-types is selected) */}
        {category !== 'All' && activeSubCategories && activeSubCategories.length > 1 && (
          <div className="shop-filters__group">
            <h4 className="shop-filters__heading">Type / Fit</h4>
            <div className="shop-filters__options" role="group" aria-label="Filter by type or fit">
              {activeSubCategories.map(sub => (
                <button
                  key={sub}
                  type="button"
                  className={`shop-filters__chip ${subCategory === sub ? 'shop-filters__chip--active' : ''}`}
                  onClick={() => setSubCategory(sub)}
                  aria-pressed={subCategory === sub}
                  aria-label={`Type ${sub}`}
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Price */}
        <div className="shop-filters__group">
          <h4 className="shop-filters__heading">Price</h4>
          <div className="shop-filters__options" role="group" aria-label="Filter by price range">
            {PRICE_RANGES.map((range, i) => (
              <button
                key={range.label}
                type="button"
                className={`shop-filters__chip ${priceRange === i ? 'shop-filters__chip--active' : ''}`}
                onClick={() => setPriceRange(i)}
                aria-pressed={priceRange === i}
                aria-label={`Price range ${range.label}`}
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>

        {/* Size */}
        <div className="shop-filters__group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <h4 className="shop-filters__heading" style={{ margin: 0 }}>Size</h4>
            {selectedSizes.length > 0 && (
              <button 
                type="button"
                onClick={() => setSelectedSizes([])} 
                style={{ background: 'none', border: 'none', color: '#d97706', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                aria-label="Clear selected sizes"
              >
                Clear ({selectedSizes.length})
              </button>
            )}
          </div>
          {sizeGroups.map(group => (
            <div key={group.label || 'sizes'} className="shop-filters__size-group">
              {sizeGroups.length > 1 && <span className="shop-filters__size-label">{group.label}</span>}
              <div className="shop-filters__options" role="group" aria-label={group.label ? `Filter by ${group.label.toLowerCase()} size` : 'Filter by size'}>
                {group.sizes.map(size => {
                  const isActive = selectedSizes.includes(size);
                  return (
                    <button
                      key={size}
                      type="button"
                      className={`shop-filters__chip shop-filters__chip--size ${isActive ? 'shop-filters__chip--active' : ''}`}
                      onClick={() => toggleSize(size)}
                      aria-pressed={isActive}
                      aria-label={group.label === 'Waist' ? `Waist size ${size}` : `Size ${size}`}
                    >
                      {size} {isActive ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Color */}
        <div className="shop-filters__group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <h4 className="shop-filters__heading" style={{ margin: 0 }}>Color</h4>
            {selectedColors.length > 0 && (
              <button 
                type="button"
                onClick={() => setSelectedColors([])} 
                style={{ background: 'none', border: 'none', color: '#d97706', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                aria-label="Clear selected colors"
              >
                Clear ({selectedColors.length})
              </button>
            )}
          </div>
          <div className="shop-filters__options" role="group" aria-label="Filter by color">
            {SHOP_FILTER_COLORS.map(colorObj => {
              const isActive = selectedColors.includes(colorObj.name) || selectedColors.includes(colorObj.id);
              return (
                <button
                  key={colorObj.id}
                  type="button"
                  className={`shop-filters__chip ${isActive ? 'shop-filters__chip--active' : ''}`}
                  onClick={() => toggleColor(colorObj.name)}
                  aria-pressed={isActive}
                  aria-label={`Color ${colorObj.name}`}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <span
                    style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      backgroundColor: colorObj.hex,
                      border: '1px solid rgba(0, 0, 0, 0.2)',
                      display: 'inline-block',
                      flexShrink: 0
                    }}
                    aria-hidden="true"
                  />
                  <span>{colorObj.name}</span> {isActive ? '✓' : ''}
                </button>
              );
            })}
          </div>
        </div>

        {hasActiveFilters && (
          <button 
            type="button" 
            className="shop-filters__clear" 
            onClick={clearFilters}
            aria-label="Clear all applied filters"
          >
            Clear All Filters
          </button>
        )}
      </div>

      {/* Loading Initial Data */}
      {loading && products.length === 0 ? (
        <div className="shop-grid">
          {[1, 2, 3, 4, 5, 6].map(n => (
            <div key={n} className="product-skeleton" />
          ))}
        </div>
      ) : (
        <>
          {/* Product Grid or Empty */}
          {filtered.length > 0 ? (
            <div className="shop-grid">
              {filtered.slice(0, displayLimit).map((product, idx) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  priority={idx < 4}
                  onAddToCart={handleAddToCart}
                />
              ))}
            </div>
          ) : (
            <div className="shop-empty">
              <svg className="shop-empty__icon" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/>
                <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                <line x1="8" y1="11" x2="14" y2="11"/>
              </svg>
              <h3 className="shop-empty__title">No Products Found</h3>
              <p className="shop-empty__text">
                {debouncedSearch.trim() && category !== 'All' 
                  ? `No matching items found in "${category}".` 
                  : 'Try changing your filters or searching for a different item.'}
              </p>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '12px' }}>
                {debouncedSearch.trim() && category !== 'All' && (
                  <button 
                    type="button" 
                    className="shop-empty__clear" 
                    onClick={() => setCategory('All')}
                    style={{ background: 'var(--color-charcoal, #111111)', color: 'var(--color-ivory, #F7F4EE)' }}
                  >
                    Search All Categories for "{debouncedSearch}"
                  </button>
                )}
                <button type="button" className="shop-empty__clear" onClick={clearFilters}>
                  Clear All Filters
                </button>
              </div>
            </div>
          )}

          {/* Load More Button */}
          {filtered.length > displayLimit && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '2rem' }}>
              <button 
                className="shop-load-more" 
                onClick={() => setDisplayLimit(prev => prev + 12)}
                style={{ 
                  padding: '12px 30px', 
                  background: 'var(--color-charcoal, #111111)', 
                  color: 'var(--color-ivory, #F7F4EE)', 
                  border: 'none', 
                  borderRadius: 'var(--radius-sm, 4px)',
                  cursor: 'pointer',
                  fontWeight: '700',
                  letterSpacing: '0.5px',
                  textTransform: 'uppercase',
                  fontSize: '12px'
                }}
              >
                Load More ({filtered.length - displayLimit} Remaining)
              </button>
            </div>
          )}
          
          {filtered.length > 0 && filtered.length <= displayLimit && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '2rem', color: '#666', fontSize: '0.9rem' }}>
              Showing all {filtered.length} products
            </div>
          )}
        </>
      )}
    </div>
  );
}
