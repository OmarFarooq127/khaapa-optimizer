import type { Plan, PlanProduct, Product, Shop, SimplexDemoData, SolveResult } from '../types';

export function fmt(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function money(value: number): string {
  return `Rs ${fmt(value)}`;
}

export function productLabel(productId: string): string {
  const trimmed = productId.trim();
  if (!trimmed) return 'this product';
  return trimmed
    .replace(/[-_]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function planForMode(result: SolveResult, mode: 'whole' | 'lp'): Plan {
  if (mode === 'whole') return result.rounded;
  return {
    products: result.products,
    summary: result.summary,
    capacity: result.capacity,
  };
}

export function planRowsForMode(result: SolveResult, mode: 'whole' | 'lp'): PlanProduct[] {
  return planForMode(result, mode).products;
}

export function validateDraft(products: Product[], shop: Shop): string | null {
  if (!products.length) return 'Add a product to build a plan.';
  const seen = new Set<string>();
  for (const product of products) {
    const name = productLabel(product.product_id);
    if (!product.product_id.trim()) return 'Give every product a name.';
    if (seen.has(product.product_id.trim())) return `Two products share the name ${name}. Use unique product IDs.`;
    seen.add(product.product_id.trim());
    const numeric: [keyof Product, string][] = [
      ['cost', 'cost'],
      ['price', 'price'],
      ['demand', 'demand'],
      ['space', 'space'],
      ['visible_rate', 'sell-through'],
    ];
    for (const [key, label] of numeric) {
      const value = product[key];
      if (key === 'product_id') continue;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return `${name}: enter a number for ${label}.`;
      }
      if (value < 0) return `${name}: ${label} can't be negative.`;
    }
    if (!Number.isSafeInteger(product.pack_size ?? 1) || (product.pack_size ?? 1) <= 0) return `${name}: items per box must be a positive whole number.`;
    if (product.space <= 0) return `${name}: space per box must be greater than zero.`;
  }
  const shopFields: [keyof Shop, string][] = [
    ['storage_capacity', 'total storage'],
    ['display_capacity', 'display shelf capacity'],
    ['delivery_charge', 'delivery charge'],
    ['visibility_ratio', 'off-shelf sales factor'],
  ];
  for (const [key, label] of shopFields) {
    const value = shop[key] as number;
    if (typeof value !== 'number' || !Number.isFinite(value)) return `Enter a number for ${label}.`;
    if (value < 0) return `${label.charAt(0).toUpperCase()}${label.slice(1)} can't be negative.`;
  }
  if (shop.display_capacity > shop.storage_capacity) {
    return 'Display shelf space can’t be larger than total storage.';
  }
  if (shop.visibility_ratio > 1) return 'Off-shelf sales factor must be between 0 and 1.';
  return null;
}

export async function requestSolve(products: Product[], shop: Shop, signal?: AbortSignal): Promise<SolveResult> {
  const response = await fetch('/api/solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ products, shop }),
    signal,
  });
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Fall through to the status-based error below.
  }
  if (!response.ok) {
    const detail = (data as { detail?: unknown } | null)?.detail;
    throw new Error(typeof detail === 'string' && detail ? detail : 'Could not solve this plan.');
  }
  return data as SolveResult;
}

export async function requestSimplexDemo(): Promise<SimplexDemoData> {
  const response = await fetch('/api/demo/simplex');
  if (!response.ok) throw new Error('Could not load the Simplex example');
  return (await response.json()) as SimplexDemoData;
}

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      row.push(field);
      field = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error('CSV has an unclosed quoted field');
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

const CSV_KEYS = ['product_id', 'cost', 'price', 'demand', 'space', 'visible_rate'] as const;

export function parseProductsCSV(text: string): Product[] {
  const rows = parseCSV(text.replace(/^\uFEFF/, ''));
  const header = rows.shift()?.map((cell) => cell.trim());
  if (!header || CSV_KEYS.some((key) => !header.includes(key))) {
    throw new Error('Products CSV must include product_id, cost, price, demand, space and visible_rate.');
  }
  const data: Product[] = rows.map((row) => {
    const entries = CSV_KEYS.map((key) => {
      const raw = row[header.indexOf(key)]?.trim() ?? '';
      if (key === 'product_id') return [key, raw];
      if (raw === '' || !Number.isFinite(Number(raw))) {
        throw new Error(`Products CSV has a missing or invalid value for ${key}.`);
      }
      return [key, Number(raw)];
    });
    const rawPack = row[header.indexOf('pack_size')]?.trim() ?? '';
    const pack = rawPack === '' ? 1 : Number(rawPack);
    if (!Number.isSafeInteger(pack) || pack <= 0) throw new Error('Items per box must be a positive whole number.');
    return { ...Object.fromEntries(entries), pack_size: pack } as Product;
  });
  if (!data.length) throw new Error('Products CSV has no product rows.');
  if (data.some((product) => !product.product_id)) throw new Error('Every product row needs a product_id.');
  return data;
}

export function parseShopJSON(text: string, fallback: Shop): Shop {
  let data: Record<string, unknown> | null;
  try {
    data = JSON.parse(text) as Record<string, unknown> | null;
  } catch {
    throw new Error('Shop JSON isn’t valid JSON.');
  }
  const keys = ['storage_capacity', 'display_capacity', 'delivery_charge', 'visibility_ratio'] as const;
  if (
    !data ||
    typeof data !== 'object' ||
    keys.some((key) => typeof data[key] !== 'number' || !Number.isFinite(data[key] as number))
  ) {
    throw new Error('Shop JSON must contain numeric storage_capacity, display_capacity, delivery_charge and visibility_ratio.');
  }
  const parsed: Record<string, unknown> = { ...fallback };
  for (const key of keys) parsed[key] = data[key];
  if (typeof data.planning_period === 'string' && data.planning_period.trim()) {
    parsed.planning_period = data.planning_period;
  }
  return parsed as Shop;
}

export function downloadResult(result: SolveResult, type: 'json' | 'csv'): void {
  const rows = result.rounded.products;
  const content =
    type === 'json'
      ? JSON.stringify(result, null, 2)
      : [
          Object.keys(rows[0] ?? {}).join(','),
          ...rows.map((row) =>
            Object.values(row)
              .map((value) => `"${String(value).replaceAll('"', '""')}"`)
              .join(','),
          ),
        ].join('\n');
  const url = URL.createObjectURL(
    new Blob([content], { type: type === 'json' ? 'application/json' : 'text/csv' }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = type === 'json' ? 'khaapa-results.json' : 'khaapa-plan.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}
