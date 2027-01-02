// Category, size and SKU configuration for the admin product form.
// Kept apart from AdminProductForm.jsx so the form file holds only the component.

export const CATEGORY_SIZES_MAP = {
  'KURTA': ['36', '38', '40', '42', '44', '46', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'KURTA WITH KOTI': ['36', '38', '40', '42', '44', '46', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'SHIRTS': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL'],
  'T-SHIRTS': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'POLO T-SHIRTS': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'FULL SLEEVE T SHIRT': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'FULL SLEEVE POLO T SHIRT': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'DROP SHOULDER T SHIRT': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  'JEANS': ['28', '30', '32', '34', '36', '38', '40', '42'],
  'TROUSERS': ['28', '30', '32', '34', '36', '38', '40', '42'],
  'CARGO PANTS': ['28', '30', '32', '34', '36', '38', '40', '42'],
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

export const SUB_CATEGORY_MAP = {
  'KURTA': ['LAKHNAVI KURTA', 'PRINTED KURTA', 'DAMAN WORK KURTA', 'PLAIN KURTA', 'KACHI WORK KURTA', 'BANDHANI KURTA', 'EMBROIDERY KURTA'],
  'KURTA WITH KOTI': ['KOTI KURTA', 'NEHRU JACKET SET', 'FESTIVE KURTA SET'],
  'T-SHIRTS': ['OVERSIZED', 'REGULAR FIT', 'SLIM FIT', 'POLO', 'GRAPHIC', 'DROP SHOULDER', 'ACID WASH', 'HENLEY', 'FULL SLEEVE', 'FULL SLEEVE COLLAR'],
  'POLO T-SHIRTS': ['CLASSIC POLO', 'PIQUE POLO', 'KNIT POLO', 'ZIPPER POLO', 'TIPPING POLO', 'FULL SLEEVE POLO'],
  'FULL SLEEVE T SHIRT': ['OVERSIZED', 'REGULAR FIT', 'SLIM FIT', 'HENLEY', 'GRAPHIC', 'SOLID'],
  'FULL SLEEVE POLO T SHIRT': ['CLASSIC POLO', 'PIQUE POLO', 'KNIT POLO', 'ZIPPER POLO', 'TIPPING POLO'],
  'DROP SHOULDER T SHIRT': ['OVERSIZED', 'PLAIN', 'PRINTED', 'GRAPHIC', 'ACID WASH', 'EMBROIDERED', 'BACK PRINT', 'HEAVYWEIGHT'],
  'SHIRTS': ['CASUAL', 'FORMAL', 'PRINTED', 'LINEN', 'DENIM', 'OXFORD', 'MANDARIN COLLAR', 'HALF SLEEVE'],
  'JEANS': ['SKINNY', 'SLIM FIT', 'REGULAR', 'BAGGY', 'WIDE LEG', 'RIPPED', 'BOOTCUT', 'TAPERED', 'MOM FIT', 'STRAIGHT FIT', 'NARROW FIT'],
  'TROUSERS': ['CARGO', 'CHINO', 'JOGGER', 'FORMAL', 'PLEATED', 'STRAIGHT FIT', 'SLIM FIT'],
  'CARGO PANTS': ['COTTON CARGO', 'SLIM FIT', 'REGULAR FIT', 'RELAXED FIT', 'BAGGY', 'STRAIGHT FIT', 'JOGGER CARGO', '6-POCKET'],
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

export const COMMON_BATCH_SIZES = {
  'KURTA': ['36', '38', '40', '42', '44', '46'],
  'KURTA WITH KOTI': ['36', '38', '40', '42', '44', '46'],
  'FULL SLEEVE T SHIRT': ['S', 'M', 'L', 'XL', 'XXL'],
  'FULL SLEEVE POLO T SHIRT': ['S', 'M', 'L', 'XL', 'XXL'],
  'DROP SHOULDER T SHIRT': ['S', 'M', 'L', 'XL', 'XXL'],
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
  'CARGO PANTS': ['30', '32', '34', '36', '38'],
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

export const BASE_CATEGORIES = [
  'KURTA',
  'KURTA WITH KOTI',
  'SHIRTS',
  'T-SHIRTS',
  'POLO T-SHIRTS',
  'FULL SLEEVE T SHIRT',
  'FULL SLEEVE POLO T SHIRT',
  'DROP SHOULDER T SHIRT',
  'JEANS',
  'TROUSERS',
  'CARGO PANTS',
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
export const SIZE_GUIDE_TEMPLATES = {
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
  'DROP SHOULDER T SHIRT': {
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
  'CARGO PANTS': {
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

export const getCategorySizes = (cat) => {
  if (!cat) return CATEGORY_SIZES_MAP['DEFAULT'];
  const upper = String(cat).trim().toUpperCase();
  return CATEGORY_SIZES_MAP[upper] || CATEGORY_SIZES_MAP['DEFAULT'];
};

export const getSubCategories = (cat) => {
  if (!cat) return [];
  const upper = String(cat).trim().toUpperCase();
  return SUB_CATEGORY_MAP[upper] || [];
};

export const getCommonBatchSizes = (cat) => {
  if (!cat) return COMMON_BATCH_SIZES['DEFAULT'];
  const upper = String(cat).trim().toUpperCase();
  return COMMON_BATCH_SIZES[upper] || COMMON_BATCH_SIZES['DEFAULT'];
};

export const getSizeGuideTemplate = (cat) => {
  if (!cat) return SIZE_GUIDE_TEMPLATES['SHIRTS'];
  const upper = String(cat).trim().toUpperCase();
  return SIZE_GUIDE_TEMPLATES[upper] || SIZE_GUIDE_TEMPLATES['SHIRTS'] || SIZE_GUIDE_TEMPLATES['DEFAULT'];
};

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export const normalizeSkuPart = (value, fallback = '') => String(value || fallback)
  .trim()
  .toUpperCase()
  .replace(/[^A-Z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

export const buildVariantSku = (productSku, color, size, fallbackProductId = '') => {
  const base = normalizeSkuPart(productSku) || `PRD-${normalizeSkuPart(fallbackProductId, 'NEW')}`;
  const colorPart = normalizeSkuPart(color, 'STANDARD');
  const sizePart = normalizeSkuPart(size, 'ONE-SIZE');
  return `${base}-${colorPart}-${sizePart}`;
};
