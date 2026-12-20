import type { Product, Shop } from '../types';

const imageModules = import.meta.glob('../assets/catalog/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export type CatalogCategory = 'chips' | 'biscuits' | 'drinks' | 'chocolate' | 'candy';

export type CatalogItem = {
  id: string;
  name: string;
  price: number;
  category: CatalogCategory;
  image: string;
  tint: string;
};

type CatalogSeed = [id: string, name: string, price: number, category: CatalogCategory];

const seeds: CatalogSeed[] = [
  ['chilli-milli', 'Chilli Milli', 20, 'candy'],
  ['ding-dong', 'Ding Dong', 10, 'candy'],
  ['flo', 'Flo', 20, 'biscuits'],
  ['prince-biscuit', 'Prince Biscuit', 30, 'biscuits'],
  ['chocolatto', 'Chocolatto', 40, 'chocolate'],
  ['kake', 'Kake', 40, 'chocolate'],
  ['aamrus', 'Aamrus', 5, 'candy'],
  ['frisky', 'Frisky', 70, 'chocolate'],
  ['cheetos-flamin-hot', "Cheetos Flamin' Hot", 60, 'chips'],
  ['cocomo', 'Cocomo', 30, 'biscuits'],
  ['slice-juice', 'Slice Juice', 70, 'drinks'],
  ['slanty-30', 'Slanty (Green)', 30, 'chips'],
  ['lays-paprika', 'Lays Paprika', 60, 'chips'],
  ['water-500ml', '500 ml Water', 60, 'drinks'],
  ['peak-freans', 'Peak Freans', 40, 'biscuits'],
  ['sooper-biscuit', 'Sooper Biscuit', 30, 'biscuits'],
  ['cola-next-500ml', 'Cola Next 500 ml', 110, 'drinks'],
  ['gatorade', 'Gatorade', 110, 'drinks'],
  ['lemon-sandwich', 'Lemon Sandwich', 30, 'biscuits'],
  ['cola-next-80', 'Cola Next (Small)', 80, 'drinks'],
  ['chocolate-sandwich', 'Chocolate Sandwich', 30, 'chocolate'],
  ['rio-chocolate', 'Rio Chocolate', 30, 'chocolate'],
  ['cheetos-ketchup', 'Cheetos Ketchup', 30, 'chips'],
  ['slanty', 'Slanty', 30, 'chips'],
];

export const CATEGORY_TINTS: Record<CatalogCategory | 'default', string> = {
  chips: '#FBE8D4',
  biscuits: '#F7E7CC',
  drinks: '#E5EFF2',
  chocolate: '#EEDFE9',
  candy: '#F9E2DE',
  default: '#F0DEEF',
};

export const CATEGORY_LABELS: Record<CatalogCategory | 'all', string> = {
  all: 'All products',
  chips: 'Chips',
  biscuits: 'Biscuits',
  drinks: 'Drinks',
  chocolate: 'Chocolate',
  candy: 'Candy',
};

export const CATALOG: CatalogItem[] = seeds.map(([id, name, price, category]) => ({
  id,
  name,
  price,
  category,
  image: imageModules[`../assets/catalog/${id}.webp`] ?? '',
  tint: CATEGORY_TINTS[category],
}));

export const CATALOG_BY_ID: Record<string, CatalogItem> = Object.fromEntries(
  CATALOG.map((item) => [item.id, item]),
);

function titleCase(text: string): string {
  return text
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function lookupKey(id: string): string {
  return id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function catalogItemFor(productId: string): CatalogItem | undefined {
  const key = lookupKey(productId);
  if (!key) return undefined;
  if (CATALOG_BY_ID[key]) return CATALOG_BY_ID[key];
  return CATALOG.find((item) => lookupKey(item.name) === key);
}

export function productName(productId: string): string {
  if (!productId.trim()) return 'Untitled product';
  const catalogItem = catalogItemFor(productId);
  if (catalogItem) return catalogItem.name;
  const titled = titleCase(productId);
  return titled || productId;
}

export function productTint(productId: string): string {
  const catalogItem = catalogItemFor(productId);
  if (catalogItem) return catalogItem.tint;
  const fallback = ['#F0DEEF', '#FBE8D4', '#E5EFF2'];
  let hash = 0;
  for (const char of productId) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return fallback[hash % fallback.length];
}

export function productInitials(productId: string): string {
  const words = productName(productId).split(' ').filter(Boolean);
  if (!words.length) return '?';
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

export function defaultProductFor(item: CatalogItem): Product {
  const spaceByCategory: Record<CatalogCategory, number> = {
    chips: 0.9,
    biscuits: 0.8,
    drinks: 1.5,
    chocolate: 0.5,
    candy: 0.4,
  };
  return {
    product_id: item.id,
    cost: Math.max(0, Math.round(item.price * 0.68)),
    price: item.price,
    demand: 60,
    space: spaceByCategory[item.category],
    visible_rate: 0.9,
  };
}

// The five starter products use real Khaapa catalog items, with illustrative
// economics unchanged from the original sample dataset.
export const SAMPLE_PRODUCTS: Product[] = [
  { product_id: 'lays-paprika', cost: 40, price: 60, demand: 120, space: 1, visible_rate: 1 },
  { product_id: 'sooper-biscuit', cost: 25, price: 35, demand: 150, space: 0.8, visible_rate: 0.9 },
  { product_id: 'slice-juice', cost: 50, price: 80, demand: 80, space: 1.5, visible_rate: 1 },
  { product_id: 'cola-next-500ml', cost: 60, price: 90, demand: 100, space: 2, visible_rate: 1 },
  { product_id: 'chocolatto', cost: 70, price: 110, demand: 60, space: 0.5, visible_rate: 0.8 },
];

export const SAMPLE_SHOP: Shop = {
  storage_capacity: 300,
  display_capacity: 80,
  delivery_charge: 500,
  visibility_ratio: 0.3333333333333333,
  planning_period: 'week',
};
