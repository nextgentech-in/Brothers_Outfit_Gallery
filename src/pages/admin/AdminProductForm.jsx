import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  createProduct,
  updateProduct,
  getAdminProductById,
  getAdminProductCosts,
  withPrivateCosts,
  deleteProductImage,
  generateProductId,
  sanitizeSizeGuideForFirestore,
  normalizeSizeGuideFromFirestore,
  getAdminProducts,
  getStoreSettings
} from '../../services/adminService';
import {
  PRODUCT_DISPLAY_MODE,
  getProductDisplayMode,
  getMissingWebsitePublishFields,
  DEFAULT_PRODUCT_DETAILS,
  EMPTY_PRODUCT_DETAILS,
  sanitizeProductDetails,
  resolveProductDetailRows
} from '../../utils/productUtils';
import { useAdminUI } from '../../context/AdminUIContext';
import { invalidateProductCache } from '../../services/productService';
import './AdminProductForm.css';
import { uploadImageToImageKit, readFileIntoMemory } from '../../utils/imageUtils';
import {
  convertMeasurementValue,
  convertColumnHeader
} from '../../components/common/SizeGuideModal';
import VisualColorSelector from '../../components/admin/VisualColorSelector.jsx';
import { detectDominantColor } from '../../utils/imageColorDetector.js';
import { normalizeColorPrimaries } from '../../utils/colorImages.js';
import { normalizeToStandardColor, toColorName } from '../../data/colorMaster.js';

const CATEGORY_SIZES_MAP = {
  'KURTA': ['36', '38', '40', '42', '44', '46', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'KURTA WITH KOTI': ['36', '38', '40', '42', '44', '46', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'SHIRTS': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL'],
  'T-SHIRTS': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'POLO T-SHIRTS': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'FULL SLEEVE T SHIRT': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'FULL SLEEVE POLO T SHIRT': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'JEANS': ['28', '30', '32', '34', '36', '38', '40', '42'],
  'TROUSERS': ['28', '30', '32', '34', '36', '38', '40', '42'],
  'FORMAL PANT': ['28', '30', '32', '34', '36', '38', '40', '42'],
  'TRACK PANT': ['S', 'M', 'L', 'XL', 'XXL', '3XL', '28', '30', '32', '34', '36', '38', '40'],
  'PYJAMA': ['S', 'M', 'L', 'XL', 'XXL', '3XL', '36', '38', '40', '42', '44', 'Free Size'],
  'SHORTS': ['28', '30', '32', '34', '36', '38', '40', '42'],
  'JACKETS': ['S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'HOODIES': ['S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'ETHNIC WEAR': ['36', '38', '40', '42', '44', '46', 'M', 'L', 'XL', 'XXL'],
  'VEST': ['S', 'M', 'L', 'XL', 'XXL', '3XL', '75cm', '80cm', '85cm', '90cm', '95cm', '100cm', '105cm', '110cm', 'Free Size'],
  'UNDERWEAR': ['S', 'M', 'L', 'XL', 'XXL', '3XL', '75cm', '80cm', '85cm', '90cm', '95cm', '100cm', '105cm', '110cm', '28', '30', '32', '34', '36', '38', '40'],
  'UNDERGARMENTS': ['S', 'M', 'L', 'XL', 'XXL', '3XL', '75cm', '80cm', '85cm', '90cm', '95cm', '100cm', '105cm', '110cm', '28', '30', '32', '34', '36', '38', '40'],
  'SOCKS': ['Free Size', 'Regular (6-10)', 'Large (9-12)', 'Pack of 3', 'Pack of 5'],
  'HANDKERCHIEF': ['Free Size', 'Standard', 'Pack of 3', 'Pack of 6', 'Pack of 12'],
  'PERFUMES': ['10ml', '20ml', '30ml', '50ml', '75ml', '100ml', '120ml', '150ml', '200ml'],
  'ATTAR': ['3ml', '6ml', '10ml', '12ml', '20ml', '30ml'],
  'DEO': ['100ml', '150ml', '200ml', '250ml'],
  'SLIPPERS': ['6', '7', '8', '9', '10', '11', 'Custom'],
  'WALLETS': ['Standard', 'Slim', 'Bifold', 'Trifold'],
  'WATCHES': ['Standard', 'Dial 40mm', 'Dial 42mm', 'Adjustable Strap'],
  'BELTS': ['28-32', '32-36', '36-40', '40-44', 'Free Size', 'Adjustable'],
  'CAPS': ['Free Size', 'Adjustable', 'S/M', 'L/XL', 'Snapback', 'Standard'],
  'SUNGLASSES': ['Standard', 'Free Size', 'Medium (54mm)', 'Large (58mm)', 'Small (50mm)'],
  'GOGGLES': ['Free Size', 'Adjustable', 'Standard', 'Kids', 'Adult'],
  'DEFAULT': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', 'Free Size']
};

const SUB_CATEGORY_MAP = {
  'KURTA': ['LAKHNAVI KURTA', 'PRINTED KURTA', 'DAMAN WORK KURTA', 'PLAIN KURTA', 'KACHI WORK KURTA', 'BANDHANI KURTA', 'KOTI KURTA', 'EMBROIDERY KURTA'],
  'KURTA WITH KOTI': ['KOTI KURTA', 'NEHRU JACKET SET', 'FESTIVE KURTA SET'],
  'T-SHIRTS': ['OVERSIZED', 'REGULAR FIT', 'SLIM FIT', 'POLO', 'GRAPHIC', 'DROP SHOULDER', 'ACID WASH', 'HENLEY', 'FULL SLEEVE', 'FULL SLEEVE COLLAR'],
  'POLO T-SHIRTS': ['CLASSIC POLO', 'PIQUE POLO', 'KNIT POLO', 'ZIPPER POLO', 'TIPPING POLO', 'FULL SLEEVE POLO'],
  'FULL SLEEVE T SHIRT': ['OVERSIZED', 'REGULAR FIT', 'SLIM FIT', 'HENLEY', 'GRAPHIC', 'SOLID'],
  'FULL SLEEVE POLO T SHIRT': ['CLASSIC POLO', 'PIQUE POLO', 'KNIT POLO', 'ZIPPER POLO', 'TIPPING POLO'],
  'SHIRTS': ['CASUAL', 'FORMAL', 'PRINTED', 'LINEN', 'DENIM', 'OXFORD', 'MANDARIN COLLAR', 'HALF SLEEVE'],
  'JEANS': ['SKINNY', 'SLIM FIT', 'REGULAR', 'BAGGY', 'WIDE LEG', 'RIPPED', 'BOOTCUT', 'TAPERED', 'MOM FIT', 'STRAIGHT FIT', 'NARROW FIT'],
  'TROUSERS': ['CARGO', 'CHINO', 'JOGGER', 'FORMAL', 'PLEATED', 'STRAIGHT FIT', 'SLIM FIT'],
  'FORMAL PANT': ['SLIM FIT', 'REGULAR FIT', 'STRAIGHT FIT', 'PLEATED', 'FLAT FRONT'],
  'TRACK PANT': ['JOGGER', 'STRAIGHT', 'CUFFED', 'SIDE STRIPE', 'DRY FIT'],
  'PYJAMA': ['COTTON PYJAMA', 'LOUNGE PYJAMA', 'ALIGARHI PYJAMA', 'CHURIDAR PYJAMA'],
  'SHORTS': ['CARGO', 'CHINO', 'DENIM', 'SPORTS', 'CASUAL', 'BERMUDA', 'RUNNING'],
  'JACKETS': ['BOMBER', 'DENIM', 'PUFFER', 'WINDBREAKER', 'VARSITY', 'LEATHER', 'QUILTED'],
  'HOODIES': ['PULLOVER', 'ZIP-UP', 'CROPPED', 'OVERSIZED', 'SLEEVELESS', 'GRAPHIC'],
  'ETHNIC WEAR': ['KURTA', 'LAKHNAVI KURTA', 'PRINTED KURTA', 'DAMAN WORK KURTA', 'PLAIN KURTA', 'KACHI WORK KURTA', 'BANDHANI KURTA', 'KOTI KURTA', 'EMBROIDERY KURTA', 'SHERWANI', 'PATHANI SUIT', 'NEHRU JACKET', 'DHOTI SET'],
  'VEST': ['PLAIN', 'LINING', 'COLORING'],
  'UNDERWEAR': ['LONG TRUNK', 'MINI TRUNK', 'BRIEF'],
  'UNDERGARMENTS': ['LONG TRUNK', 'MINI TRUNK', 'BRIEF', 'VEST'],
  'SOCKS': ['CREW SOCKS', 'ANKLE SOCKS', 'NO-SHOW SOCKS', 'FORMAL SOCKS'],
  'HANDKERCHIEF': ['COTTON', 'CHECKED', 'SOLID', 'PACK OF 3', 'PACK OF 6'],
  'SLIPPERS': ['SLIDES', 'FLIP FLOPS', 'SPORTS', 'CASUAL', 'PLATFORM', 'MEMORY FOAM'],
  'PERFUMES': ['EAU DE PARFUM', 'EAU DE TOILETTE', 'BODY SPRAY', 'APPAREL SPRAY', 'ATTAR', 'AIR FRESHENER', 'ROOM FRESHENER', 'DEODORANT', 'GIFT SET'],
  'ATTAR': ['ROLL-ON ATTAR', 'OUD ATTAR', 'FLORAL ATTAR', 'MUSK ATTAR'],
  'DEO': ['BODY SPRAY', 'DEODORANT', 'NO GAS DEO'],
  'WALLETS': ['BIFOLD', 'TRIFOLD', 'CARD HOLDER', 'MONEY CLIP', 'CHAIN WALLET'],
  'WATCHES': ['ANALOG', 'DIGITAL', 'SMART WATCH', 'CHRONOGRAPH', 'DRESS WATCH'],
  'BELTS': ['LEATHER', 'CANVAS', 'REVERSIBLE', 'AUTO-LOCK', 'BRAIDED'],
  'CAPS': ['BASEBALL CAP', 'SNAPBACK', 'TRUCKER HAT', 'BEANIE', 'BUCKET HAT', 'VISOR', 'DAD HAT'],
  'SUNGLASSES': ['AVIATOR', 'WAYFARER', 'ROUND', 'SQUARE', 'POLARIZED', 'CLUBMASTER', 'SPORT', 'HEXAGONAL'],
  'GOGGLES': ['RIDING', 'SPORTS', 'SWIMMING', 'SAFETY', 'NIGHT VISION', 'ANTI-GLARE', 'WRAPAROUND'],
};

const COMMON_BATCH_SIZES = {
  'KURTA': ['36', '38', '40', '42', '44', '46'],
  'KURTA WITH KOTI': ['36', '38', '40', '42', '44', '46'],
  'FULL SLEEVE T SHIRT': ['S', 'M', 'L', 'XL', 'XXL'],
  'FULL SLEEVE POLO T SHIRT': ['S', 'M', 'L', 'XL', 'XXL'],
  'PYJAMA': ['S', 'M', 'L', 'XL', 'XXL'],
  'VEST': ['S', 'M', 'L', 'XL', 'XXL'],
  'UNDERWEAR': ['S', 'M', 'L', 'XL', 'XXL'],
  'UNDERGARMENTS': ['S', 'M', 'L', 'XL', 'XXL'],
  'SOCKS': ['Free Size', 'Regular (6-10)', 'Pack of 3'],
  'HANDKERCHIEF': ['Free Size', 'Pack of 3', 'Pack of 6'],
  'PERFUMES': ['30ml', '50ml', '100ml'],
  'ATTAR': ['6ml', '10ml', '12ml'],
  'DEO': ['150ml', '200ml'],
  'JEANS': ['30', '32', '34', '36', '38'],
  'TROUSERS': ['30', '32', '34', '36', '38'],
  'FORMAL PANT': ['30', '32', '34', '36', '38'],
  'TRACK PANT': ['M', 'L', 'XL', 'XXL'],
  'SHORTS': ['30', '32', '34', '36', '38'],
  'SLIPPERS': ['7', '8', '9', '10', '11'],
  'WALLETS': ['Standard', 'Slim'],
  'WATCHES': ['Standard', 'Dial 40mm'],
  'BELTS': ['32-36', '36-40'],
  'CAPS': ['Free Size', 'Adjustable'],
  'SUNGLASSES': ['Standard', 'Free Size'],
  'GOGGLES': ['Free Size', 'Adjustable'],
  'DEFAULT': ['S', 'M', 'L', 'XL', 'XXL']
};

const BASE_CATEGORIES = [
  'KURTA',
  'KURTA WITH KOTI',
  'SHIRTS',
  'T-SHIRTS',
  'POLO T-SHIRTS',
  'FULL SLEEVE T SHIRT',
  'FULL SLEEVE POLO T SHIRT',
  'JEANS',
  'TROUSERS',
  'FORMAL PANT',
  'TRACK PANT',
  'PYJAMA',
  'JACKETS',
  'HOODIES',
  'SHORTS',
  'SLIPPERS',
  'WALLETS',
  'BELTS',
  'SUNGLASSES',
  'GOGGLES',
  'CAPS',
  'UNDERGARMENTS',
  'SOCKS',
  'HANDKERCHIEF',
  'PERFUMES',
  'ATTAR',
  'DEO',
  'VEST',
  'UNDERWEAR',
  'WATCHES'
];
// Prebuilt size guide templates per category
const SIZE_GUIDE_TEMPLATES = {
  'SHIRTS': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['S', '', '', '', ''],
      ['M', '', '', '', ''],
      ['L', '', '', '', ''],
      ['XL', '', '', '', ''],
      ['XXL', '', '', '', ''],
    ]
  },
  'T-SHIRTS': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['S', '', '', '', ''],
      ['M', '', '', '', ''],
      ['L', '', '', '', ''],
      ['XL', '', '', '', ''],
      ['XXL', '', '', '', ''],
      ['3XL', '', '', '', ''],
    ]
  },
  'POLO T-SHIRTS': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['S', '', '', '', ''],
      ['M', '', '', '', ''],
      ['L', '', '', '', ''],
      ['XL', '', '', '', ''],
      ['XXL', '', '', '', ''],
      ['3XL', '', '', '', ''],
    ]
  },
  'FULL SLEEVE T SHIRT': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['S', '', '', '', ''],
      ['M', '', '', '', ''],
      ['L', '', '', '', ''],
      ['XL', '', '', '', ''],
      ['XXL', '', '', '', ''],
      ['3XL', '', '', '', ''],
    ]
  },
  'FULL SLEEVE POLO T SHIRT': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['S', '', '', '', ''],
      ['M', '', '', '', ''],
      ['L', '', '', '', ''],
      ['XL', '', '', '', ''],
      ['XXL', '', '', '', ''],
      ['3XL', '', '', '', ''],
    ]
  },
  'JEANS': {
    columns: ['Size', 'Waist (in)', 'Hip (in)', 'Inseam (in)', 'Length (in)', 'Thigh (in)'],
    rows: [
      ['28', '', '', '', '', ''],
      ['30', '', '', '', '', ''],
      ['32', '', '', '', '', ''],
      ['34', '', '', '', '', ''],
      ['36', '', '', '', '', ''],
      ['38', '', '', '', '', ''],
    ]
  },
  'TROUSERS': {
    columns: ['Size', 'Waist (in)', 'Hip (in)', 'Inseam (in)', 'Length (in)'],
    rows: [
      ['28', '', '', '', ''],
      ['30', '', '', '', ''],
      ['32', '', '', '', ''],
      ['34', '', '', '', ''],
      ['36', '', '', '', ''],
      ['38', '', '', '', ''],
    ]
  },
  'SHORTS': {
    columns: ['Size', 'Waist (in)', 'Hip (in)', 'Length (in)', 'Thigh (in)'],
    rows: [
      ['28', '', '', '', ''],
      ['30', '', '', '', ''],
      ['32', '', '', '', ''],
      ['34', '', '', '', ''],
      ['36', '', '', '', ''],
    ]
  },
  'JACKETS': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['S', '', '', '', ''],
      ['M', '', '', '', ''],
      ['L', '', '', '', ''],
      ['XL', '', '', '', ''],
      ['XXL', '', '', '', ''],
      ['3XL', '', '', '', ''],
    ]
  },
  'HOODIES': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['S', '', '', '', ''],
      ['M', '', '', '', ''],
      ['L', '', '', '', ''],
      ['XL', '', '', '', ''],
      ['XXL', '', '', '', ''],
      ['3XL', '', '', '', ''],
    ]
  },
  'KURTA': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['36', '38', '40', '17', '24'],
      ['38', '40', '42', '17.5', '24.5'],
      ['40', '42', '44', '18', '25'],
      ['42', '44', '45', '18.5', '25.5'],
      ['44', '46', '46', '19', '26'],
      ['46', '48', '46', '19.5', '26'],
      ['M', '40', '42', '17.5', '24.5'],
      ['L', '42', '44', '18', '25'],
      ['XL', '44', '45', '18.5', '25.5'],
      ['XXL', '46', '46', '19', '26'],
    ]
  },
  'KURTA WITH KOTI': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['36', '38', '40', '17', '24'],
      ['38', '40', '42', '17.5', '24.5'],
      ['40', '42', '44', '18', '25'],
      ['42', '44', '45', '18.5', '25.5'],
      ['44', '46', '46', '19', '26'],
      ['46', '48', '46', '19.5', '26'],
    ]
  },
  'ETHNIC WEAR': {
    columns: ['Size', 'Chest (in)', 'Length (in)', 'Shoulder (in)', 'Sleeve (in)'],
    rows: [
      ['M', '', '', '', ''],
      ['L', '', '', '', ''],
      ['XL', '', '', '', ''],
      ['XXL', '', '', '', ''],
      ['36', '', '', '', ''],
      ['38', '', '', '', ''],
      ['40', '', '', '', ''],
      ['42', '', '', '', ''],
    ]
  },
  'SLIPPERS': {
    columns: ['UK / IND Size', 'US Size', 'EU Size', 'Foot Length (cm)'],
    rows: [
      ['6', '', '', ''],
      ['7', '', '', ''],
      ['8', '', '', ''],
      ['9', '', '', ''],
      ['10', '', '', ''],
      ['11', '', '', ''],
    ]
  },
  'BELTS': {
    columns: ['Trouser Waist', 'Recommended Belt Size', 'Adjustment Range'],
    rows: [
      ['28"-30"', '', ''],
      ['32"-34"', '', ''],
      ['36"-38"', '', ''],
      ['40"-42"', '', ''],
    ]
  },
  'VEST': {
    columns: ['Size', 'Chest (in)', 'Length (in)'],
    rows: [
      ['S (80cm)', '32', '26'],
      ['M (85cm)', '34', '27'],
      ['L (90cm)', '36', '28'],
      ['XL (95cm)', '38', '29'],
      ['XXL (100cm)', '40', '30'],
      ['3XL (105cm)', '42', '31'],
    ]
  },
  'UNDERWEAR': {
    columns: ['Size', 'Waist (in)', 'Waist (cm)'],
    rows: [
      ['S (75cm)', '28-30', '70-75'],
      ['M (80cm)', '30-32', '75-80'],
      ['L (85cm)', '32-34', '80-85'],
      ['XL (90cm)', '34-36', '85-90'],
      ['XXL (95cm)', '36-38', '90-95'],
      ['3XL (100cm)', '38-40', '95-100'],
    ]
  },
  'UNDERGARMENTS': {
    columns: ['Size', 'Waist (in)', 'Waist (cm)'],
    rows: [
      ['S (75cm)', '28-30', '70-75'],
      ['M (80cm)', '30-32', '75-80'],
      ['L (85cm)', '32-34', '80-85'],
      ['XL (90cm)', '34-36', '85-90'],
      ['XXL (95cm)', '36-38', '90-95'],
      ['3XL (100cm)', '38-40', '95-100'],
    ]
  },
  'PYJAMA': {
    columns: ['Size', 'Waist (in)', 'Length (in)'],
    rows: [
      ['S', '28-30', '39'],
      ['M', '30-32', '40'],
      ['L', '32-34', '41'],
      ['XL', '34-36', '42'],
      ['XXL', '36-38', '42.5'],
    ]
  },
  'DEFAULT': {
    columns: ['Size', 'Measurement 1', 'Measurement 2'],
    rows: [
      ['S', '', ''],
      ['M', '', ''],
      ['L', '', ''],
      ['XL', '', ''],
    ]
  }
};

const getCategorySizes = (cat) => {
  if (!cat) return CATEGORY_SIZES_MAP['DEFAULT'];
  const upper = String(cat).trim().toUpperCase();
  return CATEGORY_SIZES_MAP[upper] || CATEGORY_SIZES_MAP['DEFAULT'];
};

const getSubCategories = (cat) => {
  if (!cat) return [];
  const upper = String(cat).trim().toUpperCase();
  return SUB_CATEGORY_MAP[upper] || [];
};

const getCommonBatchSizes = (cat) => {
  if (!cat) return COMMON_BATCH_SIZES['DEFAULT'];
  const upper = String(cat).trim().toUpperCase();
  return COMMON_BATCH_SIZES[upper] || COMMON_BATCH_SIZES['DEFAULT'];
};

const getSizeGuideTemplate = (cat) => {
  if (!cat) return SIZE_GUIDE_TEMPLATES['SHIRTS'];
  const upper = String(cat).trim().toUpperCase();
  return SIZE_GUIDE_TEMPLATES[upper] || SIZE_GUIDE_TEMPLATES['SHIRTS'] || SIZE_GUIDE_TEMPLATES['DEFAULT'];
};

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const normalizeSkuPart = (value, fallback = '') => String(value || fallback)
  .trim()
  .toUpperCase()
  .replace(/[^A-Z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

const buildVariantSku = (productSku, color, size, fallbackProductId = '') => {
  const base = normalizeSkuPart(productSku) || `PRD-${normalizeSkuPart(fallbackProductId, 'NEW')}`;
  const colorPart = normalizeSkuPart(color, 'STANDARD');
  const sizePart = normalizeSkuPart(size, 'ONE-SIZE');
  return `${base}-${colorPart}-${sizePart}`;
};

export default function AdminProductForm({ modalProductId, isModal = false, onClose, onSaved } = {}) {
  const routeParams = useParams();
  const id = modalProductId !== undefined ? modalProductId : routeParams.id;
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const { showToast } = useAdminUI();

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [productId, setProductId] = useState(() => isEdit ? id : generateProductId());

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    sku: '',
    displayMode: PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
    posEnabled: true,
    websiteVisible: true,
    posColorName: '',
    mrpIncludesTax: true,
    categoryId: 'SHIRTS',
    shortDescription: '',
    description: '',
    mrp: '',
    salePrice: '',
    costPrice: '',
    gstEnabled: false,
    gstPercent: '',
    colors: [],
    variants: [],
    offerEnabled: false,
    offerDiscountPercentage: 0,
    offerStartAt: '',
    offerEndAt: '',
    active: true,
    isTrending: false,
    subCategory: '',
    gsl: '',
    productDetails: { ...EMPTY_PRODUCT_DETAILS },
    sizeGuide: { enabled: false, unit: 'in', columns: [], rows: [] },
    offersConfig: {
      enabled: true,
      useCustomOffers: false,
      title: 'OFFERS FOR YOU – SHOP MORE, SAVE MORE!',
      items: [
        'FREE Delivery on all Prepaid Orders!',
        'Buy 4 & get Flat Rs. 1250 OFF',
        'Enjoy an Additional 5% OFF on prepaid orders!',
        'International Orders? WhatsApp Us on +91 84602 33020 for Assistance!'
      ]
    },
  });

  // Visibility & Publishing States
  const [savedDisplayMode, setSavedDisplayMode] = useState(PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE);
  const [publishMissingFields, setPublishMissingFields] = useState([]);
  const [configuredGstPercent, setConfiguredGstPercent] = useState('');

  // Ephemeral States
  const [imageColorSuggestion, setImageColorSuggestion] = useState(null);
  const [selectedVariantColor, setSelectedVariantColor] = useState('');

  // Customizable Sizes, Bulk Stock & Size-Wise Price States
  const [initialStockInput, setInitialStockInput] = useState(10);
  const [initialPriceInput, setInitialPriceInput] = useState('');
  const [customSizeName, setCustomSizeName] = useState('');
  const [customSizeStock, setCustomSizeStock] = useState(10);
  const [customSizePrice, setCustomSizePrice] = useState('');
  const [bulkStockToApply, setBulkStockToApply] = useState(10);
  const [bulkPriceToApply, setBulkPriceToApply] = useState('');
  const [applyToAllColors, setApplyToAllColors] = useState(false);

  // Size Guide Builder States
  const [newColumnName, setNewColumnName] = useState('');
  const [selectedSgTemplate, setSelectedSgTemplate] = useState('SHIRTS');
  const [sgInputMode, setSgInputMode] = useState('dual'); // 'dual' | 'in' | 'cm'
  const [rawDualInputs, setRawDualInputs] = useState({});
  const [sgSource, setSgSource] = useState('manual'); // 'photo' | 'manual'
  const [sgPhotoUploading, setSgPhotoUploading] = useState(false);

  // Open the Photo tab when an edited product only has an uploaded size chart photo.
  useEffect(() => {
    if (!loading && formData.sizeGuide?.imageUrl && !formData.sizeGuide?.columns?.length) setSgSource('photo');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // Image Upload & Color-Linking States
  const [existingImages, setExistingImages] = useState([]);
  const [pendingImages, setPendingImages] = useState([]);
  const [imagesToDelete, setImagesToDelete] = useState([]);
  const [uploadTargetColor, setUploadTargetColor] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');

  // Custom Category & Sub-Category States
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [isCustomSubCategory, setIsCustomSubCategory] = useState(false);
  const [customSubCategoryInput, setCustomSubCategoryInput] = useState('');
  const [availableCategories, setAvailableCategories] = useState(BASE_CATEGORIES);

  // Load existing catalog categories and store tax configuration
  useEffect(() => {
    getAdminProducts().then(prods => {
      if (Array.isArray(prods)) {
        const extraCats = new Set();
        prods.forEach(p => {
          const c = (p.categoryId || p.category || '').trim();
          if (c && !BASE_CATEGORIES.some(b => b.toLowerCase() === c.toLowerCase())) {
            extraCats.add(c.toUpperCase());
          }
        });
        if (extraCats.size > 0) {
          setAvailableCategories([...BASE_CATEGORIES, ...Array.from(extraCats)]);
        }
      }
    }).catch(() => {});

    getStoreSettings().then(storeSettings => {
      const configuredTax = storeSettings?.gstPercent ?? storeSettings?.taxRate ?? storeSettings?.defaultGstPercent ?? '';
      if (configuredTax !== '' && Number(configuredTax) > 0) {
        const rateStr = String(configuredTax);
        setConfiguredGstPercent(rateStr);
        setFormData(prev => (prev.gstPercent ? prev : { ...prev, gstPercent: rateStr }));
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (isEdit) {
      // The POS moves purchase rates to a private record and removes them from the product
      // document, so read them from the server too (otherwise the Purchase Rate opens empty).
      Promise.all([
        getAdminProductById(id),
        getAdminProductCosts(id).catch(err => { console.warn('Purchase rates unavailable:', err); return null; })
      ]).then(([product, costs]) => withPrivateCosts(product, costs)).then(data => {
        if (data) {
          let loadedVariants = (data.variants || []).map((v) => {
            // A saved variant rate of 0 means "not set" (old blank saves). Load it empty so the
            // variant inherits the product Purchase Rate instead of overriding it with ₹0.
            const savedCost = v.costPrice ?? v.cost_price ?? v.purchasePrice ?? v.purchase_price ?? '';
            return {
            ...v,
            color: toColorName(v.color) || v.color,
            costPrice: Number(savedCost) > 0 ? savedCost : '',
            isDefaultPrice: v.isDefaultPrice !== undefined ? !!v.isDefaultPrice : false
            };
          });

          if (loadedVariants.length > 0 && !loadedVariants.some(v => v.isDefaultPrice)) {
            const matchedIdx = loadedVariants.findIndex(v => Number(v.price) === Number(data.salePrice || data.price));
            if (matchedIdx !== -1) {
              loadedVariants[matchedIdx].isDefaultPrice = true;
            } else {
              loadedVariants[0].isDefaultPrice = true;
            }
          }

          // POS purchases update only the received variant's rate, so the product-level rate can
          // still be ₹0. Fall back to the default variant's rate, then any variant with a rate.
          const productCost = [data.costPrice, data.cost_price, data.purchasePrice, data.purchase_price]
            .map(Number).find(n => n > 0);
          const variantCost = [loadedVariants.find(v => v.isDefaultPrice), ...loadedVariants]
            .map(v => Number(v?.costPrice)).find(n => n > 0);
          const loadedCost = productCost || variantCost || '';

          // Keep saved colour names as stored, in CAPITALS (only fill in a missing swatch hex).
          // Renaming "Dark Indigo Blue" to a standard alias broke the link with its images.
          const rawLoadedColors = (data.colors || []).map(c => {
            const raw = typeof c === 'object' && c ? c : { name: String(c || '') };
            const std = normalizeToStandardColor(raw);
            if (!std) return raw;
            const sameName = String(std.name).trim().toLowerCase() === String(raw.name || '').trim().toLowerCase();
            return sameName ? std : { ...std, ...raw, name: toColorName(raw.name), hex: raw.hex || std.hex };
          }).map(c => ({ ...c, name: toColorName(c.name) })).filter(c => c.name);
          const variantColorNames = [...new Set(
            loadedVariants.map(v => toColorName(v.color)).filter(name => name && name.toLowerCase() !== 'standard')
          )];
          const loadedColors = rawLoadedColors.length > 0
            ? rawLoadedColors
            : variantColorNames.map(name => ({ ...(normalizeToStandardColor({ name }) || {}), name }));
          const canonicalColor = (name) => {
            const n = toColorName(name);
            const hit = loadedColors.find(c => c.name === n);
            return hit ? hit.name : n;
          };

          const prodCat = (data.categoryId || data.category || 'SHIRTS').toUpperCase();
          const isKnownCat = BASE_CATEGORIES.some(b => b.toLowerCase() === prodCat.toLowerCase());
          if (!isKnownCat && prodCat) {
            setIsCustomCategory(true);
            setCustomCategoryInput(prodCat);
          } else {
            setIsCustomCategory(false);
            setCustomCategoryInput('');
          }

          const knownSubs = getSubCategories(prodCat);
          const currentSub = (data.subCategory || '').toUpperCase();
          const isKnownSub = knownSubs.some(s => s.toLowerCase() === currentSub.toLowerCase());
          if (currentSub && !isKnownSub) {
            setIsCustomSubCategory(true);
            setCustomSubCategoryInput(currentSub);
          } else {
            setIsCustomSubCategory(false);
            setCustomSubCategoryInput('');
          }

          const loadedDisplayMode = getProductDisplayMode(data);
          setSavedDisplayMode(loadedDisplayMode);
          setPublishMissingFields([]);
          if (loadedColors.length > 0) {
            setSelectedVariantColor(loadedColors[0].name);
          }

          setFormData({
            ...data,
            displayMode: loadedDisplayMode,
            posEnabled: data.posEnabled !== false,
            websiteVisible: loadedDisplayMode === PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
            posColorName: '',
            mrpIncludesTax: data.mrpIncludesTax !== undefined ? Boolean(data.mrpIncludesTax) : true,
            categoryId: prodCat,
            subCategory: currentSub,
            productNumber: data.productNumber, barcode: data.barcode || '',
            gsl: data.gsl || '',
            mrp: data.mrp || data.compareAtPrice || '',
            salePrice: data.salePrice || data.price || '',
            costPrice: loadedCost,
            gstEnabled: data.gstEnabled === true,
            gstPercent: data.gstPercent !== undefined && data.gstPercent !== null && Number(data.gstPercent) > 0
              ? String(data.gstPercent)
              : '',
            variants: loadedVariants,
            colors: loadedColors,
            isTrending: data.isTrending !== undefined ? !!data.isTrending : false,
            productDetails: sanitizeProductDetails(data.productDetails),
            sizeGuide: normalizeSizeGuideFromFirestore(data.sizeGuide),
            offersConfig: data.offersConfig ? {
              enabled: data.offersConfig.enabled !== false,
              useCustomOffers: !!data.offersConfig.useCustomOffers,
              title: data.offersConfig.title || 'OFFERS FOR YOU – SHOP MORE, SAVE MORE!',
              items: Array.isArray(data.offersConfig.items)
                ? data.offersConfig.items.map(i => {
                    const str = typeof i === 'string' ? i : (i.text || '');
                    return str.replace(/77372\s*25825/g, '84602 33020');
                  })
                : [
                    'Buy 2 & Get Flat Rs. 300 OFF',
                    'Buy 4 & get Flat Rs. 1250 OFF',
                    'Enjoy an Additional 5% OFF on prepaid orders!',
                    'International Orders? WhatsApp Us on +91 84602 33020 for Assistance!'
                  ]
            } : (Array.isArray(data.customOffers) && data.customOffers.length > 0 ? {
              enabled: true,
              useCustomOffers: true,
              title: data.offersTitle || 'OFFERS FOR YOU – SHOP MORE, SAVE MORE!',
              items: data.customOffers.map(i => {
                const str = typeof i === 'string' ? i : (i.text || '');
                return str.replace(/77372\s*25825/g, '84602 33020');
              })
            } : {
              enabled: true,
              useCustomOffers: false,
              title: 'OFFERS FOR YOU – SHOP MORE, SAVE MORE!',
              items: [
                'Buy 2 & Get Flat Rs. 300 OFF',
                'Buy 4 & get Flat Rs. 1250 OFF',
                'Enjoy an Additional 5% OFF on prepaid orders!',
                'International Orders? WhatsApp Us on +91 84602 33020 for Assistance!'
              ]
            }),
          });

          if (data.categoryId) {
            setSelectedSgTemplate(data.categoryId);
          }

          // Map legacy string images to object schema or use existing objects, preserving linked color
          if (data.images && data.images.length > 0) {
            const mappedImages = data.images.map((img, idx) => {
              if (typeof img === 'string') {
                return { url: img, publicId: null, isPrimary: data.thumbnailUrl === img || idx === 0, color: '' };
              }
              return {
                url: img.url,
                publicId: img.publicId || img.path,
                isPrimary: img.isPrimary || (idx === 0 && !data.images?.some(i => i.isPrimary)),
                color: canonicalColor(img.color),
                isColorPrimary: !!img.isColorPrimary
              };
            });
            setExistingImages(normalizeColorPrimaries(mappedImages));
          }
        }
        setLoading(false);
      });
    }
  }, [id, isEdit]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => {
      const updated = {
        ...prev,
        [name]: type === 'checkbox' ? checked : value
      };

      // The storefront price comes from the size marked "Front Price", so a change to
      // the main Sale Price must reach the sizes or it is silently lost on save.
      // Sizes still on the old price (or with no own price) follow; sizes given
      // their own special price keep it.
      if (name === 'salePrice' && Array.isArray(prev.variants) && prev.variants.length > 0) {
        const oldPrice = prev.salePrice === '' ? null : Number(prev.salePrice);
        const nextPrice = value === '' || isNaN(Number(value)) ? '' : Number(value);
        updated.variants = prev.variants.map(variant => {
          const own = variant.price === undefined || variant.price === '' ? null : Number(variant.price);
          return own === null || own === oldPrice ? { ...variant, price: nextPrice, salePrice: nextPrice } : variant;
        });
      }
      if (name === 'name' && !isEdit) {
        updated.slug = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
      }
      if (name === 'sku' && !isEdit) {
        updated.variants = prev.variants.map(variant => ({
          ...variant,
          sku: buildVariantSku(value, variant.color, variant.size, productId)
        }));
      }
      return updated;
    });
  };

  const handleColorsChange = (updatedColors) => {
    setFormData(prev => {
      const prevColors = prev.colors || [];
      const removedColors = prevColors.filter(c => {
        const cId = c.id || c.name?.toLowerCase();
        return !updatedColors.some(u => (u.id || u.name?.toLowerCase()) === cId);
      });
      const removedNames = new Set(removedColors.map(c => c.name));

      return {
        ...prev,
        colors: updatedColors,
        variants: prev.variants.filter(v => !removedNames.has(v.color))
      };
    });
  };

  const triggerColorDetectionForFile = async (fileOrUrl) => {
    if (!fileOrUrl) return;
    try {
      const result = await detectDominantColor(fileOrUrl);
      if (result && result.success && result.standardColor) {
        setImageColorSuggestion(result);
        showToast(`Detected color: ${result.standardColor.name} (${result.confidence}% match)`, 'info');
      } else {
        setImageColorSuggestion(null);
        if (result?.error && typeof fileOrUrl !== 'object') {
          showToast(result.error, 'info');
        }
      }
    } catch (err) {
      console.warn('Image color detection error:', err);
      setImageColorSuggestion(null);
    }
  };

  const handleAcceptColorSuggestion = (standardColor) => {
    if (!standardColor) return;
    setFormData(prev => {
      const exists = prev.colors.some(c => (c.id || c.name?.toLowerCase()) === (standardColor.id || standardColor.name?.toLowerCase()));
      if (exists) return prev;
      return {
        ...prev,
        colors: [...prev.colors, standardColor]
      };
    });

    // Auto-tag pending/existing image if untagged
    setPendingImages(prev => {
      if (prev.length > 0 && !prev[0].color) {
        return prev.map((img, i) => i === 0 ? { ...img, color: standardColor.name } : img);
      }
      return prev;
    });
    setExistingImages(prev => {
      if (prev.length > 0 && !prev[0].color) {
        return prev.map((img, i) => i === 0 ? { ...img, color: standardColor.name } : img);
      }
      return prev;
    });

    setImageColorSuggestion(null);
    showToast(`Added ${standardColor.name} and linked image!`, 'success');
  };

  const handleManualDetectFromImage = (specificTarget = null) => {
    const target = specificTarget || pendingImages[0]?.file || pendingImages[0]?.preview || existingImages[0]?.url;
    if (!target) {
      showToast('Please upload an image first to detect color.', 'warning');
      return;
    }
    showToast('Analyzing image colors...', 'info');
    triggerColorDetectionForFile(target);
  };

  const handleDisplayModeChange = (nextMode) => {
    const normalizedMode = nextMode === PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE
      ? PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE
      : PRODUCT_DISPLAY_MODE.POS_ONLY;
    setError(null);
    setPublishMissingFields([]);
    setFormData(prev => {
      const next = {
        ...prev,
        displayMode: normalizedMode,
        posEnabled: true,
        websiteVisible: normalizedMode === PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
        posOnly: normalizedMode === PRODUCT_DISPLAY_MODE.POS_ONLY,
        active: true
      };
      // Carry POS color name into website color swatches if none selected yet
      if (normalizedMode === PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE && (!prev.colors || prev.colors.length === 0) && String(prev.posColorName || '').trim()) {
        const cleanName = toColorName(prev.posColorName);
        const std = normalizeToStandardColor({ name: cleanName });
        next.colors = [std ? { ...std, name: cleanName } : { name: cleanName, hex: '#334155' }];
      }
      return next;
    });
  };

  // Multi-color helper for POS quick entry: preserves existing colors, variants & SKUs
  const handleAddPosColor = (rawColor = formData.posColorName) => {
    const cleanName = toColorName(rawColor);
    if (!cleanName) {
      showToast('Please enter a color name first (e.g. Black, White, Navy Blue).', 'warning');
      return;
    }
    const baseColors = [...(formData.colors || [])];
    // Preserve any non-Standard variant colors that may already exist before a chip was added
    (formData.variants || []).forEach(v => {
      const vCol = toColorName(v.color);
      if (vCol && vCol.toLowerCase() !== 'standard' && !baseColors.some(c => c.name.toLowerCase() === vCol.toLowerCase())) {
        const std = normalizeToStandardColor({ name: vCol });
        baseColors.push(std ? { ...std, name: vCol } : { name: vCol });
      }
    });

    const existingColor = baseColors.find(c => c.name.toLowerCase() === cleanName.toLowerCase());
    if (existingColor) {
      setFormData(prev => ({ ...prev, colors: baseColors, posColorName: '' }));
      setSelectedVariantColor(existingColor.name);
      setApplyToAllColors(false);
      showToast(`Switched active color to ${existingColor.name}. Pick sizes below.`, 'info');
      return;
    }

    const std = normalizeToStandardColor({ name: cleanName });
    const nextColorObj = std ? { ...std, name: cleanName } : { name: cleanName };
    setFormData(prev => ({
      ...prev,
      colors: [...baseColors, nextColorObj],
      posColorName: ''
    }));
    setSelectedVariantColor(cleanName);
    setApplyToAllColors(false);
    showToast(`Added color ${cleanName}. Now select sizes & stock for ${cleanName}.`, 'success');
  };

  const handleRemovePosColor = (colorNameToRemove) => {
    const cleanTarget = toColorName(colorNameToRemove).toLowerCase();
    const heldVariant = (formData.variants || []).find(v =>
      toColorName(v.color).toLowerCase() === cleanTarget && Number(v.reserved ?? 0) > 0
    );
    if (heldVariant) {
      showToast(`${colorNameToRemove} has stock held in a customer checkout right now and cannot be removed.`, 'error');
      return;
    }
    const remainingColors = (formData.colors || []).filter(c => toColorName(c.name).toLowerCase() !== cleanTarget);
    setFormData(prev => ({
      ...prev,
      colors: remainingColors,
      variants: (prev.variants || []).filter(v => toColorName(v.color).toLowerCase() !== cleanTarget)
    }));
    if (toColorName(selectedVariantColor).toLowerCase() === cleanTarget) {
      setSelectedVariantColor(remainingColors[0]?.name || '');
    }
  };

  // Helper to determine active target colors (or 'Standard' if product has no color variations)
  const getTargetColors = () => {
    if (formData.displayMode === PRODUCT_DISPLAY_MODE.POS_ONLY && String(formData.posColorName || '').trim() && !applyToAllColors) {
      return [toColorName(formData.posColorName)];
    }
    if (formData.colors && formData.colors.length > 0) {
      if (applyToAllColors) return formData.colors.map(c => c.name);
      const validSelected = selectedVariantColor && formData.colors.some(c => c.name === selectedVariantColor)
        ? selectedVariantColor
        : formData.colors[0].name;
      return [validSelected];
    }
    return ['Standard'];
  };

  // Add single size with custom initial stock and optional price
  const handleAddSizeWithStock = (size, stock = 10, price = null) => {
    if (!size || !String(size).trim()) return;
    const cleanSize = String(size).trim();
    const colorsToTarget = getTargetColors();
    const typedPosColor = formData.displayMode === PRODUCT_DISPLAY_MODE.POS_ONLY && String(formData.posColorName || '').trim()
      ? toColorName(formData.posColorName)
      : '';
    if (typedPosColor) {
      setSelectedVariantColor(typedPosColor);
    }

    setFormData(prev => {
      const fallbackSelling = prev.salePrice || (prev.displayMode === PRODUCT_DISPLAY_MODE.POS_ONLY ? prev.mrp : '');
      const defaultPrice = (price !== null && price !== '' && !isNaN(Number(price)))
        ? parseFloat(price)
        : (fallbackSelling ? parseFloat(fallbackSelling) : '');

      // Auto-lock typed POS color into colors list so adding another color later never overwrites it
      let nextColors = prev.colors || [];
      let clearTypedPosColor = false;
      if (typedPosColor) {
        if (!nextColors.some(c => c.name.toLowerCase() === typedPosColor.toLowerCase())) {
          const std = normalizeToStandardColor({ name: typedPosColor });
          nextColors = [...nextColors, std ? { ...std, name: typedPosColor } : { name: typedPosColor }];
        }
        clearTypedPosColor = true;
      }

      const updatedVariants = [...prev.variants];
      colorsToTarget.forEach(colName => {
        const existingIdx = updatedVariants.findIndex(v => v.color === colName && v.size === cleanSize);
        if (existingIdx >= 0) {
          // If already exists, update its stock (and price if provided)
          updatedVariants[existingIdx] = {
            ...updatedVariants[existingIdx],
            stock: parseInt(stock, 10) || 0,
            ...(defaultPrice !== '' ? { price: defaultPrice, salePrice: defaultPrice } : {})
          };
        } else {
          // Add new variant with size-wise price
          updatedVariants.push({
            id: `${colName}-${cleanSize}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            color: colName,
            size: cleanSize,
            sku: buildVariantSku(prev.sku, colName, cleanSize, productId),
            stock: parseInt(stock, 10) || 0,
            price: defaultPrice !== '' ? defaultPrice : (parseFloat(fallbackSelling) || ''),
            salePrice: defaultPrice !== '' ? defaultPrice : (parseFloat(fallbackSelling) || '')
          });
        }
      });
      if (updatedVariants.length > 0 && !updatedVariants.some(v => v.isDefaultPrice)) {
        updatedVariants[0].isDefaultPrice = true;
      }
      return {
        ...prev,
        colors: nextColors,
        ...(clearTypedPosColor ? { posColorName: '' } : {}),
        variants: updatedVariants
      };
    });
  };

  // 1-Click Batch Add multiple sizes with preset stock and optional price
  const handleBatchAddSizes = (sizesList, batchStock = 10, batchPrice = null) => {
    const colorsToTarget = getTargetColors();
    const typedPosColor = formData.displayMode === PRODUCT_DISPLAY_MODE.POS_ONLY && String(formData.posColorName || '').trim()
      ? toColorName(formData.posColorName)
      : '';
    if (typedPosColor) {
      setSelectedVariantColor(typedPosColor);
    }

    setFormData(prev => {
      const fallbackSelling = prev.salePrice || (prev.displayMode === PRODUCT_DISPLAY_MODE.POS_ONLY ? prev.mrp : '');
      const defaultPrice = (batchPrice !== null && batchPrice !== '' && !isNaN(Number(batchPrice)))
        ? parseFloat(batchPrice)
        : (fallbackSelling ? parseFloat(fallbackSelling) : '');

      let nextColors = prev.colors || [];
      let clearTypedPosColor = false;
      if (typedPosColor) {
        if (!nextColors.some(c => c.name.toLowerCase() === typedPosColor.toLowerCase())) {
          const std = normalizeToStandardColor({ name: typedPosColor });
          nextColors = [...nextColors, std ? { ...std, name: typedPosColor } : { name: typedPosColor }];
        }
        clearTypedPosColor = true;
      }

      const updatedVariants = [...prev.variants];
      colorsToTarget.forEach(colName => {
        sizesList.forEach(sz => {
          const existingIdx = updatedVariants.findIndex(v => v.color === colName && v.size === sz);
          if (existingIdx >= 0) {
            updatedVariants[existingIdx] = {
              ...updatedVariants[existingIdx],
              stock: parseInt(batchStock, 10) || 0,
              ...(defaultPrice !== '' ? { price: defaultPrice, salePrice: defaultPrice } : {})
            };
          } else {
            updatedVariants.push({
              id: `${colName}-${sz}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              color: colName,
              size: sz,
              sku: buildVariantSku(prev.sku, colName, sz, productId),
              stock: parseInt(batchStock, 10) || 0,
              price: defaultPrice !== '' ? defaultPrice : (parseFloat(fallbackSelling) || ''),
              salePrice: defaultPrice !== '' ? defaultPrice : (parseFloat(fallbackSelling) || '')
            });
          }
        });
      });
      if (updatedVariants.length > 0 && !updatedVariants.some(v => v.isDefaultPrice)) {
        updatedVariants[0].isDefaultPrice = true;
      }
      return {
        ...prev,
        colors: nextColors,
        ...(clearTypedPosColor ? { posColorName: '' } : {}),
        variants: updatedVariants
      };
    });
  };

  // Bulk set stock for ALL existing variants simultaneously
  const handleApplyBulkStock = () => {
    const stockNum = parseInt(bulkStockToApply, 10) || 0;
    setFormData(prev => ({
      ...prev,
      variants: prev.variants.map(v => ({ ...v, stock: stockNum }))
    }));
  };

  // Bulk set price for ALL existing variants simultaneously
  const handleApplyBulkPrice = () => {
    if (bulkPriceToApply === '' || isNaN(Number(bulkPriceToApply))) {
      showToast('Please enter a valid price amount', 'warning');
      return;
    }
    const priceNum = parseFloat(bulkPriceToApply);
    if (priceNum < 0) return;
    setFormData(prev => ({
      ...prev,
      variants: prev.variants.map(v => ({ ...v, price: priceNum, salePrice: priceNum }))
    }));
    showToast(`Bulk price ₹${priceNum} applied to all variants`, 'success');
  };

  // Handle adding user's custom-typed size (e.g. 250ml or 44 Slim)
  const handleAddCustomSize = (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (!customSizeName.trim()) {
      showToast('Please enter a size or volume name (e.g. 250ml, 3XL, or Combo Pack)', 'warning');
      return;
    }
    handleAddSizeWithStock(customSizeName.trim(), customSizeStock, customSizePrice);
    setCustomSizeName('');
    setCustomSizePrice('');
  };

  const handleSetDefaultFrontPrice = (vId) => {
    setFormData(prev => {
      const selected = prev.variants.find(v => v.id === vId);
      const updatedVariants = prev.variants.map(v => ({
        ...v,
        isDefaultPrice: v.id === vId
      }));
      const priceToSync = (selected?.price !== undefined && selected?.price !== '' && !isNaN(Number(selected?.price)))
        ? Number(selected.price)
        : prev.salePrice;

      return {
        ...prev,
        variants: updatedVariants,
        salePrice: priceToSync || prev.salePrice,
        price: priceToSync || prev.price
      };
    });
  };

  const updateVariantStock = (vId, stockVal) => {
    setFormData(prev => ({
      ...prev,
      variants: prev.variants.map(v => v.id === vId ? { ...v, stock: parseInt(stockVal, 10) || 0 } : v)
    }));
  };

  const updateVariantPrice = (vId, priceVal) => {
    const parsed = priceVal === '' ? '' : parseFloat(priceVal);
    setFormData(prev => {
      const updatedVariants = prev.variants.map(v => v.id === vId ? { ...v, price: parsed, salePrice: parsed } : v);
      const isDefault = prev.variants.find(v => v.id === vId)?.isDefaultPrice;
      const updatedSalePrice = isDefault && parsed !== '' ? parsed : prev.salePrice;
      return {
        ...prev,
        variants: updatedVariants,
        salePrice: updatedSalePrice,
        price: updatedSalePrice
      };
    });
  };

  const updateVariantCost = (vId, costVal) => {
    const parsed = costVal === '' ? '' : parseFloat(costVal);
    setFormData(prev => ({
      ...prev,
      variants: prev.variants.map(v => v.id === vId ? { ...v, costPrice: parsed, cost_price: parsed } : v)
    }));
  };

  const removeVariant = (vId) => {
    setFormData(prev => {
      const remaining = prev.variants.filter(v => v.id !== vId);
      if (remaining.length > 0 && !remaining.some(v => v.isDefaultPrice)) {
        remaining[0].isDefaultPrice = true;
      }
      const activeDef = remaining.find(v => v.isDefaultPrice);
      const newPrice = activeDef && activeDef.price !== '' && !isNaN(Number(activeDef.price))
        ? Number(activeDef.price)
        : prev.salePrice;
      return {
        ...prev,
        variants: remaining,
        salePrice: newPrice || prev.salePrice,
        price: newPrice || prev.price
      };
    });
  };

  // -------------------------------------------------------------
  // SIZE GUIDE BUILDER HANDLERS
  // -------------------------------------------------------------

  const handleToggleSizeGuide = (checked) => {
    setFormData(prev => ({
      ...prev,
      sizeGuide: { ...prev.sizeGuide, enabled: checked }
    }));
  };

  const handleSizeChartPhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose an image file (JPG, PNG or WEBP).', 'error');
      return;
    }
    setSgPhotoUploading(true);
    try {
      const result = await uploadImageToImageKit(file, `size-charts/${productId}`);
      setFormData(prev => ({
        ...prev,
        sizeGuide: { ...prev.sizeGuide, enabled: true, imageUrl: result.url, imageFileId: result.fileId || '' }
      }));
      showToast(result.source === 'embedded'
        ? 'Size chart photo saved in low quality (cloud upload failed).'
        : 'Size chart photo uploaded', result.source === 'embedded' ? 'warning' : 'success');
    } catch (err) {
      showToast(`Size chart photo upload failed: ${err.message}`, 'error');
    } finally {
      setSgPhotoUploading(false);
    }
  };

  const handleRemoveSizeChartPhoto = () => {
    setFormData(prev => ({
      ...prev,
      sizeGuide: { ...prev.sizeGuide, imageUrl: '', imageFileId: '' }
    }));
  };

  const handleLoadSizeGuideTemplate = (templateKey = null) => {
    const keyToUse = templateKey || selectedSgTemplate || formData.categoryId || 'SHIRTS';
    const template = getSizeGuideTemplate(keyToUse);
    const currentBaseUnit = formData.sizeGuide?.unit === 'cm' ? 'cm' : 'in';
    const targetUnit = sgInputMode === 'cm' ? 'cm' : currentBaseUnit;

    const columns = template.columns.map((c, i) => {
      if (i === 0) return c;
      return convertColumnHeader(c, targetUnit);
    });

    setFormData(prev => ({
      ...prev,
      sizeGuide: {
        ...prev.sizeGuide,
        enabled: true,
        unit: targetUnit,
        columns: [...columns],
        rows: template.rows.map(r => [...r])
      }
    }));
    setRawDualInputs({});
    showToast(`Loaded ${keyToUse} size guide preset template`, 'success');
  };

  const handleDualCellChange = (rowIdx, colIdx, value, typedUnit) => {
    if (colIdx === 0) {
      // Size column (XS, S, M, 30, etc.)
      setFormData(prev => {
        const newRows = prev.sizeGuide.rows.map((r, ri) =>
          ri === rowIdx ? r.map((c, ci) => ci === colIdx ? value : c) : [...r]
        );
        return { ...prev, sizeGuide: { ...prev.sizeGuide, rows: newRows } };
      });
      return;
    }

    const otherUnit = typedUnit === 'in' ? 'cm' : 'in';
    const cellKeyTyped = `${rowIdx}_${colIdx}_${typedUnit}`;
    const cellKeyOther = `${rowIdx}_${colIdx}_${otherUnit}`;

    let otherConvertedValue = '';
    if (value && value.trim()) {
      otherConvertedValue = convertMeasurementValue(value, typedUnit, otherUnit);
    }

    setRawDualInputs(prev => ({
      ...prev,
      [cellKeyTyped]: value,
      [cellKeyOther]: otherConvertedValue
    }));

    // Table base storage unit (default 'in')
    const tableBaseUnit = formData.sizeGuide?.unit === 'cm' ? 'cm' : 'in';
    const valueToStore = tableBaseUnit === typedUnit ? value : otherConvertedValue;

    setFormData(prev => {
      const newRows = prev.sizeGuide.rows.map((r, ri) =>
        ri === rowIdx ? r.map((c, ci) => ci === colIdx ? valueToStore : c) : [...r]
      );
      return { ...prev, sizeGuide: { ...prev.sizeGuide, rows: newRows } };
    });
  };

  const handleConvertEntireTable = (targetUnit) => {
    const currentUnit = formData.sizeGuide?.unit === 'cm' ? 'cm' : 'in';
    if (currentUnit === targetUnit) {
      showToast(`Size guide table is already in ${targetUnit === 'cm' ? 'Centimeters' : 'Inches'}`, 'info');
      return;
    }

    setFormData(prev => {
      const newColumns = (prev.sizeGuide.columns || []).map((col, idx) => {
        if (idx === 0) return col;
        return convertColumnHeader(col, targetUnit);
      });

      const newRows = (prev.sizeGuide.rows || []).map(row => {
        if (!Array.isArray(row)) return [];
        return row.map((cell, idx) => {
          if (idx === 0) return cell;
          return convertMeasurementValue(cell, currentUnit, targetUnit);
        });
      });

      return {
        ...prev,
        sizeGuide: {
          ...prev.sizeGuide,
          unit: targetUnit,
          columns: newColumns,
          rows: newRows
        }
      };
    });

    setRawDualInputs({});
    showToast(`Converted all table values and column headers to ${targetUnit === 'cm' ? 'Centimeters (cm)' : 'Inches (in)'}`, 'success');
  };

  const handleSizeGuideColumnNameChange = (colIdx, value) => {
    setFormData(prev => {
      const newCols = prev.sizeGuide.columns.map((c, i) => i === colIdx ? value : c);
      return { ...prev, sizeGuide: { ...prev.sizeGuide, columns: newCols } };
    });
  };

  const handleAddSizeGuideRow = () => {
    setFormData(prev => {
      const colCount = prev.sizeGuide.columns.length || 2;
      const newRow = Array(colCount).fill('');
      return { ...prev, sizeGuide: { ...prev.sizeGuide, rows: [...prev.sizeGuide.rows, newRow] } };
    });
  };

  const handleRemoveSizeGuideRow = (rowIdx) => {
    setFormData(prev => ({
      ...prev,
      sizeGuide: { ...prev.sizeGuide, rows: prev.sizeGuide.rows.filter((_, i) => i !== rowIdx) }
    }));
    setRawDualInputs({});
  };

  const handleAddSizeGuideColumn = () => {
    if (!newColumnName.trim()) {
      showToast('Please enter a column name', 'warning');
      return;
    }
    setFormData(prev => ({
      ...prev,
      sizeGuide: {
        ...prev.sizeGuide,
        columns: [...prev.sizeGuide.columns, newColumnName.trim()],
        rows: prev.sizeGuide.rows.map(r => [...r, ''])
      }
    }));
    setNewColumnName('');
  };

  const handleRemoveSizeGuideColumn = (colIdx) => {
    setFormData(prev => ({
      ...prev,
      sizeGuide: {
        ...prev.sizeGuide,
        columns: prev.sizeGuide.columns.filter((_, i) => i !== colIdx),
        rows: prev.sizeGuide.rows.map(r => r.filter((_, i) => i !== colIdx))
      }
    }));
    setRawDualInputs({});
  };

  // -------------------------------------------------------------
  // IMAGE HANDLING & COLOR LINKING LOGIC
  // -------------------------------------------------------------

  const onSelectFiles = async (e) => {
    const input = e.target;
    const picked = Array.from(input.files || []);
    // Reset input so the same files can be selected again later
    input.value = '';
    if (!picked.length) return;

    // Copy each photo into memory now, so moving/renaming/re-saving it on disk
    // (or an online-only cloud file) cannot break the upload when Save is pressed.
    const unreadable = [];
    const files = (await Promise.all(picked.map(file => readFileIntoMemory(file).catch(() => { unreadable.push(file.name); return null; }))))
      .filter(Boolean);
    if (unreadable.length > 0) {
      showToast(`${unreadable.length} photo(s) could not be read: ${unreadable.join(', ')}. If they are in OneDrive/Google Drive, download them to this computer first, then add them again.`, 'error');
    }
    if (!files.length) return;

    const newPending = [];
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/jpg'];

    files.forEach((file) => {
      if (!validTypes.includes(file.type) && !file.name.match(/\.(jpe?g|png|webp|avif)$/i)) {
        showToast(`${file.name}: Please upload a JPG, PNG, WEBP or AVIF image.`, 'warning');
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        showToast(`${file.name}: Image must be 10 MB or smaller.`, 'error');
        return;
      }

      // Duplicate prevention: check if a file with same name and size exists
      const isPendingDup = pendingImages.some(p => p.name === file.name && p.size === file.size);
      if (isPendingDup) {
        return; // silently skip exact duplicate from being re-added
      }

      newPending.push({
        file,
        preview: URL.createObjectURL(file), // create local preview
        name: file.name,
        size: file.size,
        isPrimary: false,
        color: uploadTargetColor || ''
      });
    });

    if (newPending.length > 0) {
      setPendingImages(prev => {
        const combined = [...prev, ...newPending];
        // Ensure at least one image is primary if none are
        const hasPrimary = combined.some(p => p.isPrimary) || existingImages.some(e => e.isPrimary);
        if (!hasPrimary && combined.length > 0) {
          combined[0].isPrimary = true;
        }
        return combined;
      });

      // Auto-analyze uploaded product image for dominant color suggestion (client-side, non-blocking)
      triggerColorDetectionForFile(newPending[0].file);
    }
  };

  const handleImageColorChange = (type, index, newColor) => {
    if (type === 'existing') {
      setExistingImages(prev => prev.map((img, i) => i === index ? { ...img, color: newColor, isColorPrimary: false } : img));
    } else {
      setPendingImages(prev => prev.map((img, i) => i === index ? { ...img, color: newColor, isColorPrimary: false } : img));
    }
  };

  // Mark one image as the cover photo for its linked colour (one per colour across stored + new images)
  const setColorPrimaryImage = (type, index) => {
    const list = type === 'existing' ? existingImages : pendingImages;
    const color = String(list[index]?.color || '').trim().toLowerCase();
    if (!color) return;
    const update = (isTarget) => (img, i) => {
      if (String(img.color || '').trim().toLowerCase() !== color) return img;
      return { ...img, isColorPrimary: isTarget(i) };
    };
    setExistingImages(prev => prev.map(update(i => type === 'existing' && i === index)));
    setPendingImages(prev => prev.map(update(i => type === 'pending' && i === index)));
    showToast(`Set as primary image for ${list[index].color}`, 'success');
  };

  const isColorPrimaryShown = (type, index) => {
    const all = normalizeColorPrimaries([...existingImages, ...pendingImages]);
    const offset = type === 'existing' ? 0 : existingImages.length;
    return !!all[offset + index]?.isColorPrimary;
  };

  const handleBulkTagAllImages = (targetColor) => {
    setExistingImages(prev => prev.map(img => ({ ...img, color: targetColor, isColorPrimary: false })));
    setPendingImages(prev => prev.map(img => ({ ...img, color: targetColor, isColorPrimary: false })));
    showToast(`Tagged all product images with color "${targetColor || 'All Colors'}"`, 'success');
  };

  const removePendingImage = (index) => {
    setPendingImages(prev => {
      const copy = [...prev];
      URL.revokeObjectURL(copy[index].preview);
      copy.splice(index, 1);
      return copy;
    });
  };

  const removeExistingImage = (index) => {
    setExistingImages(prev => {
      const copy = [...prev];
      const removed = copy.splice(index, 1)[0];
      if (removed.publicId || removed.path) {
        setImagesToDelete(d => [...d, removed.publicId || removed.path]);
      }
      return copy;
    });
  };

  const setPrimaryImage = (type, index) => {
    if (type === 'existing') {
      setExistingImages(prev => {
        const item = prev[index];
        if (!item) return prev;
        const rest = prev.filter((_, i) => i !== index).map(img => ({ ...img, isPrimary: false }));
        return [{ ...item, isPrimary: true }, ...rest];
      });
      setPendingImages(prev => prev.map(img => ({ ...img, isPrimary: false })));
    } else {
      setPendingImages(prev => {
        const item = prev[index];
        if (!item) return prev;
        const rest = prev.filter((_, i) => i !== index).map(img => ({ ...img, isPrimary: false }));
        return [{ ...item, isPrimary: true }, ...rest];
      });
      setExistingImages(prev => prev.map(img => ({ ...img, isPrimary: false })));
    }
  };

  const formatSize = (bytes) => (bytes / (1024 * 1024)).toFixed(2) + ' MB';

  // -------------------------------------------------------------
  // SAVE AND PUBLISH LOGIC
  // -------------------------------------------------------------

  const handleSave = async (saveAndNew = false, overrideOptions = null) => {
    if (submitting) return;
    setPublishMissingFields([]);

    const targetDisplayMode = overrideOptions?.displayMode || formData.displayMode || PRODUCT_DISPLAY_MODE.POS_ONLY;
    const isPosOnly = targetDisplayMode === PRODUCT_DISPLAY_MODE.POS_ONLY;

    // Validations
    if (!String(formData.name || '').trim()) return setError("Product Name is required.");
    const productSku = isEdit ? String(formData.sku || '').trim() : 'AUTO';
    if (!productSku) return setError("Product SKU is required. Enter a unique SKU such as SHT-BLK-001.");
    const mrp = parseFloat(formData.mrp);
    if (!mrp || mrp <= 0) return setError("MRP must be greater than ₹0.");

    const parsedSaleInput = parseFloat(formData.salePrice);
    const sale = (isPosOnly && (formData.salePrice === '' || formData.salePrice === null || formData.salePrice === undefined))
      ? mrp
      : parsedSaleInput;
    if (!sale || sale <= 0) return setError("Selling Price must be > 0.");
    if (sale > mrp) return setError("Selling price cannot be greater than MRP.");

    const costVal = formData.costPrice !== '' && formData.costPrice !== undefined && formData.costPrice !== null && !isNaN(Number(formData.costPrice))
      ? parseFloat(formData.costPrice)
      : null;
    // Purchase Rate is required: stock value (web inventory and POS) is calculated from it.
    if (costVal === null || costVal <= 0) return setError("Purchase Rate is required and must be greater than ₹0. Stock value is calculated from it.");
    const badVariantCost = (formData.variants || []).find(v => Number(v.costPrice) < 0);
    if (badVariantCost) return setError(`Purchase Rate for ${[badVariantCost.color, badVariantCost.size].filter(Boolean).join(' / ') || 'a variant'} cannot be negative.`);
    const gstPercent = Number(formData.gstPercent);
    if (formData.gstEnabled && (!Number.isFinite(gstPercent) || gstPercent <= 0 || gstPercent > 100))
      return setError('Enter a GST percentage from 0.01 to 100.');

    const rawCategory = (isCustomCategory ? customCategoryInput.trim() : formData.categoryId) || (isPosOnly ? 'SHIRTS' : '');
    const finalCategory = rawCategory.trim().toUpperCase();
    if (!finalCategory) {
      return setError("Category is required.");
    }

    if (!isPosOnly) {
      const missingForPublish = getMissingWebsitePublishFields(
        { ...formData, categoryId: finalCategory, category: finalCategory, mrp, salePrice: sale, costPrice: costVal },
        {
          requireDescription: isEdit && savedDisplayMode === PRODUCT_DISPLAY_MODE.POS_ONLY,
          hasImagesOverride: existingImages.length > 0 || pendingImages.length > 0
        }
      );
      if (missingForPublish.length > 0) {
        setPublishMissingFields(missingForPublish);
        return setError(`Please complete required website fields: ${missingForPublish.join(', ')}.`);
      }
    }

    let workingVariants = [...(formData.variants || [])];
    if (isPosOnly && workingVariants.length === 0 && customSizeName.trim()) {
      const posColor = toColorName(formData.posColorName) || 'Standard';
      const typedSize = customSizeName.trim();
      workingVariants = [{
        id: `${posColor}-${typedSize}-${Date.now()}`,
        color: posColor,
        size: typedSize,
        sku: buildVariantSku(productSku, posColor, typedSize, productId),
        stock: parseInt(customSizeStock, 10) || 0,
        price: sale,
        salePrice: sale,
        isDefaultPrice: true
      }];
    }
    if (isPosOnly && workingVariants.length === 0) {
      return setError("Please select at least one Size for this product.");
    }

    for (let v of workingVariants) {
      if (v.stock < 0) return setError("Variant stock cannot be negative.");
    }

    const skuCandidates = [
      productSku,
      ...workingVariants.map(variant => isEdit
        ? String(variant.sku || '').trim()
        : buildVariantSku(productSku, variant.color, variant.size, productId))
    ];
    if (skuCandidates.some(sku => !sku)) {
      return setError("Every product variant must have a SKU.");
    }
    const normalizedSkuCandidates = skuCandidates.map(sku => sku.toLowerCase());
    if (new Set(normalizedSkuCandidates).size !== normalizedSkuCandidates.length) {
      return setError("Product and variant SKUs must be unique. Check duplicate color/size variants.");
    }

    setSubmitting(true);
    setError(null);

    try {
      const finalProductId = isEdit ? id : productId;

      // Upload pending images with resilient multi-tier pipeline (ImageKit -> Firebase Storage -> Canvas <60KB)
      // Upload 3 images at a time instead of one by one; keep the original order.
      const uploadedSlots = new Array(pendingImages.length).fill(null);
      const failedUploads = [];
      const unreadableUploads = [];
      let doneCount = 0;
      let nextIndex = 0;
      const uploadWorker = async () => {
        while (nextIndex < pendingImages.length) {
          const i = nextIndex++;
          const item = pendingImages[i];
          try {
            const uploadResult = await uploadImageToImageKit(item.file, `products/${finalProductId}`);
            if (uploadResult?.source === 'embedded') {
              // Neither ImageKit nor Storage took it; embedding product photos would only
              // push the product over Firestore's 1 MB limit. Report the real reason.
              failedUploads.push({ name: item.name, reason: (uploadResult.reasons || []).join('; ') || 'image service unavailable' });
            } else if (uploadResult?.url) {
              uploadedSlots[i] = {
                url: uploadResult.url,
                publicId: uploadResult.fileId || null,
                alt: formData.name + ' - ' + (i + 1),
                isPrimary: item.isPrimary,
                color: item.color || '',
                isColorPrimary: !!item.isColorPrimary
              };
            } else {
              failedUploads.push({ name: item.name, reason: 'no image URL returned' });
            }
          } catch (uploadErr) {
            console.warn(`Upload error for ${item.name}:`, uploadErr);
            if (uploadErr?.code === 'FILE_UNREADABLE') unreadableUploads.push(i);
            else failedUploads.push({ name: item.name, reason: uploadErr?.message || 'unknown error' });
          }
          doneCount += 1;
          setUploadStatus(`Uploading images… ${doneCount} of ${pendingImages.length} done`);
        }
      };
      if (pendingImages.length > 0) {
        setUploadStatus(`Uploading images… 0 of ${pendingImages.length} done`);
        await Promise.all(Array.from({ length: Math.min(3, pendingImages.length) }, uploadWorker));
      }
      // Photos the browser can no longer read never succeed on retry: drop them so
      // the admin can add them again, and say exactly why.
      if (unreadableUploads.length > 0) {
        const names = unreadableUploads.map(i => pendingImages[i]?.name).filter(Boolean);
        setPendingImages(prev => {
          const left = prev.filter((_, i) => !unreadableUploads.includes(i));
          if (left.length > 0 && !left.some(p => p.isPrimary) && !existingImages.some(img => img.isPrimary)) left[0] = { ...left[0], isPrimary: true };
          return left;
        });
        throw new Error(`${names.length} photo(s) could not be read from this computer (${names.join(', ')}). They were probably moved, renamed or re-saved after you picked them, or are online-only OneDrive/Google Drive files. They have been removed from the list. Add them again, then press Save. Nothing was saved.`);
      }
      // Stop instead of silently saving the product without the photos that failed.
      if (failedUploads.length > 0) {
        const byReason = new Map();
        failedUploads.forEach(({ name, reason }) => byReason.set(reason, [...(byReason.get(reason) || []), name]));
        const details = [...byReason].map(([reason, names]) => `${names.join(', ')} — ${reason}`).join(' | ');
        throw new Error(`${failedUploads.length} photo(s) did not upload, so nothing was saved. ${details}. Press Save to try again; photos already added stay in the list.`);
      }
      const newlyUploaded = uploadedSlots.filter(Boolean);
      setUploadStatus(isPosOnly ? 'Saving POS product to shared catalog...' : 'Publishing product to store catalog...');

      // 3. Combine images and fix sort ordering with primary image guaranteed first (index 0)
      let combinedImages = [...existingImages, ...newlyUploaded];

      // Auto-assign primary if missing somehow
      if (combinedImages.length > 0 && !combinedImages.some(img => img.isPrimary)) {
        combinedImages[0].isPrimary = true;
      }

      // Strictly place the primary image at index 0
      combinedImages.sort((a, b) => {
        if (a.isPrimary && !b.isPrimary) return -1;
        if (!a.isPrimary && b.isPrimary) return 1;
        return 0;
      });

      combinedImages = normalizeColorPrimaries(combinedImages).map((img, idx) => ({
        url: img.url,
        publicId: img.publicId || null,
        isPrimary: idx === 0, // First item is primary
        color: toColorName(img.color),
        isColorPrimary: !!img.isColorPrimary,
        alt: img.alt || `${formData.name} - ${idx + 1}`,
        sortOrder: idx
      }));

      const primaryImg = combinedImages[0];
      const thumbnailUrl = primaryImg ? primaryImg.url : '';

      // Find default variant price selected by admin
      const defaultVariant = workingVariants.find(v => v.isDefaultPrice);
      const chosenDefaultSale = (defaultVariant && defaultVariant.price !== undefined && defaultVariant.price !== '' && !isNaN(Number(defaultVariant.price)) && Number(defaultVariant.price) > 0)
        ? parseFloat(defaultVariant.price)
        : sale;

      const finalCostPrice = costVal !== null ? costVal : 0;
      const normalizedVariants = workingVariants.map((v, idx) => {
        const vPrice = (v.price !== undefined && v.price !== '' && !isNaN(Number(v.price)) && Number(v.price) > 0)
          ? parseFloat(v.price)
          : sale;
        // Empty or ₹0 variant rate = inherit the product Purchase Rate.
        const vCost = Number(v.costPrice) > 0 ? parseFloat(v.costPrice) : finalCostPrice;
        const isDefault = defaultVariant ? !!v.isDefaultPrice : (idx === 0);
        return {
          ...v,
          color: toColorName(v.color) || v.color,
          sku: isEdit ? String(v.sku || '').trim() : buildVariantSku(productSku, v.color, v.size, productId),
          price: vPrice,
          salePrice: vPrice,
          costPrice: vCost,
          cost_price: vCost,
          purchasePrice: vCost,
          purchase_price: vCost,
          stock: parseInt(v.stock, 10) || 0,
          isDefaultPrice: isDefault
        };
      });

      if (normalizedVariants.length > 0 && !normalizedVariants.some(v => v.isDefaultPrice)) {
        normalizedVariants[0].isDefaultPrice = true;
      }

      const finalFrontPrice = chosenDefaultSale || sale;
      const autoDiscount = (mrp && finalFrontPrice && mrp > finalFrontPrice)
        ? Math.round(((mrp - finalFrontPrice) / mrp) * 100)
        : 0;

      const calculatedStock = normalizedVariants.reduce((acc, v) => acc + (v.stock || 0), 0);
      const inStockSizes = [...new Set(normalizedVariants.filter(v => (v.stock || 0) > 0).map(v => v.size))].filter(Boolean);
      const allSizes = [...new Set(normalizedVariants.map(v => v.size))].filter(Boolean);
      // Sanitize offersConfig for saving
      const cleanOffersItems = Array.isArray(formData.offersConfig?.items)
        ? formData.offersConfig.items
            .map(i => (typeof i === 'string' ? i : (i?.text || '')).trim())
            .filter(Boolean)
        : [];

      const sanitizedOffersConfig = {
        enabled: formData.offersConfig?.enabled !== false,
        useCustomOffers: Boolean(formData.offersConfig?.useCustomOffers),
        title: String(formData.offersConfig?.title || 'OFFERS FOR YOU – SHOP MORE, SAVE MORE!').trim(),
        items: cleanOffersItems
      };

      const rawSubCategory = (isCustomSubCategory ? customSubCategoryInput.trim() : (formData.subCategory || '')).trim();
      const finalSubCategory = rawSubCategory ? rawSubCategory.toUpperCase() : '';
      const finalCategoryKey = finalCategory.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const finalSubCategoryKey = finalSubCategory ? finalSubCategory.toLowerCase().replace(/[^a-z0-9]+/g, '-') : '';
      const cleanSlug = String(formData.slug || '').trim() || String(formData.name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
      const normalizedPosColor = toColorName(formData.posColorName);
      const finalColors = (formData.colors && formData.colors.length > 0)
        ? formData.colors
        : (normalizedPosColor ? [{ name: normalizedPosColor }] : []);

      const nextActive = overrideOptions?.forceActive !== undefined ? Boolean(overrideOptions.forceActive) : formData.active !== false;
      const payload = {
        ...formData,
        slug: cleanSlug,
        colors: finalColors,
        posColorName: formData.posColorName || normalizedPosColor || '',
        displayMode: targetDisplayMode,
        posEnabled: true,
        websiteVisible: !isPosOnly && nextActive,
        posOnly: isPosOnly,
        active: nextActive,
        mrpIncludesTax: Boolean(formData.mrpIncludesTax),
        taxInclusive: Boolean(formData.mrpIncludesTax),
        categoryId: finalCategory,
        category: finalCategory,
        categoryKey: finalCategoryKey,
        subCategory: finalSubCategory,
        subCategoryKey: finalSubCategoryKey,
        offersConfig: sanitizedOffersConfig,
        customOffers: sanitizedOffersConfig.useCustomOffers ? cleanOffersItems : [],
        offersTitle: sanitizedOffersConfig.title,
        sku: productSku,
        productDetails: sanitizeProductDetails(formData.productDetails),
        sizeGuide: sanitizeSizeGuideForFirestore(formData.sizeGuide),
        mrp: mrp,
        salePrice: finalFrontPrice,
        price: finalFrontPrice,
        costPrice: finalCostPrice,
        gstEnabled: formData.gstEnabled === true,
        gstPercent: formData.gstEnabled ? gstPercent : 0,
        cost_price: finalCostPrice,
        purchasePrice: finalCostPrice,
        purchase_price: finalCostPrice,
        compareAtPrice: mrp,
        discountPercentage: Math.max(0, autoDiscount),
        variants: normalizedVariants,
        stock: calculatedStock,
        sizes: inStockSizes.length > 0 ? inStockSizes : allSizes,
        allSizes: allSizes,
        images: combinedImages,
        thumbnailUrl: thumbnailUrl,
        image: thumbnailUrl, // Legacy fallback
      };

      // 4. Save to firestore
      let result;
      if (isEdit) {
        result = await updateProduct(id, payload);
      } else {
        result = await createProduct(payload, finalProductId); // Passing explicit ID
      }
      // Remove old files only after the product no longer references them.
      // Clean up removed files in the background; the save itself is already done.
      Promise.allSettled(imagesToDelete.map(fileId => deleteProductImage(fileId)));
      invalidateProductCache();
      setSavedDisplayMode(targetDisplayMode);
      setFormData(prev => ({
        ...prev,
        displayMode: targetDisplayMode,
        posEnabled: true,
        websiteVisible: !isPosOnly && nextActive,
        posOnly: isPosOnly,
        salePrice: finalFrontPrice,
        price: finalFrontPrice,
        variants: normalizedVariants
      }));

      if (overrideOptions?.stayInForm) {
        setSubmitting(false);
        showToast(
          overrideOptions.toastMessage || (isPosOnly
            ? 'Hidden from public website. Product remains active in POS and inventory.'
            : 'Product published on website while keeping existing SKUs and stock!'),
          'success'
        );
        return;
      }

      if (saveAndNew) {
        showToast(`Product "${result?.name || formData.name}" saved! Ready to add next product.`, 'success');
        setProductId(generateProductId());
        setSavedDisplayMode(PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE);
        setSelectedVariantColor('');
        setPublishMissingFields([]);
        setIsCustomCategory(false);
        setCustomCategoryInput('');
        setIsCustomSubCategory(false);
        setCustomSubCategoryInput('');
        setFormData({
          name: '',
          slug: '',
          sku: '',
          displayMode: PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
          posEnabled: true,
          websiteVisible: true,
          posColorName: '',
          mrpIncludesTax: true,
          categoryId: formData.categoryId || 'SHIRTS',
          shortDescription: '',
          description: '',
          mrp: '',
          salePrice: '',
          costPrice: '',
          gstEnabled: false,
          gstPercent: configuredGstPercent || '',
          colors: [],
          variants: [],
          offerEnabled: false,
          offerDiscountPercentage: 0,
          offerStartAt: '',
          offerEndAt: '',
          active: true,
          isTrending: false,
          subCategory: '',
          gsl: '',
          productDetails: { ...EMPTY_PRODUCT_DETAILS },
          sizeGuide: { enabled: false, unit: 'in', columns: [], rows: [] },
        });
        setExistingImages([]);
        setPendingImages([]);
        setImageColorSuggestion(null);
        setError(null);
        setSubmitting(false);
        if (isEdit) {
          if (isModal && onSaved) onSaved();
          else navigate('/admin/products/new');
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (result && result.name && result.name !== formData.name) {
        showToast(`Duplicate name detected. Automatically saved as "${result.name}"`, 'info');
      } else {
        showToast(
          isEdit
            ? 'Product updated successfully!'
            : (isPosOnly ? 'POS-only product saved! Available in POS & hidden from public website.' : 'Product created & published!'),
          'success'
        );
      }
      if (isModal && onSaved) {
        onSaved();
      } else {
        navigate('/admin/products');
      }
    } catch (err) {
      console.error('Save Error:', err);
      if (err.message && err.code?.includes('storage/unauthorized')) {
        setError("Failed to upload images: Storage Unauthorized. Make sure you are logged in as admin!");
      } else {
        setError(`Failed to save product: ${err.message}`);
      }
      setSubmitting(false);
    } finally {
      setUploadStatus('');
    }
  };

  const handlePublishOnWebsite = async () => {
    const rawCategory = (isCustomCategory ? customCategoryInput.trim() : formData.categoryId) || '';
    const candidateSale = formData.salePrice || formData.mrp;
    const missing = getMissingWebsitePublishFields(
      { ...formData, categoryId: rawCategory, category: rawCategory, salePrice: candidateSale },
      {
        requireDescription: savedDisplayMode === PRODUCT_DISPLAY_MODE.POS_ONLY,
        hasImagesOverride: existingImages.length > 0 || pendingImages.length > 0
      }
    );

    if (missing.length > 0) {
      handleDisplayModeChange(PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE);
      setPublishMissingFields(missing);
      if (!formData.salePrice && formData.mrp) {
        setFormData(prev => ({ ...prev, salePrice: prev.mrp, price: prev.mrp }));
      }
      setError(`Complete the required website information before publishing: ${missing.join(', ')}.`);
      showToast(`Complete ${missing.join(', ')} to publish on website.`, 'info', 6000);
      return;
    }

    await handleSave(false, {
      displayMode: PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE,
      forceActive: true,
      stayInForm: true,
      toastMessage: 'Product is now published on the public website! SKUs, Product Number, prices & stock preserved.'
    });
  };

  const handleHideFromWebsite = async () => {
    await handleSave(false, {
      displayMode: PRODUCT_DISPLAY_MODE.POS_ONLY,
      forceActive: true,
      stayInForm: true,
      toastMessage: 'Product hidden from public website. It remains active in POS billing and inventory.'
    });
  };

  if (loading) return <div style={{ padding: '40px' }}>Loading form...</div>;

  const activeMrp = parseFloat(formData.mrp) || 0;
  const activeSale = parseFloat(formData.salePrice) || 0;
  const isPosOnlyView = formData.displayMode === PRODUCT_DISPLAY_MODE.POS_ONLY;
  const effectiveSalePrice = activeSale > 0 ? activeSale : (isPosOnlyView ? activeMrp : 0);
  const activeCost = (formData.costPrice !== '' && formData.costPrice !== undefined && !isNaN(Number(formData.costPrice)))
    ? parseFloat(formData.costPrice)
    : null;
  const currentDiscount = (activeMrp && effectiveSalePrice && activeMrp > effectiveSalePrice)
    ? Math.round(((activeMrp - effectiveSalePrice) / activeMrp) * 100)
    : 0;
  const grossProfit = (effectiveSalePrice && activeCost !== null)
    ? Math.round((effectiveSalePrice - activeCost) * 100) / 100
    : null;
  const marginPercentage = (grossProfit !== null && effectiveSalePrice > 0)
    ? Math.round((grossProfit / effectiveSalePrice) * 100)
    : null;
  const calculatedTotalStock = formData.variants.reduce((acc, v) => acc + (v.stock || 0), 0);
  const GST_RATE_PRESETS = ['5', '10', '12', '18', '28'];

  const renderDiscountAndMarginBanner = () => (
    (currentDiscount > 0 || grossProfit !== null) ? (
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '12px' }}>
        {currentDiscount > 0 && (
          <div className="auto-discount-banner" style={{ flex: 1, margin: 0 }}>
            Automatic Customer Discount: <strong>{currentDiscount}% OFF</strong>
          </div>
        )}
        {grossProfit !== null && (
          <div
            style={{
              flex: 1,
              background: grossProfit >= 0 ? '#eff6ff' : '#fef2f2',
              color: grossProfit >= 0 ? '#1e40af' : '#b91c1c',
              padding: '14px',
              borderRadius: '8px',
              textAlign: 'center',
              fontWeight: 800,
              border: grossProfit >= 0 ? '1px solid #bfdbfe' : '1px solid #fecaca',
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
            }}
          >
            Gross Profit: <strong>₹{grossProfit}</strong> ({marginPercentage}% Gross Margin)
          </div>
        )}
      </div>
    ) : null
  );

  const renderGstSelectorBox = (inputId) => (
    <div className="admin-tax-box">
      <label className="admin-checkbox-param" style={{ margin: 0, cursor: 'pointer' }}>
        <input
          type="checkbox"
          name="gstEnabled"
          checked={formData.gstEnabled === true}
          onChange={(e) => {
            const enabled = e.target.checked;
            setFormData(prev => ({
              ...prev,
              gstEnabled: enabled,
              mrpIncludesTax: !enabled,
              gstPercent: enabled ? (prev.gstPercent || configuredGstPercent || '5') : ''
            }));
          }}
        />
        <span><strong>Add GST</strong></span>
      </label>
      {!formData.gstEnabled ? (
        <p style={{ margin: '6px 0 0 26px', fontSize: '12.5px', color: '#64748b', fontWeight: 600 }}>
          GST not ticked — no GST will be added.
        </p>
      ) : (
        <div className="admin-gst-rate-panel">
          <div className="admin-gst-rate-presets">
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Select GST Rate:</span>
            {GST_RATE_PRESETS.map(rate => {
              const isSelected = String(formData.gstPercent || '') === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  className={`admin-gst-rate-chip ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setFormData(prev => ({ ...prev, gstPercent: rate }))}
                >
                  {rate}%
                </button>
              );
            })}
          </div>
          <div className="admin-form-group price-field" style={{ marginBottom: 0, marginTop: '10px', maxWidth: '240px', padding: '12px 14px' }}>
            <label htmlFor={inputId}>GST Rate (%)</label>
            <input
              id={inputId}
              type="number"
              min="0.01"
              max="100"
              step="0.01"
              placeholder="e.g. 5 or 10"
              value={formData.gstPercent}
              onChange={(e) => setFormData(prev => ({ ...prev, gstPercent: e.target.value }))}
            />
          </div>
        </div>
      )}
    </div>
  );
  const primarySaveLabel = submitting
    ? (isPosOnlyView ? 'Saving...' : 'Publishing...')
    : (isEdit
        ? (savedDisplayMode === PRODUCT_DISPLAY_MODE.POS_ONLY && !isPosOnlyView ? '🚀 Publish on Website' : '✓ Save Changes')
        : (isPosOnlyView ? '💾 Save POS Product' : '🚀 Publish Product'));

  return (
    <div className={`admin-product-form-container ${isModal ? 'admin-product-form-container--modal' : ''}`}>
      <div className="admin-form-header-bar">
        <div className="admin-header-title-wrap">
          <button
            type="button"
            onClick={() => {
              if (isModal && onClose) onClose();
              else navigate('/admin/products');
            }}
            className="admin-top-back-link"
            style={{
              background: 'none',
              border: 'none',
              color: '#64748b',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '0 0 6px 0',
              letterSpacing: '0.3px',
              width: 'fit-content'
            }}
          >
            ← Back to Products
          </button>
          <h1 className="admin-title">{isEdit ? 'EDIT PRODUCT' : 'ADD NEW PRODUCT'}</h1>
          <div className="admin-header-subtitle" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
            <span
              title="Click to copy Unique Product ID"
              onClick={() => {
                navigator.clipboard?.writeText(productId);
                showToast(`Copied Product ID: ${productId}`, 'info');
              }}
              style={{
                background: '#f1f5f9',
                padding: '3px 8px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
                fontWeight: 700,
                fontFamily: 'monospace',
                color: '#0f172a',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <span>Unique ID: #{productId}</span>
              <span style={{ fontSize: '11px', opacity: 0.7 }}>📋</span>
            </span>
            <span style={{ color: '#64748b', fontSize: '12px' }}>
              {isEdit ? '• Edit pricing, inventory and photos' : '• Single-window product publishing with live inventory'}
            </span>
          </div>
        </div>

        {/* Top Quick Actions Bar (Immediate Access on Mobile & Desktop) */}
        <div className="admin-header-actions-bar">
          <span
            className={`admin-status-pill ${formData.active === false ? 'is-hidden' : (isPosOnlyView ? 'is-pos-only' : 'is-active')}`}
            title="Current channel visibility"
          >
            {formData.active === false
              ? '⚪ Inactive (Hidden Everywhere)'
              : (isPosOnlyView ? '🧾 POS ONLY (Hidden on Website)' : '🌐 POS + WEBSITE')}
          </span>

          <button
            type="button"
            onClick={() => {
              if (isModal && onClose) onClose();
              else navigate('/admin/products');
            }}
            className="admin-btn-secondary admin-top-cancel-btn"
            disabled={submitting}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => handleSave(true)}
            disabled={submitting}
            className="admin-btn-secondary"
            style={{
              fontWeight: 700,
              color: '#0f172a',
              background: '#f8fafc',
              borderColor: '#cbd5e1'
            }}
          >
            {submitting ? 'Saving...' : '＋ Save and New'}
          </button>

          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={submitting}
            className="admin-btn-primary admin-top-publish-btn"
          >
            {primarySaveLabel}
          </button>
        </div>
      </div>

      {error && <div className="admin-alert-error">{error}</div>}

      {publishMissingFields.length > 0 && (
        <div className="admin-publish-checklist-banner" role="alert">
          <strong>Complete website details to publish this product:</strong>
          <span>Missing: {publishMissingFields.join(', ')}. Fill them below and click <strong>🚀 Publish on Website</strong>.</span>
        </div>
      )}

      <div className="admin-form-grid">
        <div className="admin-form-main">
          {/* PRODUCT DISPLAY SETTINGS / WEBSITE VISIBILITY */}
          <section className="admin-form-section admin-visibility-section">
            <div className="admin-visibility-header">
              <div>
                <h3 style={{ margin: 0, border: 'none', paddingBottom: 4 }}>
                  {isEdit ? 'WEBSITE VISIBILITY' : 'PRODUCT DISPLAY SETTINGS'}
                </h3>
                <p className="admin-helper-text" style={{ margin: 0 }}>
                  {isEdit
                    ? 'Control whether this existing product appears in POS only or in both POS and your public website. SKUs, Product Number, prices & stock are always preserved.'
                    : 'Choose where this new product should be available. Default is POS + WEBSITE.'}
                </p>
              </div>
              {isEdit && (
                <div className="admin-visibility-quick-actions">
                  {(savedDisplayMode === PRODUCT_DISPLAY_MODE.POS_ONLY || isPosOnlyView) ? (
                    <button
                      type="button"
                      className="admin-btn-publish-web"
                      onClick={handlePublishOnWebsite}
                      disabled={submitting}
                    >
                      🌐 Publish on Website
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="admin-btn-hide-web"
                      onClick={handleHideFromWebsite}
                      disabled={submitting}
                    >
                      🧾 Hide from Website
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="admin-visibility-options">
              <label className={`admin-visibility-card ${isPosOnlyView ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name="productDisplayMode"
                  value={PRODUCT_DISPLAY_MODE.POS_ONLY}
                  checked={isPosOnlyView}
                  onChange={() => handleDisplayModeChange(PRODUCT_DISPLAY_MODE.POS_ONLY)}
                />
                <div className="admin-visibility-card-body">
                  <div className="admin-visibility-card-title">
                    <span>POS ONLY</span>
                  </div>
                  <p className="admin-visibility-card-desc">
                    Product will be available in POS billing and inventory but will NOT appear on my public shopping website.
                  </p>
                </div>
              </label>

              <label className={`admin-visibility-card ${!isPosOnlyView ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name="productDisplayMode"
                  value={PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE}
                  checked={!isPosOnlyView}
                  onChange={() => handleDisplayModeChange(PRODUCT_DISPLAY_MODE.POS_AND_WEBSITE)}
                />
                <div className="admin-visibility-card-body">
                  <div className="admin-visibility-card-title">
                    <span>POS + WEBSITE</span>
                    {!isEdit && <span className="admin-visibility-default-badge">Default</span>}
                  </div>
                  <p className="admin-visibility-card-desc">
                    Product will be available in both POS and the public shopping website.
                  </p>
                </div>
              </label>
            </div>
          </section>

          {/* POS ONLY Quick Entry Section */}
          {isPosOnlyView && (
            <section className="admin-form-section admin-pos-quick-section">
              <h3>Quick POS Product Entry</h3>
              <p className="admin-helper-text" style={{ marginTop: '-10px', marginBottom: '18px' }}>
                Fast POS-only entry. Website images, online descriptions, SEO and color hex pickers are not required.
              </p>

              <div className="admin-form-row">
                <div className="admin-form-group">
                  <label>1. Product Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g. Premium Shirt"
                    required
                  />
                </div>

                <div className="admin-form-group">
                  <div className="admin-field-header">
                    <label style={{ margin: 0 }}>Category (for Size Options)</label>
                    {!isCustomCategory ? (
                      <button
                        type="button"
                        className="admin-toggle-custom-btn"
                        onClick={() => {
                          setIsCustomCategory(true);
                          setCustomCategoryInput('');
                          setIsCustomSubCategory(false);
                        }}
                      >
                        + Custom Category
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="admin-toggle-custom-btn"
                        onClick={() => {
                          setIsCustomCategory(false);
                          setCustomCategoryInput('');
                          setFormData(prev => ({ ...prev, categoryId: 'SHIRTS', category: 'SHIRTS' }));
                        }}
                      >
                        ✕ Choose From List
                      </button>
                    )}
                  </div>
                  {!isCustomCategory ? (
                    <select
                      name="categoryId"
                      value={(formData.categoryId || 'SHIRTS').toUpperCase()}
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setIsCustomCategory(true);
                          setCustomCategoryInput('');
                        } else {
                          const val = e.target.value.toUpperCase();
                          setFormData(prev => ({ ...prev, categoryId: val, category: val, subCategory: '' }));
                        }
                      }}
                    >
                      {availableCategories.map(cat => (
                        <option key={cat} value={cat.toUpperCase()}>{cat.toUpperCase()}</option>
                      ))}
                      <option value="__custom__">+ Custom Category...</option>
                    </select>
                  ) : (
                    <div className="admin-custom-input-group">
                      <input
                        type="text"
                        placeholder="Enter category in CAPITAL"
                        value={customCategoryInput}
                        style={{ textTransform: 'uppercase' }}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setCustomCategoryInput(val);
                          setFormData(prev => ({ ...prev, categoryId: val, category: val }));
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="admin-form-group">
                  <label>2. Color Name(s)</label>
                  <div className="admin-custom-input-group">
                    <input
                      type="text"
                      name="posColorName"
                      value={formData.posColorName || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, posColorName: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddPosColor();
                        }
                      }}
                      placeholder={formData.colors.length > 0 ? 'Add another color (e.g. White, Olive)' : 'e.g. Black, White, Navy Blue'}
                    />
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      onClick={() => handleAddPosColor()}
                      style={{ padding: '10px 14px', whiteSpace: 'nowrap', background: '#0f172a', color: '#ffffff', borderColor: '#0f172a', fontWeight: 700 }}
                    >
                      + Add Color
                    </button>
                  </div>
                  <small style={{ color: '#64748b', display: 'block', marginTop: 4 }}>
                    Simple color name only (no hex picker). Click <strong>+ Add Color</strong> to add multiple colors, then select different sizes per color below.
                  </small>
                  {formData.colors.length > 0 && (
                    <div className="admin-pos-color-chips">
                      {formData.colors.map((c) => {
                        const isCurrentTarget = !applyToAllColors && getTargetColors()[0] === c.name;
                        const sizeCount = formData.variants.filter(v => toColorName(v.color) === c.name).length;
                        return (
                          <div key={c.name} className={`admin-pos-color-chip ${isCurrentTarget ? 'is-active' : ''}`}>
                            <button
                              type="button"
                              className="admin-pos-color-chip-select"
                              onClick={() => {
                                setApplyToAllColors(false);
                                setSelectedVariantColor(c.name);
                              }}
                              title={`Select ${c.name} to add or edit its sizes`}
                            >
                              {isCurrentTarget ? '✓ ' : ''}{c.name} ({sizeCount})
                            </button>
                            <button
                              type="button"
                              className="admin-pos-color-chip-remove"
                              onClick={() => handleRemovePosColor(c.name)}
                              title={`Remove ${c.name}`}
                              aria-label={`Remove ${c.name}`}
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="admin-form-row">
                <div className="admin-form-group price-field">
                  <label>4. MRP (INR) <span style={{ color: '#dc2626' }}>*</span></label>
                  <div className="price-input-wrapper">
                    <span>₹</span>
                    <input
                      type="number"
                      name="mrp"
                      value={formData.mrp}
                      onChange={handleChange}
                      placeholder="e.g. 999"
                      min="1"
                      step="any"
                    />
                  </div>
                </div>

                <div className="admin-form-group price-field highlight">
                  <label>5. Selling Price (INR)</label>
                  <div className="price-input-wrapper">
                    <span>₹</span>
                    <input
                      type="number"
                      name="salePrice"
                      value={formData.salePrice}
                      onChange={handleChange}
                      placeholder={formData.mrp ? String(formData.mrp) : 'e.g. 799'}
                      min="0"
                      step="any"
                    />
                  </div>
                  <span style={{ fontSize: '11px', color: '#854d0e', fontWeight: 600, marginTop: '6px', display: 'block' }}>
                    POS selling price (defaults to MRP if left blank).
                  </span>
                </div>

                <div className="admin-form-group price-field cost-field">
                  <label>6. Purchase Price (INR) <span style={{ color: '#dc2626' }}>*</span></label>
                  <div className="price-input-wrapper">
                    <span>₹</span>
                    <input
                      type="number"
                      name="costPrice"
                      value={formData.costPrice}
                      onChange={handleChange}
                      placeholder="e.g. 450"
                      min="0.01"
                      step="any"
                    />
                  </div>
                </div>
              </div>

              {renderDiscountAndMarginBanner()}

              <div style={{ marginTop: '16px' }}>
                {renderGstSelectorBox('posGstPercent')}
              </div>

              <div className="admin-pos-id-strip">
                <div><span>Product ID:</span> <strong>#{productId}</strong></div>
                <div><span>SKU:</span> <strong>{formData.sku || 'Assigned automatically when saved'}</strong></div>
                <div><span>Product Number / Barcode:</span> <strong>{formData.barcode || 'Assigned automatically when saved'}</strong></div>
              </div>
            </section>
          )}

          {/* Full Website Basic Info (POS + WEBSITE mode) */}
          {!isPosOnlyView && (<>
          <section className="admin-form-section">
            <h3>Basic Information</h3>
            <div className="admin-form-group">
              <label>Product Name</label>
              <input type="text" name="name" value={formData.name} onChange={handleChange} placeholder="Premium Oversized Cotton Shirt" />
            </div>
            <div className="admin-form-row">
              <div className="admin-form-group">
                <label>Unique Product ID (System Assigned)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="text"
                    value={productId}
                    readOnly
                    style={{ background: '#f8fafc', color: '#334155', fontFamily: 'monospace', fontWeight: 700, cursor: 'default' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(productId);
                      showToast(`Copied Product ID: ${productId}`, 'info');
                    }}
                    title="Copy Unique Product ID"
                    style={{
                      padding: '8px 12px',
                      background: '#f1f5f9',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#0f172a',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <span>📋</span>
                    <span>Copy</span>
                  </button>
                </div>
              </div>
              <div className="admin-form-group">
                <label>SKU (Stock Keeping Unit)</label>
                <input
                  type="text"
                  name="sku"
                  value={formData.sku}
                  onChange={handleChange}
                  placeholder="Assigned automatically when saved"
                  readOnly
                  title={isEdit ? 'SKU identity cannot be changed after product creation.' : 'Sequential SKU and barcodes are assigned when saved.'}
                />
                <small style={{ color: '#64748b' }}>
                  {isEdit ? 'SKU is locked after publishing.' : 'Auto sequence: BOG-000001. Assigned safely when saved.'}
                </small>
              </div>
              <div className="admin-form-group"><label>Barcode number</label><input readOnly value={formData.barcode || ''} placeholder="Assigned automatically when saved" /></div>
              <div className="admin-form-group">
                <label>Slug (URL Friendly)</label>
                <input type="text" name="slug" value={formData.slug} onChange={handleChange} />
              </div>
              {/* Category */}
              <div className="admin-form-group">
                <div className="admin-field-header">
                  <label style={{ margin: 0 }}>Category *</label>
                  {!isCustomCategory ? (
                    <button
                      type="button"
                      className="admin-toggle-custom-btn"
                      onClick={() => {
                        setIsCustomCategory(true);
                        setCustomCategoryInput('');
                        setIsCustomSubCategory(false);
                      }}
                    >
                      + Custom Category
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="admin-toggle-custom-btn"
                      onClick={() => {
                        setIsCustomCategory(false);
                        setCustomCategoryInput('');
                        setFormData(prev => ({ ...prev, categoryId: 'SHIRTS', category: 'SHIRTS' }));
                      }}
                    >
                      ✕ Choose From List
                    </button>
                  )}
                </div>

                {!isCustomCategory ? (
                  <select
                    name="categoryId"
                    value={(formData.categoryId || 'SHIRTS').toUpperCase()}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setIsCustomCategory(true);
                        setCustomCategoryInput('');
                        setIsCustomSubCategory(false);
                      } else {
                        const val = e.target.value.toUpperCase();
                        handleChange(e);
                        setFormData(prev => ({
                          ...prev,
                          categoryId: val,
                          category: val,
                          subCategory: ''
                        }));
                        setIsCustomSubCategory(false);
                      }
                    }}
                  >
                    {availableCategories.map(cat => (
                      <option key={cat} value={cat.toUpperCase()}>{cat.toUpperCase()}</option>
                    ))}
                    <option value="__custom__">+ Custom Category...</option>
                  </select>
                ) : (
                  <div className="admin-custom-input-group">
                    <input
                      type="text"
                      placeholder="Enter custom category in CAPITAL (e.g. VEST, UNDERWEAR, GYM WEAR)"
                      value={customCategoryInput}
                      style={{ textTransform: 'uppercase' }}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setCustomCategoryInput(val);
                        setFormData(prev => ({ ...prev, categoryId: val, category: val }));
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="admin-custom-cancel-btn"
                      onClick={() => {
                        setIsCustomCategory(false);
                        setCustomCategoryInput('');
                        setFormData(prev => ({ ...prev, categoryId: 'SHIRTS', category: 'SHIRTS' }));
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {/* Sub-Category */}
              <div className="admin-form-group">
                <div className="admin-field-header">
                  <label style={{ margin: 0 }}>Sub-Category / Fit Type</label>
                  {getSubCategories(formData.categoryId).length > 0 && (
                    !isCustomSubCategory ? (
                      <button
                        type="button"
                        className="admin-toggle-custom-btn"
                        onClick={() => {
                          setIsCustomSubCategory(true);
                          setCustomSubCategoryInput((formData.subCategory || '').toUpperCase());
                        }}
                      >
                        + Custom Sub-Category
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="admin-toggle-custom-btn"
                        onClick={() => {
                          setIsCustomSubCategory(false);
                          setCustomSubCategoryInput('');
                          setFormData(prev => ({ ...prev, subCategory: '' }));
                        }}
                      >
                        ✕ Choose From List
                      </button>
                    )
                  )}
                </div>

                {getSubCategories(formData.categoryId).length > 0 && !isCustomSubCategory ? (
                  <select
                    name="subCategory"
                    value={(formData.subCategory || '').toUpperCase()}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setIsCustomSubCategory(true);
                        setCustomSubCategoryInput('');
                        setFormData(prev => ({ ...prev, subCategory: '' }));
                      } else {
                        const val = e.target.value.toUpperCase();
                        setFormData(prev => ({ ...prev, subCategory: val }));
                      }
                    }}
                  >
                    <option value="">— Select Sub-Category —</option>
                    {getSubCategories(formData.categoryId).map(sub => (
                      <option key={sub} value={sub.toUpperCase()}>{sub.toUpperCase()}</option>
                    ))}
                    <option value="__custom__">+ Custom Sub-Category...</option>
                  </select>
                ) : (
                  <div className="admin-custom-input-group">
                    <input
                      type="text"
                      name="subCategory"
                      style={{ textTransform: 'uppercase' }}
                      placeholder={
                        (formData.categoryId || '').toUpperCase() === 'VEST'
                          ? 'e.g. PLAIN, LINING, COLORING or custom type'
                          : (formData.categoryId || '').toUpperCase() === 'UNDERWEAR'
                          ? 'e.g. LONG TRUNK, MINI TRUNK, BRIEF or custom type'
                          : 'Enter custom sub-category or fit type (in CAPITAL)'
                      }
                      value={formData.subCategory || ''}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setCustomSubCategoryInput(val);
                        setFormData(prev => ({ ...prev, subCategory: val }));
                      }}
                    />
                    {getSubCategories(formData.categoryId).length > 0 && (
                      <button
                        type="button"
                        className="admin-custom-cancel-btn"
                        onClick={() => {
                          setIsCustomSubCategory(false);
                          setCustomSubCategoryInput('');
                          setFormData(prev => ({ ...prev, subCategory: '' }));
                        }}
                      >
                        Choose From List
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
            {/* GSL Field for Shirts and T-Shirts */}
            {((formData.categoryId || '').toUpperCase() === 'T-SHIRTS' || (formData.categoryId || '').toUpperCase() === 'SHIRTS') && (
              <div className="admin-form-group">
                <label>GSL (Garment Spec Label — GSM / Fabric Weight / Quality)</label>
                <input
                  type="text"
                  name="gsl"
                  value={formData.gsl || ''}
                  onChange={handleChange}
                  placeholder="e.g. 180 GSM Cotton, Premium 220 GSM, Bio-Washed 240 GSM"
                />
              </div>
            )}
            <div className="admin-form-group">
              <label>Short Description</label>
              <textarea name="shortDescription" value={formData.shortDescription} onChange={handleChange} rows="2"></textarea>
            </div>

            {/* Product Details Editor */}
            <div style={{ marginTop: '18px', padding: '16px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div>
                  <label style={{ margin: 0, fontWeight: 700, color: '#0f172a', fontSize: '14px' }}>
                    Product Details (Storefront Accordion)
                  </label>
                  <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#64748b' }}>
                    Leave unchecked to show the standard default details. Enable to customize Fabric, Fit, Pattern, Origin, or add your own lines.
                  </p>
                </div>
                <label className="admin-checkbox-param" style={{ margin: 0, fontWeight: 700, fontSize: '13px', color: '#0f172a' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(formData.productDetails?.useCustom)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setFormData(prev => {
                        const curr = sanitizeProductDetails(prev.productDetails);
                        const hasAnyText = Boolean(
                          curr.fabric || curr.fit || curr.pattern || curr.countryOfOrigin || curr.customLines.length > 0
                        );
                        return {
                          ...prev,
                          productDetails: {
                            ...curr,
                            useCustom: checked,
                            ...(checked && !hasAnyText ? DEFAULT_PRODUCT_DETAILS : {}),
                          }
                        };
                      });
                    }}
                  />
                  Customize Product Details
                </label>
              </div>

              {formData.productDetails?.useCustom && (
                <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(prev => ({
                          ...prev,
                          productDetails: {
                            ...DEFAULT_PRODUCT_DETAILS,
                            useCustom: true,
                            customLines: [],
                          }
                        }));
                      }}
                      style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '4px 10px', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer', color: '#334155' }}
                    >
                      ↺ Reset to Default Values
                    </button>
                  </div>
                  <div className="admin-form-row">
                    <div className="admin-form-group">
                      <label>Fabric / Material</label>
                      <input
                        type="text"
                        placeholder={DEFAULT_PRODUCT_DETAILS.fabric}
                        value={formData.productDetails?.fabric ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData(prev => ({
                            ...prev,
                            productDetails: { ...(prev.productDetails || EMPTY_PRODUCT_DETAILS), useCustom: true, fabric: val }
                          }));
                        }}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label>Fit</label>
                      <input
                        type="text"
                        placeholder={DEFAULT_PRODUCT_DETAILS.fit}
                        value={formData.productDetails?.fit ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData(prev => ({
                            ...prev,
                            productDetails: { ...(prev.productDetails || EMPTY_PRODUCT_DETAILS), useCustom: true, fit: val }
                          }));
                        }}
                      />
                    </div>
                  </div>
                  <div className="admin-form-row">
                    <div className="admin-form-group">
                      <label>Pattern</label>
                      <input
                        type="text"
                        placeholder={DEFAULT_PRODUCT_DETAILS.pattern}
                        value={formData.productDetails?.pattern ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData(prev => ({
                            ...prev,
                            productDetails: { ...(prev.productDetails || EMPTY_PRODUCT_DETAILS), useCustom: true, pattern: val }
                          }));
                        }}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label>Country of Origin</label>
                      <input
                        type="text"
                        placeholder={DEFAULT_PRODUCT_DETAILS.countryOfOrigin}
                        value={formData.productDetails?.countryOfOrigin ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData(prev => ({
                            ...prev,
                            productDetails: { ...(prev.productDetails || EMPTY_PRODUCT_DETAILS), useCustom: true, countryOfOrigin: val }
                          }));
                        }}
                      />
                    </div>
                  </div>
                  <div className="admin-form-group" style={{ marginBottom: 0 }}>
                    <label>Additional Detail Lines (Optional — one per line, e.g. Sleeve: Full Sleeve)</label>
                    <textarea
                      rows="3"
                      placeholder={'Neck: Polo Collar\nSleeve: Full Sleeve\nWash Care: Machine Wash Cold'}
                      value={
                        Array.isArray(formData.productDetails?.customLines)
                          ? formData.productDetails.customLines.join('\n')
                          : (formData.productDetails?.extraDetails || '')
                      }
                      onChange={(e) => {
                        const lines = e.target.value.split('\n');
                        setFormData(prev => ({
                          ...prev,
                          productDetails: {
                            ...(prev.productDetails || EMPTY_PRODUCT_DETAILS),
                            useCustom: true,
                            customLines: lines,
                          }
                        }));
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Live Customer Preview */}
              <div style={{ marginTop: '12px', padding: '10px 14px', background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>
                  Customer View ({formData.productDetails?.useCustom ? 'Custom' : 'Current Default'}):
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: '#334155', lineHeight: 1.6 }}>
                  {resolveProductDetailRows(formData).map((row, idx) => (
                    <li key={`${row.label || 'preview'}-${idx}`}>
                      {row.label ? <><strong>{row.label}:</strong> {row.value}</> : row.value}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Pricing */}
          <section className="admin-form-section">
            <h3 style={{ color: '#dc2626' }}>Pricing &amp; Cost (Crucial)</h3>
            <div className="admin-form-row">
              <div className="admin-form-group price-field">
                <label>MRP (Maximum Retail Price)</label>
                <div className="price-input-wrapper">
                  <span>₹</span>
                  <input type="number" name="mrp" value={formData.mrp} onChange={handleChange} placeholder="2499" min="0" />
                </div>
              </div>
              <div className="admin-form-group price-field highlight">
                <label>SALE PRICE (Storefront Selling Price)</label>
                <div className="price-input-wrapper">
                  <span>₹</span>
                  <input type="number" name="salePrice" value={formData.salePrice} onChange={handleChange} placeholder="1499" min="0" />
                </div>
              </div>
              <div className="admin-form-group price-field cost-field">
                <label>PURCHASE RATE (Synced to POS) <span style={{ color: '#dc2626' }} aria-hidden="true">*</span></label>
                <div className="price-input-wrapper">
                  <span>₹</span>
                  <input
                    type="number"
                    name="costPrice"
                    value={formData.costPrice}
                    onChange={handleChange}
                    placeholder="e.g. 750"
                    min="0.01"
                    step="any"
                    aria-required="true"
                  />
                </div>
                <span style={{ fontSize: '11px', color: '#166534', fontWeight: 600, marginTop: '6px', display: 'block' }}>
                  Purchase/Mfg rate. Synced to POS system.
                </span>
              </div>
            </div>

            <div style={{ marginTop: 16 }}>
              {renderGstSelectorBox('gstPercent')}
            </div>

            {renderDiscountAndMarginBanner()}
          </section>

          {/* Professional Image Upload & Color Linking Section */}
          <section className="admin-form-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, paddingBottom: 0, border: 'none' }}>
                  📸 Product Images &amp; Color Linking <span style={{ fontSize: '12px', fontWeight: 'normal', color: '#666' }}>(Max 10MB per image)</span>
                </h3>
                <p className="admin-helper-text" style={{ margin: '4px 0 0' }}>
                  Link images to specific colors (multiple images allowed per color, like different angles/poses). Customers will see corresponding photos when selecting colors!
                </p>
              </div>
            </div>

            {/* Upload Controls & Color Presets Toolbar */}
            <div className="admin-image-upload-wrapper" style={{ background: '#f8fafc', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>

                {/* Left: Upload Button & Target Color */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <label className="admin-btn-secondary admin-upload-trigger" style={{ background: '#0f172a', color: '#ffffff', cursor: 'pointer', margin: 0 }}>
                    + UPLOAD IMAGES
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={onSelectFiles}
                      style={{ display: 'none' }}
                    />
                  </label>

                  {formData.colors.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>Tag new uploads as:</span>
                      <select
                        value={uploadTargetColor}
                        onChange={(e) => setUploadTargetColor(e.target.value)}
                        style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: 700, background: '#ffffff' }}
                      >
                        <option value="">All Colors (General)</option>
                        {formData.colors.map(c => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Right: Quick Bulk Tag All */}
                {formData.colors.length > 0 && (existingImages.length > 0 || pendingImages.length > 0) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Bulk tag ALL images to:</span>
                    <select
                      id="bulkColorSelect"
                      defaultValue=""
                      style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', background: '#ffffff' }}
                    >
                      <option value="">All Colors (General)</option>
                      {formData.colors.map(c => (
                        <option key={c.name} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById('bulkColorSelect');
                        handleBulkTagAllImages(el ? el.value : '');
                      }}
                      style={{ padding: '6px 12px', background: '#e2e8f0', color: '#1e293b', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Apply
                    </button>
                  </div>
                )}
              </div>
              <p className="admin-helper-text" style={{ marginTop: '8px', marginBottom: 0 }}>
                💡 Tip: Upload multiple images per color (e.g. front view, back view, zoom detail for Beige, Black, etc.).
              </p>
            </div>

            <div className="admin-images-grid">
              {/* Existing Images */}
              {existingImages.map((img, idx) => (
                <div key={'existing-' + idx} className={`admin-image-card ${img.isPrimary ? 'is-primary' : ''}`}>
                  <div style={{ position: 'relative' }}>
                    <img src={img.url} alt="Stored Product Preview" className="admin-image-thumb" />
                    {img.color && (
                      <span className="admin-image-color-badge" style={{ position: 'absolute', bottom: '6px', left: '6px', background: 'rgba(0,0,0,0.75)', color: '#fff', fontSize: '10.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '12px', backdropFilter: 'blur(4px)' }}>
                        🎨 {img.color}
                      </span>
                    )}
                  </div>
                  <div className="admin-image-meta">
                    <div className="admin-image-status">Active Store Image</div>

                    {/* Color Tag Dropdown */}
                    <div style={{ margin: '6px 0 10px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Linked Color:</label>
                      <select
                        value={img.color || ''}
                        onChange={(e) => handleImageColorChange('existing', idx, e.target.value)}
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: 600, background: '#ffffff', width: '100%' }}
                      >
                        <option value="">All Colors (General)</option>
                        {formData.colors.map(c => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                        {img.color && !formData.colors.some(c => c.name === img.color) && (
                          <option value={img.color}>{img.color} (not in colour list)</option>
                        )}
                      </select>
                    </div>

                    <div className="admin-image-actions">
                      <button
                        type="button"
                        onClick={() => handleManualDetectFromImage(img.url)}
                        className="btn-set-primary"
                        style={{ background: '#f5f3ff', color: '#7c3aed', borderColor: '#ddd6fe' }}
                        title="Detect dominant color from this image"
                      >
                        🎨 Detect Color
                      </button>
                      {!img.isPrimary && (
                        <button onClick={() => setPrimaryImage('existing', idx)} className="btn-set-primary">Make Primary</button>
                      )}
                      {img.isPrimary && <span className="primary-label">PRIMARY</span>}
                      {img.color && (isColorPrimaryShown('existing', idx)
                        ? <span className="color-primary-label" title={`Shown first when customers pick ${img.color}`}>★ {img.color} cover</span>
                        : <button type="button" onClick={() => setColorPrimaryImage('existing', idx)} className="btn-set-color-primary" title={`Show this image first when customers pick ${img.color}`}>☆ Set as {img.color} cover</button>
                      )}
                      <button onClick={() => removeExistingImage(idx)} className="btn-remove-image">Remove</button>
                    </div>
                  </div>
                </div>
              ))}

              {/* Pending Images */}
              {pendingImages.map((fileObj, idx) => (
                <div key={'pending-' + idx} className={`admin-image-card pending-card ${fileObj.isPrimary ? 'is-primary' : ''}`}>
                  <div style={{ position: 'relative' }}>
                    <img src={fileObj.preview} alt="Upload Preview" className="admin-image-thumb" />
                    {fileObj.color && (
                      <span className="admin-image-color-badge" style={{ position: 'absolute', bottom: '6px', left: '6px', background: 'rgba(0,0,0,0.75)', color: '#fff', fontSize: '10.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '12px', backdropFilter: 'blur(4px)' }}>
                        🎨 {fileObj.color}
                      </span>
                    )}
                  </div>
                  <div className="admin-image-meta">
                    <strong>{fileObj.name}</strong>
                    <div className="admin-image-size">Size: {formatSize(fileObj.size)} ✅</div>

                    {/* Color Tag Dropdown */}
                    <div style={{ margin: '6px 0 10px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Linked Color:</label>
                      <select
                        value={fileObj.color || ''}
                        onChange={(e) => handleImageColorChange('pending', idx, e.target.value)}
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: 600, background: '#ffffff', width: '100%' }}
                      >
                        <option value="">All Colors (General)</option>
                        {formData.colors.map(c => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                        {fileObj.color && !formData.colors.some(c => c.name === fileObj.color) && (
                          <option value={fileObj.color}>{fileObj.color} (not in colour list)</option>
                        )}
                      </select>
                    </div>

                    <div className="admin-image-actions">
                      <button
                        type="button"
                        onClick={() => handleManualDetectFromImage(fileObj.file || fileObj.preview)}
                        className="btn-set-primary"
                        style={{ background: '#f5f3ff', color: '#7c3aed', borderColor: '#ddd6fe' }}
                        title="Detect dominant color from this image"
                      >
                        🎨 Detect Color
                      </button>
                      {!fileObj.isPrimary && (
                        <button onClick={() => setPrimaryImage('pending', idx)} className="btn-set-primary">Make Primary</button>
                      )}
                      {fileObj.isPrimary && <span className="primary-label">PRIMARY</span>}
                      {fileObj.color && (isColorPrimaryShown('pending', idx)
                        ? <span className="color-primary-label" title={`Shown first when customers pick ${fileObj.color}`}>★ {fileObj.color} cover</span>
                        : <button type="button" onClick={() => setColorPrimaryImage('pending', idx)} className="btn-set-color-primary" title={`Show this image first when customers pick ${fileObj.color}`}>☆ Set as {fileObj.color} cover</button>
                      )}
                      <button onClick={() => removePendingImage(idx)} className="btn-remove-image">Remove</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {existingImages.length === 0 && pendingImages.length === 0 && (
              <div style={{ padding: '24px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', color: '#64748b' }}>
                No images selected yet. Please click <strong>+ UPLOAD IMAGES</strong> above to add photos.
              </div>
            )}
          </section>

          {/* Visual Color Selector Section */}
          <section className="admin-form-section">
            <VisualColorSelector
              selectedColors={formData.colors}
              onChange={handleColorsChange}
              imageSuggestion={imageColorSuggestion}
              onAcceptSuggestion={handleAcceptColorSuggestion}
              onDismissSuggestion={() => setImageColorSuggestion(null)}
              onDetectFromImage={() => handleManualDetectFromImage()}
              hasImages={existingImages.length > 0 || pendingImages.length > 0}
              showToast={showToast}
            />
          </section>
          </>)}

          {/* Sizes & Inventory Section */}
          <section className="admin-form-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, paddingBottom: 0, border: 'none' }}>📦 {isPosOnlyView ? '3. Sizes & Stock (POS Inventory)' : 'Sizes & Inventory Management'}</h3>
                <p className="admin-helper-text" style={{ margin: '4px 0 0' }}>
                  Smart category sizing (Clothes in sizes, Perfumes in ml, Accessories in Free Size). Adding a new size keeps all existing SKUs and barcodes unchanged.
                </p>
              </div>
              <span style={{ padding: '4px 10px', background: '#f1f5f9', color: '#0f172a', borderRadius: '6px', fontSize: '12px', fontWeight: 700, border: '1px solid #cbd5e1' }}>
                Mode: {formData.categoryId || 'SHIRTS'} ({(/perfume|attar|deo/i.test(formData.categoryId || '')) ? 'Volumes in ml' : ((formData.categoryId || '').toUpperCase() === 'JEANS' || (formData.categoryId || '').toUpperCase() === 'TROUSERS' || (formData.categoryId || '').toUpperCase() === 'FORMAL PANT') ? 'Waist Inches' : 'Apparel / Standard'})
              </span>
            </div>

            {/* Target Color Selector (Works for both POS multi-color and Website multi-color) */}
            {formData.colors.length > 0 ? (
              <div style={{ padding: '14px 18px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>Managing sizes for color:</label>
                  <select
                    value={getTargetColors()[0] || formData.colors[0]?.name}
                    onChange={(e) => setSelectedVariantColor(e.target.value)}
                    disabled={applyToAllColors}
                    style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: 700, background: '#fff' }}
                  >
                    {formData.colors.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#475569', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={applyToAllColors}
                    onChange={(e) => setApplyToAllColors(e.target.checked)}
                    style={{ width: '16px', height: '16px', accentColor: '#0f172a' }}
                  />
                  Apply added sizes &amp; stock to ALL colors at once
                </label>
              </div>
            ) : isPosOnlyView ? (
              <div style={{ padding: '10px 16px', background: '#f0f9ff', color: '#0369a1', border: '1px solid #bae6fd', borderRadius: '8px', fontSize: '13px', fontWeight: 600, marginBottom: '20px' }}>
                🧾 Adding sizes for color: <strong>{toColorName(formData.posColorName) || 'Standard'}</strong> — To add more colors with different sizes, type each color in <strong>2. Color Name(s)</strong> and click <strong>+ Add Color</strong>.
              </div>
            ) : (
              <div style={{ padding: '10px 16px', background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', borderRadius: '8px', fontSize: '13px', fontWeight: 600, marginBottom: '20px' }}>
                💡 Standard Mode (No color variation required for {formData.categoryId || 'this product'} — you can add sizes directly!)
              </div>
            )}

            {/* Step 1: 1-Click Quick Add Common Sizes */}
            {(() => {
              const activeCat = (formData.categoryId || 'SHIRTS').toUpperCase();
              const batchPresets = getCommonBatchSizes(activeCat);
              return (
                <div style={{ padding: '16px 20px', background: '#fafaf9', border: '1px solid #e7e5e4', borderRadius: '10px', marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                      <strong style={{ fontSize: '13.5px', color: '#1c1917', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        ⚡ 1-Click Batch Add Popular Sizes:
                      </strong>
                      <span style={{ fontSize: '12.5px', color: '#78716c' }}>
                        Popular for {activeCat}: ({batchPresets.join(', ')})
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#44403c' }}>Stock each:</span>
                      <input
                        type="number"
                        min="0"
                        value={initialStockInput}
                        onChange={(e) => setInitialStockInput(parseInt(e.target.value, 10) || 0)}
                        style={{ width: '65px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', textAlign: 'center', background: '#fff' }}
                      />
                      <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#44403c' }}>Price (₹):</span>
                      <input
                        type="number"
                        min="0"
                        placeholder={formData.salePrice || 'Sale Price'}
                        value={initialPriceInput}
                        onChange={(e) => setInitialPriceInput(e.target.value)}
                        style={{ width: '85px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', textAlign: 'center', background: '#fff' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleBatchAddSizes(batchPresets, initialStockInput, initialPriceInput)}
                        className="admin-btn-secondary"
                        style={{ padding: '7px 14px', fontSize: '12.5px', fontWeight: 700, background: '#0f172a', color: '#fff', cursor: 'pointer' }}
                      >
                        + Add All {batchPresets.length} Sizes Now
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Step 2: Category Preset Chips & Custom Size Input */}
            {(() => {
              const activeCat = (formData.categoryId || 'SHIRTS').toUpperCase();
              const catSizes = getCategorySizes(activeCat);
              const isPerfume = (activeCat || '').toLowerCase().includes('perfume');
              return (
                <div style={{ marginBottom: '24px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: '#1c1917', marginBottom: '8px' }}>
                    Or Pick Individual {isPerfume ? 'Volumes (ml)' : 'Sizes'}:
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
                    {catSizes.map(sz => {
                      const targetCol = getTargetColors()[0] || 'Standard';
                      const alreadyAdded = formData.variants.some(v => v.color === targetCol && v.size === sz);
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => handleAddSizeWithStock(sz, initialStockInput, initialPriceInput)}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '20px',
                            border: alreadyAdded ? '1px solid #86efac' : '1px solid #cbd5e1',
                            background: alreadyAdded ? '#f0fdf4' : '#ffffff',
                            color: alreadyAdded ? '#15803d' : '#334155',
                            fontSize: '13px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.15s'
                          }}
                        >
                          {alreadyAdded ? '✓ ' + sz : '+ ' + sz}
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Size Form */}
                  <form onSubmit={handleAddCustomSize} style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', padding: '14px 18px', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>Custom Size:</span>
                    <input
                      type="text"
                      placeholder={isPerfume ? "e.g. 250ml or 100ml Tester" : "e.g. 44 Slim or Custom Fit or XXL"}
                      value={customSizeName}
                      onChange={(e) => setCustomSizeName(e.target.value)}
                      style={{ flex: '1', minWidth: '160px', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#fff' }}
                    />
                    <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>Stock:</span>
                    <input
                      type="number"
                      min="0"
                      value={customSizeStock}
                      onChange={(e) => setCustomSizeStock(parseInt(e.target.value, 10) || 0)}
                      style={{ width: '65px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', textAlign: 'center', background: '#fff' }}
                    />
                    <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>Price (₹):</span>
                    <input
                      type="number"
                      min="0"
                      placeholder={formData.salePrice || "Price"}
                      value={customSizePrice}
                      onChange={(e) => setCustomSizePrice(e.target.value)}
                      style={{ width: '80px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', textAlign: 'center', background: '#fff' }}
                    />
                    <button
                      type="submit"
                      className="admin-btn-secondary"
                      style={{ padding: '8px 16px', fontSize: '13px', fontWeight: 700, background: '#1e293b', color: '#fff', cursor: 'pointer' }}
                    >
                      + Add Custom Size
                    </button>
                  </form>
                </div>
              );
            })()}

            {/* Step 3: Variants Table with Size-Wise Price & Stock Managers */}
            {formData.variants.length > 0 ? (
              <div style={{ marginTop: '24px' }}>
                {/* Bulk Stock & Price Manager Bar */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px', padding: '14px 18px', background: '#f1f5f9', borderRadius: '8px', border: '1px solid #cbd5e1', marginBottom: '16px' }}>
                  {/* Bulk Stock */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>📦 Set ALL Stocks to:</span>
                    <input
                      type="number"
                      min="0"
                      value={bulkStockToApply}
                      onChange={(e) => setBulkStockToApply(parseInt(e.target.value, 10) || 0)}
                      style={{ width: '65px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', textAlign: 'center', background: '#fff' }}
                    />
                    <button
                      type="button"
                      onClick={handleApplyBulkStock}
                      style={{ padding: '6px 12px', background: '#0f172a', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Apply Stock
                    </button>
                  </div>

                  {/* Bulk Price */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>💰 Set ALL Prices to:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#64748b' }}>₹</span>
                      <input
                        type="number"
                        min="0"
                        placeholder={formData.salePrice || 'Price'}
                        value={bulkPriceToApply}
                        onChange={(e) => setBulkPriceToApply(e.target.value)}
                        style={{ width: '80px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', textAlign: 'center', background: '#fff' }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyBulkPrice}
                      style={{ padding: '6px 12px', background: '#166534', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Apply Price
                    </button>
                  </div>
                </div>

                <div style={{ marginBottom: '8px', padding: '8px 12px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', fontSize: '12.5px', color: '#166534', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>🔘</span>
                  <span><strong>Display Price on Front:</strong> Select the radio button (✓ Front Price) below for the size/volume you want to display on the storefront product card.</span>
                </div>

                {/* Responsive Table Wrapper */}
                {(() => {
                  const showColorColumn = formData.colors.length > 0 || formData.variants.some(v => v.color && String(v.color).toLowerCase() !== 'standard');
                  return (
                <div className="admin-table-scroll-wrapper">
                  <table className="admin-variant-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={{ width: '140px', textAlign: 'center' }}>FRONT PRICE (TICK)</th>
                        {showColorColumn && <th>COLOR</th>}
                        <th>SIZE / VOLUME</th>
                        <th>SKU</th>
                        <th>PRICE (₹)</th>
                        <th>PURCHASE RATE (₹)</th>
                        <th>STOCK QUANTITY (LIVE)</th>
                        <th>STATUS</th>
                        <th>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {formData.variants.map((v) => (
                        <tr key={v.id} style={{ background: v.isDefaultPrice ? '#f0fdf4' : 'transparent', transition: 'background 0.2s ease' }}>
                          <td style={{ textAlign: 'center' }}>
                            <label
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                cursor: 'pointer',
                                padding: '4px 10px',
                                borderRadius: '6px',
                                border: v.isDefaultPrice ? '1.5px solid #16a34a' : '1px solid #cbd5e1',
                                background: v.isDefaultPrice ? '#dcfce7' : '#ffffff',
                                transition: 'all 0.15s ease',
                                userSelect: 'none'
                              }}
                              title="Tick this size's price to display on front catalog cards"
                            >
                              <input
                                type="radio"
                                name="frontDefaultPrice"
                                checked={!!v.isDefaultPrice}
                                onChange={() => handleSetDefaultFrontPrice(v.id)}
                                style={{ width: '15px', height: '15px', accentColor: '#16a34a', cursor: 'pointer' }}
                              />
                              <span style={{ fontSize: '11px', fontWeight: 700, color: v.isDefaultPrice ? '#166534' : '#64748b' }}>
                                {v.isDefaultPrice ? '✓ Front Price' : 'Display Front'}
                              </span>
                            </label>
                          </td>
                          {showColorColumn && (
                            <td><strong>{v.color}</strong></td>
                          )}
                          <td>
                            <span style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
                              {v.size}
                            </span>
                          </td>
                          <td style={{ fontSize: '12px', color: '#64748b' }}>{isEdit ? v.sku : 'Assigned on save'}<small style={{ display: 'block' }}>Barcode: {v.barcode || 'Assigned on save'}</small></td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>₹</span>
                              <input
                                type="number"
                                min="0"
                                placeholder={formData.salePrice || "Price"}
                                value={v.price !== undefined ? v.price : (formData.salePrice || '')}
                                onChange={(e) => updateVariantPrice(v.id, e.target.value)}
                                style={{ width: '85px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '14px', background: '#fff' }}
                              />
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ fontSize: '13px', fontWeight: 600, color: '#166534' }}>₹</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                placeholder={formData.costPrice || "Purchase Rate"}
                                value={v.costPrice !== undefined ? v.costPrice : ''}
                                onChange={(e) => updateVariantCost(v.id, e.target.value)}
                                title="Variant purchase rate synced to POS"
                                style={{ width: '85px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #bbf7d0', fontWeight: 700, fontSize: '14px', background: '#f0fdf4', color: '#14532d' }}
                              />
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <input
                                type="number"
                                min="0"
                                value={v.stock}
                                onChange={(e) => updateVariantStock(v.id, e.target.value)}
                                style={{ width: '75px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '14px', background: '#fff' }}
                              />
                              <span style={{ fontSize: '12px', color: '#64748b' }}>units</span>
                            </div>
                          </td>
                          <td>
                            {(parseInt(v.stock, 10) || 0) > 0 ? (
                              <span style={{ color: '#16a34a', fontWeight: 700, fontSize: '12px' }}>
                                ✓ In Stock
                              </span>
                            ) : (
                              <span style={{ color: '#dc2626', fontWeight: 700, fontSize: '12px' }}>
                                ⚠ Out of Stock
                              </span>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="admin-btn-text text-danger"
                              onClick={() => removeVariant(v.id)}
                              style={{ fontSize: '12px' }}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                  );
                })()}

                <div className="admin-total-stock-banner" style={{ marginTop: '16px' }}>
                  TOTAL PRODUCT STOCK (ALL SIZES COMBINED): <strong>{calculatedTotalStock} UNITS</strong>
                </div>
              </div>
            ) : (
              <div style={{ padding: '32px', textAlign: 'center', background: '#fafaf9', borderRadius: '8px', border: '1px dashed #d6d3d1', color: '#78716c' }}>
                <p style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 600 }}>No sizes added yet for this product.</p>
                <p style={{ margin: 0, fontSize: '12.5px' }}>Click any preset size chip above or click <strong>"1-Click Batch Add"</strong> to instantly initialize all sizes with stock.</p>
              </div>
            )}
          </section>

          {/* Custom Size Guide Builder & Promotional Offers (POS + WEBSITE mode) */}
          {!isPosOnlyView && (<>
          <section className="admin-form-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
              <div>
                <h3 style={{ margin: 0, paddingBottom: 0, border: 'none' }}>📐 Custom Size Guide</h3>
                <p className="admin-helper-text" style={{ margin: '4px 0 0' }}>
                  Upload a photo of the size chart, or enter the table manually (load a template or build your own).
                </p>
              </div>
              <label className="admin-checkbox-param" style={{ background: formData.sizeGuide?.enabled ? '#f0fdf4' : '#f8fafc', padding: '10px 16px', borderRadius: '8px', border: formData.sizeGuide?.enabled ? '1px solid #86efac' : '1px solid #e2e8f0' }}>
                <input
                  type="checkbox"
                  checked={!!formData.sizeGuide?.enabled}
                  onChange={(e) => handleToggleSizeGuide(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: '#16a34a' }}
                />
                <span style={{ fontWeight: 700, color: formData.sizeGuide?.enabled ? '#166534' : '#64748b', fontSize: '13px' }}>
                  {formData.sizeGuide?.enabled ? '✓ Custom Guide Enabled' : 'Enable Custom Guide'}
                </span>
              </label>
            </div>

            {formData.sizeGuide?.enabled && (
              <div className="sg-builder-wrap">
                {/* Choose how to provide the size chart: upload a photo or enter it manually */}
                <div className="sg-source-tabs" role="tablist" aria-label="Size chart source">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sgSource === 'photo'}
                    className={`sg-source-tab ${sgSource === 'photo' ? 'active' : ''}`}
                    onClick={() => setSgSource('photo')}
                  >
                    📷 Upload Photo
                    {formData.sizeGuide?.imageUrl && <span className="sg-source-dot" title="Photo added" />}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sgSource === 'manual'}
                    className={`sg-source-tab ${sgSource === 'manual' ? 'active' : ''}`}
                    onClick={() => setSgSource('manual')}
                  >
                    ✍️ Enter Manually
                    {formData.sizeGuide?.columns?.length > 1 && formData.sizeGuide?.rows?.length > 0 && <span className="sg-source-dot" title="Table added" />}
                  </button>
                </div>

                {sgSource === 'photo' && (
                  <div className="sg-photo-panel">
                    {formData.sizeGuide?.imageUrl ? (
                      <div className="sg-photo-preview">
                        <img src={formData.sizeGuide.imageUrl} alt="Size chart" />
                        <div className="sg-photo-actions">
                          <label className={`sg-photo-btn ${sgPhotoUploading ? 'is-disabled' : ''}`}>
                            {sgPhotoUploading ? 'Uploading…' : '🔁 Replace Photo'}
                            <input type="file" accept="image/*" hidden disabled={sgPhotoUploading} onChange={handleSizeChartPhotoSelect} />
                          </label>
                          <button type="button" className="sg-photo-btn danger" onClick={handleRemoveSizeChartPhoto} disabled={sgPhotoUploading}>
                            🗑 Remove Photo
                          </button>
                        </div>
                      </div>
                    ) : (
                      <label className={`sg-photo-drop ${sgPhotoUploading ? 'is-disabled' : ''}`}>
                        <input type="file" accept="image/*" hidden disabled={sgPhotoUploading} onChange={handleSizeChartPhotoSelect} />
                        <span className="sg-photo-drop-icon">{sgPhotoUploading ? '⏳' : '📤'}</span>
                        <strong>{sgPhotoUploading ? 'Uploading size chart…' : 'Click to upload size chart photo'}</strong>
                        <span>JPG, PNG or WEBP — a clear photo or screenshot of the size chart</span>
                      </label>
                    )}
                    <p className="sg-photo-hint">
                      💡 Customers see this photo in the size guide. You can also fill the table in <strong>Enter Manually</strong> — when both are added, the photo shows above the table.
                    </p>
                  </div>
                )}

                {sgSource === 'manual' && (<>
                {/* Load Preset Template & Unit Control Toolbar */}
                <div className="sg-template-bar">
                  <div className="sg-template-left" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Preset Template:</span>
                    <select
                      value={selectedSgTemplate}
                      onChange={(e) => setSelectedSgTemplate(e.target.value)}
                      style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: 700, background: '#ffffff' }}
                    >
                      <option value="Kurta">Kurta</option>
                      <option value="Shirts">Shirts</option>
                      <option value="T-Shirts">T-Shirts</option>
                      <option value="POLO T-SHIRTS">Polo T-Shirts</option>
                      <option value="FULL SLEEVE T SHIRT">FULL SLEEVE T SHIRT</option>
                      <option value="FULL SLEEVE POLO T SHIRT">FULL SLEEVE POLO T SHIRT</option>
                      <option value="Jeans">Jeans</option>
                      <option value="Trousers">Trousers</option>
                      <option value="Shorts">Shorts</option>
                      <option value="Jackets">Jackets</option>
                      <option value="Hoodies">Hoodies</option>
                      <option value="Ethnic Wear">Ethnic Wear</option>
                      <option value="Slippers">Slippers / Footwear</option>
                      <option value="Belts">Belts</option>
                    </select>
                    <button
                      type="button"
                      className="admin-btn-secondary sg-load-template-btn"
                      onClick={() => handleLoadSizeGuideTemplate(selectedSgTemplate)}
                      style={{ margin: 0, padding: '6px 14px', background: '#0f172a', color: '#fff', fontSize: '12.5px', fontWeight: 700 }}
                    >
                      📋 Load Preset Size Guide
                    </button>
                  </div>

                  <div className="sg-unit-mode-control">
                    <span className="sg-unit-control-label">Measurement Mode:</span>
                    <div className="sg-mode-pill-group">
                      <button
                        type="button"
                        className={`sg-mode-pill ${sgInputMode === 'dual' ? 'active' : ''}`}
                        onClick={() => setSgInputMode('dual')}
                        title="Enter either in cm or inches; both calculate automatically"
                      >
                        ⚡ Dual (IN &amp; CM)
                      </button>
                      <button
                        type="button"
                        className={`sg-mode-pill ${sgInputMode === 'in' ? 'active' : ''}`}
                        onClick={() => setSgInputMode('in')}
                        title="Enter measurements in inches"
                      >
                        Inches (in)
                      </button>
                      <button
                        type="button"
                        className={`sg-mode-pill ${sgInputMode === 'cm' ? 'active' : ''}`}
                        onClick={() => setSgInputMode('cm')}
                        title="Enter measurements in centimeters"
                      >
                        Centimeters (cm)
                      </button>
                    </div>

                    {formData.sizeGuide.columns.length > 0 && (
                      <button
                        type="button"
                        className="sg-btn-convert-table"
                        onClick={() => handleConvertEntireTable(formData.sizeGuide?.unit === 'cm' ? 'in' : 'cm')}
                        title="Convert all column headers and values between inches and cm"
                      >
                        🔄 Convert Table to {formData.sizeGuide?.unit === 'cm' ? 'Inches (in)' : 'Centimeters (cm)'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Auto-Calculation Status Banner */}
                <div className="sg-auto-calc-banner">
                  <span className="sg-status-dot"></span>
                  <span>
                    {sgInputMode === 'dual' ? (
                      <>
                        <strong>Dual Mode Active:</strong> Type in <strong>CM</strong> or <strong>Inches</strong> — values automatically calculate both ways in real time with 0% error rate.
                      </>
                    ) : sgInputMode === 'cm' ? (
                      <>
                        <strong>Centimeters Mode Active:</strong> Entering in <strong>CM</strong>. Live inch conversions are computed automatically.
                      </>
                    ) : (
                      <>
                        <strong>Inches Mode Active:</strong> Entering in <strong>Inches</strong>. Live centimeter conversions are computed automatically.
                      </>
                    )}
                  </span>
                </div>

                {/* Size Guide Table */}
                {formData.sizeGuide.columns.length > 0 ? (
                  <div className="sg-table-scroll-wrapper">
                    <table className="sg-table">
                      <thead>
                        <tr>
                          {formData.sizeGuide.columns.map((col, colIdx) => (
                            <th key={colIdx} className="sg-th">
                              <div className="sg-th-inner">
                                <input
                                  type="text"
                                  value={col}
                                  onChange={(e) => handleSizeGuideColumnNameChange(colIdx, e.target.value)}
                                  className="sg-col-name-input"
                                  title="Edit column name"
                                />
                                {colIdx > 0 && sgInputMode === 'dual' && (
                                  <span className="sg-col-unit-badge" title="Enter in either IN or CM">
                                    in ⇄ cm
                                  </span>
                                )}
                                {formData.sizeGuide.columns.length > 1 && (
                                  <button
                                    type="button"
                                    className="sg-remove-col-btn"
                                    onClick={() => handleRemoveSizeGuideColumn(colIdx)}
                                    title="Remove column"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            </th>
                          ))}
                          <th className="sg-th sg-th-actions" style={{ width: '50px' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {formData.sizeGuide.rows.map((row, rowIdx) => (
                          <tr key={rowIdx} className="sg-row">
                            {row.map((cell, colIdx) => {
                              if (colIdx === 0) {
                                return (
                                  <td key={colIdx} className="sg-td sg-td-size">
                                    <input
                                      type="text"
                                      value={cell}
                                      onChange={(e) => handleDualCellChange(rowIdx, colIdx, e.target.value, 'in')}
                                      className="sg-cell-input sg-size-label-input"
                                      placeholder="Size (e.g. S, 32)"
                                    />
                                  </td>
                                );
                              }

                              const tableBaseUnit = formData.sizeGuide?.unit === 'cm' ? 'cm' : 'in';
                              const keyIn = `${rowIdx}_${colIdx}_in`;
                              const keyCm = `${rowIdx}_${colIdx}_cm`;

                              const inVal = rawDualInputs[keyIn] !== undefined
                                ? rawDualInputs[keyIn]
                                : (tableBaseUnit === 'in' ? cell : convertMeasurementValue(cell, 'cm', 'in'));

                              const cmVal = rawDualInputs[keyCm] !== undefined
                                ? rawDualInputs[keyCm]
                                : (tableBaseUnit === 'cm' ? cell : convertMeasurementValue(cell, 'in', 'cm'));

                              return (
                                <td key={colIdx} className="sg-td">
                                  {sgInputMode === 'dual' ? (
                                    <div className="sg-dual-cell">
                                      <div className="sg-dual-subfield">
                                        <input
                                          type="text"
                                          value={inVal}
                                          onChange={(e) => handleDualCellChange(rowIdx, colIdx, e.target.value, 'in')}
                                          className="sg-cell-input sg-dual-in-input"
                                          placeholder="in"
                                          title="Inches"
                                        />
                                        <span className="sg-unit-badge in">in</span>
                                      </div>
                                      <span className="sg-dual-arrow">⇄</span>
                                      <div className="sg-dual-subfield">
                                        <input
                                          type="text"
                                          value={cmVal}
                                          onChange={(e) => handleDualCellChange(rowIdx, colIdx, e.target.value, 'cm')}
                                          className="sg-cell-input sg-dual-cm-input"
                                          placeholder="cm"
                                          title="Centimeters"
                                        />
                                        <span className="sg-unit-badge cm">cm</span>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="sg-single-cell-wrap">
                                      <input
                                        type="text"
                                        value={sgInputMode === 'cm' ? cmVal : inVal}
                                        onChange={(e) => handleDualCellChange(rowIdx, colIdx, e.target.value, sgInputMode)}
                                        className="sg-cell-input"
                                        placeholder={sgInputMode === 'cm' ? 'cm' : 'in'}
                                      />
                                      {(sgInputMode === 'cm' ? inVal : cmVal) && (
                                        <span className="sg-live-badge">
                                          ≈ {sgInputMode === 'cm' ? `${inVal} in` : `${cmVal} cm`}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                            <td className="sg-td sg-td-actions">
                              <button
                                type="button"
                                className="sg-remove-row-btn"
                                onClick={() => handleRemoveSizeGuideRow(rowIdx)}
                                title="Remove row"
                              >
                                🗑
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="sg-empty-state">
                    No columns yet. Click "Load Template" above or add columns manually below.
                  </div>
                )}

                {/* Add Row / Add Column Controls */}
                <div className="sg-controls-bar">
                  <button
                    type="button"
                    className="sg-add-row-btn"
                    onClick={handleAddSizeGuideRow}
                    disabled={formData.sizeGuide.columns.length === 0}
                  >
                    ＋ Add Row
                  </button>

                  <div className="sg-add-col-group">
                    <input
                      type="text"
                      placeholder="New column name (e.g. Arm Hole)"
                      value={newColumnName}
                      onChange={(e) => setNewColumnName(e.target.value)}
                      className="sg-add-col-input"
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddSizeGuideColumn(); } }}
                    />
                    <button
                      type="button"
                      className="sg-add-col-btn"
                      onClick={handleAddSizeGuideColumn}
                    >
                      ＋ Add Column
                    </button>
                  </div>
                </div>

                {formData.sizeGuide.rows.length > 0 && formData.sizeGuide.columns.length > 0 && (
                  <div className="sg-info-banner">
                    📊 {formData.sizeGuide.rows.length} row{formData.sizeGuide.rows.length !== 1 ? 's' : ''} × {formData.sizeGuide.columns.length} column{formData.sizeGuide.columns.length !== 1 ? 's' : ''} — This custom chart will be shown to customers instead of the default size guide.
                  </div>
                )}
                </>)}
              </div>
            )}

            {!formData.sizeGuide?.enabled && (
              <div style={{ padding: '16px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', color: '#64748b', fontSize: '13px', marginTop: '8px' }}>
                💡 When disabled, the default built-in size guide for <strong>{formData.categoryId}</strong> will be shown to customers.
              </div>
            )}
          </section>

          <section className="admin-form-section">
            <h3>Promotional Offers & Special Discounts</h3>

            {/* Product Page Promotional Offers Box */}
            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0 }}>
                <input
                  type="checkbox"
                  checked={formData.offersConfig?.enabled !== false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormData(prev => ({
                      ...prev,
                      offersConfig: {
                        ...(prev.offersConfig || {}),
                        enabled: checked
                      }
                    }));
                  }}
                  style={{ width: '18px', height: '18px', accentColor: '#0f172a' }}
                />
                <div>
                  <span style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a', display: 'block' }}>
                    Show "Offers For You" Box on this Product Page
                  </span>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    Displays the high-converting promo banner below the price.
                  </span>
                </div>
              </label>
            </div>

            {formData.offersConfig?.enabled !== false && (
              <div style={{ marginBottom: '24px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '16px' }}>
                  <input
                    type="checkbox"
                    checked={!!formData.offersConfig?.useCustomOffers}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setFormData(prev => ({
                        ...prev,
                        offersConfig: {
                          ...(prev.offersConfig || {}),
                          useCustomOffers: checked
                        }
                      }));
                    }}
                    style={{ width: '18px', height: '18px', accentColor: '#0f172a' }}
                  />
                  <div>
                    <span style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a', display: 'block' }}>
                      Customize Offer Text for THIS product (Override store global offers)
                    </span>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>
                      When unchecked, this product uses the global store offers configured in Store Settings.
                    </span>
                  </div>
                </label>

                {formData.offersConfig?.useCustomOffers && (
                  <div style={{ background: '#ffffff', padding: '20px', borderRadius: '10px', border: '1.5px solid #cbd5e1' }}>
                    <div className="admin-form-group">
                      <label>Offer Box Banner Header</label>
                      <input
                        type="text"
                        value={formData.offersConfig?.title || 'OFFERS FOR YOU – SHOP MORE, SAVE MORE!'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData(prev => ({
                            ...prev,
                            offersConfig: {
                              ...(prev.offersConfig || {}),
                              title: val
                            }
                          }));
                        }}
                        placeholder="e.g. OFFERS FOR YOU – SHOP MORE, SAVE MORE!"
                      />
                    </div>

                    <div className="admin-form-group" style={{ marginTop: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <label style={{ margin: 0 }}>Offer Text Lines (One offer per line)</label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              const cur = Array.isArray(formData.offersConfig?.items) ? formData.offersConfig.items.map(i => typeof i === 'string' ? i : i.text) : [];
                              cur.push('International Orders? WhatsApp Us on +91 84602 33020 for Assistance!');
                              setFormData(prev => ({
                                ...prev,
                                offersConfig: {
                                  ...(prev.offersConfig || {}),
                                  items: cur
                                }
                              }));
                            }}
                            style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '3px 8px', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}
                          >
                            + WhatsApp Line
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormData(prev => ({
                                ...prev,
                                offersConfig: {
                                  ...(prev.offersConfig || {}),
                                  items: [
                                    'Buy 2 & Get Flat Rs. 300 OFF',
                                    'Buy 4 & get Flat Rs. 1250 OFF',
                                    'Enjoy an Additional 5% OFF on prepaid orders!',
                                    'International Orders? WhatsApp Us on +91 84602 33020 for Assistance!'
                                  ]
                                }
                              }));
                            }}
                            style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '4px', padding: '3px 8px', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}
                          >
                            ↺ Default Lines
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows="5"
                        value={
                          Array.isArray(formData.offersConfig?.items)
                            ? formData.offersConfig.items.map(i => typeof i === 'string' ? i : (i.text || '')).join('\n')
                            : ''
                        }
                        onChange={(e) => {
                          const lines = e.target.value.split('\n');
                          setFormData(prev => ({
                            ...prev,
                            offersConfig: {
                              ...(prev.offersConfig || {}),
                              items: lines
                            }
                          }));
                        }}
                        placeholder="Type each offer on a separate line&#10;e.g.&#10;Buy 2 & Get Flat Rs. 300 OFF&#10;Buy 4 & get Flat Rs. 1250 OFF&#10;Enjoy an Additional 5% OFF on prepaid orders!"
                        style={{ width: '100%', fontFamily: 'monospace', fontSize: '13px', lineHeight: 1.5, padding: '12px' }}
                      />
                      <span style={{ fontSize: '11.5px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                        💡 Each line you type above becomes an offer row with its own icon in the box. WhatsApp lines automatically get the green WhatsApp icon!
                      </span>
                    </div>

                    {/* Live Preview */}
                    <div style={{ marginTop: '20px', padding: '16px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.5px' }}>
                        Live Customer Preview:
                      </div>
                      <div style={{ maxWidth: '480px', borderRadius: '8px', border: '1px solid #e5e7eb', overflow: 'hidden', background: '#ffffff', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
                        <div style={{ background: '#111111', color: '#ffffff', fontSize: '12px', fontWeight: '800', letterSpacing: '0.6px', padding: '9px 14px', textTransform: 'uppercase' }}>
                          {formData.offersConfig?.title || 'OFFERS FOR YOU – SHOP MORE, SAVE MORE!'}
                        </div>
                        <div style={{ padding: '4px 14px' }}>
                          {(Array.isArray(formData.offersConfig?.items) ? formData.offersConfig.items : []).filter(line => String(line || '').trim()).map((line, idx) => {
                            const isWa = String(line).toLowerCase().includes('whatsapp');
                            return (
                              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 0', borderBottom: idx !== formData.offersConfig.items.length - 1 ? '1px dashed #e5e7eb' : 'none' }}>
                                <span style={{ fontSize: '14px' }}>{isWa ? '💬' : '🏷️'}</span>
                                <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#1f2937' }}>{typeof line === 'string' ? line : (line.text || '')}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Limited-Time Countdown Option */}
            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '16px', marginTop: '16px' }}>
              <label className="admin-checkbox-param">
                <input type="checkbox" name="offerEnabled" checked={formData.offerEnabled} onChange={handleChange} />
                Enable Limited-Time Countdown Timer Banner?
              </label>
              {formData.offerEnabled && (
                <div className="admin-form-row" style={{ marginTop: '12px' }}>
                  <div className="admin-form-group">
                    <label>Offer Start Date</label>
                    <input type="datetime-local" name="offerStartAt" value={formData.offerStartAt} onChange={handleChange} />
                  </div>
                  <div className="admin-form-group">
                    <label>Offer End Date</label>
                    <input type="datetime-local" name="offerEndAt" value={formData.offerEndAt} onChange={handleChange} />
                  </div>
                </div>
              )}
            </div>
          </section>
          </>)}
        </div>

        {/* Right Sidebar: Publishing */}
        <div className="admin-form-sidebar">
          <section className="admin-form-section">
            <h3>Visibility &amp; Status</h3>
            <div className="admin-sidebar-visibility-summary">
              <div className="admin-sidebar-vis-row">
                <span>POS Availability:</span>
                <strong style={{ color: formData.active === false ? '#64748b' : '#15803d' }}>
                  {formData.active === false ? 'Inactive' : 'Active in POS'}
                </strong>
              </div>
              <div className="admin-sidebar-vis-row">
                <span>Public Website:</span>
                <strong style={{ color: formData.active !== false && !isPosOnlyView ? '#15803d' : '#0369a1' }}>
                  {formData.active === false ? 'Hidden' : (isPosOnlyView ? 'Hidden (POS Only)' : 'Visible on Website')}
                </strong>
              </div>
            </div>

            <label className="admin-checkbox-param highlight-checkbox" style={{ marginTop: '12px' }}>
              <input type="checkbox" name="active" checked={formData.active} onChange={handleChange} />
              Product Active (Available in POS)
            </label>

            {!isPosOnlyView && (
              <>
                <label className="admin-checkbox-param highlight-checkbox" style={{
                  marginTop: '12px',
                  background: formData.isTrending ? '#fef3c7' : '#f8fafc',
                  borderColor: formData.isTrending ? '#f59e0b' : '#e2e8f0'
                }}>
                  <input type="checkbox" name="isTrending" checked={!!formData.isTrending} onChange={handleChange} />
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: formData.isTrending ? '#b45309' : '#334155' }}>
                    🔥 Feature in Trending Section
                  </span>
                </label>
                <p style={{ margin: '6px 0 0 28px', fontSize: '12px', color: '#64748b', lineHeight: 1.4 }}>
                  When enabled, this product appears in the "TRENDING NOW" carousel on the homepage.
                </p>
              </>
            )}
          </section>

          <div className="admin-form-actions-bottom" style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '32px' }}>
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={submitting}
              className="admin-btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '16px', fontSize: '15px' }}
            >
              {submitting ? 'SAVING - DO NOT CLOSE...' : primarySaveLabel.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={submitting}
              className="admin-btn-secondary"
              style={{
                width: '100%',
                justifyContent: 'center',
                padding: '14px',
                fontSize: '14px',
                fontWeight: 700,
                color: '#0f172a',
                background: '#f8fafc',
                border: '1.5px solid #0f172a'
              }}
            >
              {submitting ? 'SAVING...' : '＋ SAVE AND NEW'}
            </button>
            {submitting && (
              <p style={{ fontSize: '12px', color: '#0284c7', textAlign: 'center', marginTop: '-4px', fontWeight: 600 }}>
                {uploadStatus || 'Saving product to store...'}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                if (isModal && onClose) onClose();
                else navigate('/admin/products');
              }}
              className="admin-btn-secondary"
              style={{ width: '100%', justifyContent: 'center', padding: '14px', fontSize: '14px' }}
              disabled={submitting}
            >
              CANCEL
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
