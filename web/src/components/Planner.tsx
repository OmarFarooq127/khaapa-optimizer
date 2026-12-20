import { useRef } from 'react';
import { Check, Plus, RotateCcw, ShoppingBag, Upload } from 'lucide-react';
import ProductCard from './ProductCard';
import OrderReceipt from './OrderReceipt';
import ScenarioPanel from './ScenarioPanel';
import type { PlanMode, Product, Shop, SolveResult, SolveStatus } from '../types';

type Props = {
  demoSession: boolean;
  products: Product[];
  shop: Shop;
  result: SolveResult | null;
  status: SolveStatus;
  error: string;
  importError: string;
  mode: PlanMode;
  onModeChange: (mode: PlanMode) => void;
  onShopChange: (key: keyof Shop, raw: string) => void;
  onEditProduct: (index: number) => void;
  onOpenPicker: () => void;
  onOpenCustom: () => void;
  onLoadSample: () => void;
  onImportProducts: (file: File | undefined) => void;
  onImportShop: (file: File | undefined) => void;
  onRecalculate: () => void;
  onDownload: (type: 'json' | 'csv') => void;
};

const SHOP_FIELDS: { key: keyof Shop; label: string; unit: string }[] = [
  { key: 'storage_capacity', label: 'Total storage', unit: 'units' },
  { key: 'display_capacity', label: 'Display shelf', unit: 'units' },
  { key: 'delivery_charge', label: 'Delivery charge', unit: 'Rs' },
  { key: 'visibility_ratio', label: 'Off-shelf sales', unit: '0–1' },
];

function displayShopValue(key: keyof Shop, value: number): string {
  if (!Number.isFinite(value)) return '';
  if (key === 'visibility_ratio') return String(Number(value.toFixed(4)));
  return String(value);
}

export default function Planner({
  demoSession,
  products,
  shop,
  result,
  status,
  error,
  importError,
  mode,
  onModeChange,
  onShopChange,
  onEditProduct,
  onOpenPicker,
  onOpenCustom,
  onLoadSample,
  onImportProducts,
  onImportShop,
  onRecalculate,
  onDownload,
}: Props) {
  const csvRef = useRef<HTMLInputElement>(null);
  const shopRef = useRef<HTMLInputElement>(null);
  const busy = status === 'loading';
  const stale = busy && result !== null;
  const storageCapacity = shop.storage_capacity;
  const displayCapacity = shop.display_capacity;
  const displayTooBig =
    Number.isFinite(storageCapacity) &&
    Number.isFinite(displayCapacity) &&
    displayCapacity > storageCapacity;

  return (
    <main className="planner" id="main">
      <section className="intro" aria-labelledby="page-title">
        <div className="intro-copy">
          <h1 id="page-title">
            Plan this week’s <span className="headline-mark">order.</span>
          </h1>
          <p>
            Tell Khaapa what you’re stocking and how much room you have. We’ll work out what to order, what goes on the
            shelf, and what stays in the back — while keeping an eye on profit.
          </p>
          <nav className="intro-jumps" aria-label="Jump to results">
            <a href="#shop-inputs">1. Set shop inputs</a>
            <a href="#order-ticket">2. Read the order ticket</a>
            <a href="#what-if">3. Compare scenarios</a>
          </nav>
          {demoSession && <p className="demo-notice">Demo session · Changes here do not overwrite your saved plan.</p>}
        </div>
        <aside className="counter-note" aria-label="Good to know about this planner">
          <span className="counter-note-stamp">Good to know</span>
          <p>Display space sits inside total storage. One delivery is charged for the week, whether you order a little or a lot.</p>
          <span className="counter-note-foot">Sample data is illustrative · edit any value</span>
        </aside>
      </section>

      <div className="workspace-grid">
        <div className="shelf-column">
          <section id="shop-inputs" className="shop-card" aria-labelledby="shop-title">
            <div className="shop-head">
              <div>
                <h2 id="shop-title">Your shop this week</h2>
                <p>Set the space you have and what one delivery costs.</p>
              </div>
              <span className="period-chip">
                {shop.planning_period === 'week' ? 'One week · one delivery' : `${shop.planning_period} · one delivery`}
              </span>
            </div>
            <div className="shop-grid">
              {SHOP_FIELDS.map(({ key, label, unit }) => (
                <label className="field" key={key}>
                  <span className="field-label">{label}</span>
                  <div className="input-shell">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      aria-invalid={
                        !Number.isFinite(shop[key] as number) ||
                        (displayTooBig && (key === 'storage_capacity' || key === 'display_capacity'))
                      }
                      value={displayShopValue(key, shop[key] as number)}
                      onChange={(event) => onShopChange(key, event.target.value)}
                    />
                    <span className="unit">{unit}</span>
                  </div>
                </label>
              ))}
            </div>
            <p className="helper">
              Example: a Chocolatto box has 9 items and takes 10 space units. Expected sales are separate from the boxes you purchase. Off-shelf sales is the factor for stock kept out of display: 1/3 means it sells a third as fast. Storage and
              display capacities use the same space units as each product’s space per box.
            </p>
          </section>

          <section className="shelf-section" aria-labelledby="shelf-title">
            <div className="shelf-toolbar">
              <div>
                <h2 id="shelf-title">
                  Your shelf
                  <span className="count-chip">
                    {products.length} {products.length === 1 ? 'product' : 'products'}
                  </span>
                </h2>
                <p className="shelf-sub">Edit any product to change its cost, price, demand, space or sell-through.</p>
              </div>
              <div className="shelf-actions">
                <button type="button" className="btn btn-accent" onClick={onOpenPicker}>
                  <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                  Add product
                </button>
                <button type="button" className="btn btn-outline" onClick={() => csvRef.current?.click()}>
                  <Upload size={15} aria-hidden="true" />
                  Import CSV
                </button>
                <button type="button" className="btn btn-outline" onClick={() => shopRef.current?.click()}>
                  <Upload size={15} aria-hidden="true" />
                  Import shop JSON
                </button>
                <button type="button" className="btn btn-ghost" onClick={onLoadSample}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Load demo
                </button>
                <input
                  ref={csvRef}
                  className="file-input-hidden"
                  type="file"
                  accept=".csv,text/csv"
                  tabIndex={-1}
                  onChange={(event) => {
                    onImportProducts(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
                <input
                  ref={shopRef}
                  className="file-input-hidden"
                  type="file"
                  accept=".json,application/json"
                  tabIndex={-1}
                  onChange={(event) => {
                    onImportShop(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </div>
            </div>

            <p className="save-note">
              <Check size={13} strokeWidth={2.4} aria-hidden="true" />
              {demoSession
                ? 'Demo inputs are illustrative and reset when you reload.'
                : 'Inputs save in this browser. Replace the illustrative values with your shop data.'}
            </p>

            {importError && (
              <p className="notice error" role="alert">
                Import failed: {importError}
              </p>
            )}

            {products.length ? (
              <div className={`product-grid${stale ? ' is-stale' : ''}`}>
                {products.map((product, index) => (
                  <ProductCard
                    key={`${index}-${product.product_id}`}
                    product={product}
                    result={result}
                    mode={mode}
                    busy={busy}
                    needsFix={status === 'error'}
                    stale={stale}
                    onEdit={() => onEditProduct(index)}
                  />
                ))}
              </div>
            ) : (
              <div className="shelf-empty">
                <span className="shelf-empty-art" aria-hidden="true">
                  <ShoppingBag size={30} strokeWidth={1.6} />
                </span>
                <h3>Your shelf is empty</h3>
                <p>Add a Khaapa product from the catalog or bring in your own CSV to start shaping this week’s order.</p>
                <div className="shelf-empty-actions">
                  <button type="button" className="btn btn-primary" onClick={onOpenPicker}>
                    <Plus size={16} aria-hidden="true" />
                    Add from the shelf
                  </button>
                  <button type="button" className="btn btn-outline" onClick={onOpenCustom}>
                    Add custom product
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={onLoadSample}>
                    <RotateCcw size={15} aria-hidden="true" />
                    Load demo
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside id="order-ticket" className="receipt-column" aria-label="Order summary">
          <OrderReceipt
            result={result}
            status={status}
            error={error}
            products={products}
            shop={shop}
            mode={mode}
            onModeChange={onModeChange}
            onRecalculate={onRecalculate}
            onDownload={onDownload}
            onAddFirst={onOpenPicker}
          />
        </aside>
      </div>

      <ScenarioPanel products={products} shop={shop} />
    </main>
  );
}
