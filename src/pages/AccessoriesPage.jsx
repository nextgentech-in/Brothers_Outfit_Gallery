import { useState, useEffect } from 'react';
import { fetchAllActiveProducts } from '../services/productService';
import { isProductWebsiteVisible } from '../utils/productUtils';
import ProductCard from '../components/ProductCard';
import { useCart } from '../context/CartContext';
import SEO from '../components/common/SEO';
import './AccessoriesPage.css';

const ACCESSORY_CATEGORIES = [
  { id: 'ALL', label: 'All Accessories' },
  { id: 'Watches', label: 'Watches' },
  { id: 'Belts', label: 'Belts' },
  { id: 'Sunglasses', label: 'Sunglasses' },
  { id: 'Goggles', label: 'Goggles' },
  { id: 'Wallets', label: 'Wallets & Bags' },
  { id: 'Caps', label: 'Caps & Hats' },
  { id: 'HANDKERCHIEF', label: 'Handkerchief' },
  { id: 'Perfumes', label: 'Perfumes' },
  { id: 'ATTAR', label: 'ATTAR' },
];

const ACCESSORY_CATEGORY_IDS = new Set(['accessories', 'watches', 'belts', 'sunglasses', 'goggles', 'wallets', 'caps', 'hats', 'handkerchief', 'handkerchiefs', 'hanky', 'perfumes', 'attar', 'fragrances']);
const NON_ACCESSORY_KEYWORDS = ['kurta', 'shirt', 't-shirt', 'tshirt', 'jeans', 'trouser', 'pants', 'shorts', 'jacket', 'hoodie'];

const isAccessoryProduct = (product) => {
  const category = String(product.categoryId || product.category || '').trim().toLowerCase();
  const description = [product.name, product.category, product.categoryId, product.subCategory].filter(Boolean).join(' ').toLowerCase();
  return ACCESSORY_CATEGORY_IDS.has(category) && !NON_ACCESSORY_KEYWORDS.some(keyword => description.includes(keyword));
};

const ACCESSORIES_SCHEMA = [
  {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Men's Accessories | Brother’s Outfit Gallery",
    "description": "Discover curated men's fashion accessories including watches, leather belts, wallets, caps, sunglasses, goggles, handkerchiefs, and fragrances at Brother’s Outfit Gallery.",
    "url": "https://www.brothersoutfitgallery.com/accessories"
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://www.brothersoutfitgallery.com/"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Accessories",
        "item": "https://www.brothersoutfitgallery.com/accessories"
      }
    ]
  }
];

export default function AccessoriesPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ALL');
  const { addToCart } = useCart();

  useEffect(() => {
    window.scrollTo(0, 0);
    const fetchAccessoryProducts = async () => {
      setLoading(true);
      try {
        const rawItems = await fetchAllActiveProducts();
        const firestoreItems = rawItems.filter(isProductWebsiteVisible);

        // Use the assigned category only. Name matching previously leaked Kurtas and
        // wallets into this page even when they belong to their own collections.
        const filteredAccessories = firestoreItems.filter(isAccessoryProduct);

        setProducts(filteredAccessories);
      } catch (err) {
        console.warn('Firestore fetch error in AccessoriesPage:', err);
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchAccessoryProducts();
  }, []);

  const handleAddToCart = (item) => {
    addToCart(item, item.selectedSize || 'One Size', item.colors?.[0] || 'Default');
  };

  // Filter products by selected subcategory tab
  const displayedProducts = activeTab === 'ALL'
    ? products
    : products.filter(p => {
        const cat = (p.categoryId || p.category || '').toLowerCase();
        const tabKey = activeTab.toLowerCase();
        return cat === tabKey;
      });

  return (
    <div className="accessories-page-wrapper">
      <SEO
        title="Men's Fashion Accessories - Watches, Belts & Fragrances | Brother’s Outfit Gallery"
        description="Shop premium men's accessories at Brother’s Outfit Gallery in Himatnagar. Discover quality watches, leather belts, sunglasses, goggles, wallets, caps, handkerchiefs, and fragrances."
        canonical="/accessories"
        schema={ACCESSORIES_SCHEMA}
      />
      {/* Hero Banner */}
      <div className="accessories-hero">
        <div className="accessories-hero-content">
          <span className="accessories-subtitle">FINEST DETAILS & ESSENTIALS</span>
          <h1>PREMIUM ACCESSORIES</h1>
          <p>Elevate your everyday wardrobe with our curated selection of luxury watches, genuine leather belts, sunglasses, goggles and fragrances.</p>
        </div>
      </div>

      {/* Subcategory Navigation Tabs */}
      <div className="accessories-tabs-container">
        <div className="accessories-tabs">
          {ACCESSORY_CATEGORIES.map(tab => (
            <button
              key={tab.id}
              className={`accessory-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Grid */}
      <div className="accessories-content-container">
        {loading ? (
          <div className="accessories-loading">
            <p>Loading Accessories...</p>
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="accessories-empty">
            <h3>No products found in this category</h3>
            <p>Check back soon or explore all accessories.</p>
            <button onClick={() => setActiveTab('ALL')} className="btn-reset-tab">
              VIEW ALL ACCESSORIES
            </button>
          </div>
        ) : (
          <div className="accessories-grid">
            {displayedProducts.map(product => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={handleAddToCart}
                showOffer={true}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
