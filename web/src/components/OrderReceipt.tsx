import { useEffect, useMemo, useState } from 'react';
import { Check, Info, RefreshCw } from 'lucide-react';
import type { Product, Shop, SolveResult, SolveStatus } from '../types';
import { productName } from '../lib/catalog';
import { fmt, money, planForMode } from '../lib/api';

type Props = {
  result: SolveResult | null;
  status: SolveStatus;
  error: string;
  products: Product[];
  shop: Shop;
  mode: 'whole' | 'lp';
  onModeChange: (mode: 'whole' | 'lp') => void;
  onRecalculate: () => void;
  onDownload: (type: 'json' | 'csv') => void;
  onAddFirst: () => void;
};

const CAPACITY_EPSILON = 1e-7;

export default function OrderReceipt({
  result,
  status,
  error,
  products,
  shop,
  mode,
  onModeChange,
  onRecalculate,
  onDownload,
  onAddFirst,
}: Props) {
  const stale = status === 'loading' && result !== null;
  const [justUpdated, setJustUpdated] = useState(false);

  useEffect(() => {
    if (status === 'ready') {
      setJustUpdated(true);
      const timer = window.setTimeout(() => setJustUpdated(false), 900);
      return () => window.clearTimeout(timer);
    }
  }, [status, result]);

  const plan = useMemo(() => (result ? planForMode(result, mode) : null), [result, mode]);
  const profit = result ? (mode === 'whole' ? result.rounded_profit : result.lp_profit) : null;
  const otherProfit = result ? (mode === 'whole' ? result.lp_profit : result.rounded_profit) : null;
  const storageCapacity = shop.storage_capacity;
  const storageUsed = plan?.capacity.storage_used ?? 0;
  const storageRemaining = plan?.capacity.storage_remaining ?? 0;
  const displayUsed = plan?.capacity.display_used ?? 0;
  const hiddenUsed = Math.max(0, storageUsed - displayUsed);
  const displayWidth = storageCapacity > 0 ? Math.min(100, Math.max(0, (displayUsed / storageCapacity) * 100)) : 0;
  const hiddenWidth =
    storageCapacity > 0 ? Math.min(100 - displayWidth, Math.max(0, (hiddenUsed / storageCapacity) * 100)) : 0;
  const freeWidth = Math.max(0, 100 - displayWidth - hiddenWidth);
  const noProducts = products.length === 0;
  const hasResult = Boolean(result && plan);
  const rho = shop.visibility_ratio;

  return (
    <section className={`receipt${stale ? ' is-stale' : ''}`} aria-labelledby="receipt-title" aria-busy={stale}>
      <header className="receipt-head">
        <div>
          <h2 id="receipt-title">This week’s order ticket</h2>
          <p className="receipt-period">
            {shop.planning_period === 'week' ? 'One week' : shop.planning_period} · Khaapa shop
          </p>
        </div>
        <div
          className={`status-pill ${noProducts ? '' : status === 'error' ? 'is-error' : status === 'loading' ? 'is-loading' : status === 'ready' ? 'is-ready' : ''}`}
          role="status"
          aria-live="polite"
        >
          {noProducts ? (
            'Start here'
          ) : status === 'loading' ? (
            <>
              <RefreshCw size={13} className="spin" aria-hidden="true" />
              {result ? 'Updating plan' : 'Working it out'}
            </>
          ) : status === 'error' ? (
            <>Needs a check</>
          ) : status === 'ready' ? (
            <>
              <Check size={13} strokeWidth={2.6} aria-hidden="true" />
              Plan ready
            </>
          ) : (
            'Not run yet'
          )}
        </div>
      </header>

      {noProducts ? (
        <div className="receipt-empty">
          <span className="ticket-stamp ticket-stamp-lg" aria-hidden="true">
            K
          </span>
          <h3>Nothing on the shelf yet</h3>
          <p>Add a product to see how many units to order, where they should sit and what the week should earn.</p>
          <button type="button" className="btn btn-primary" onClick={onAddFirst}>
            Add your first product
          </button>
        </div>
      ) : status === 'error' && error ? (
        <div className="receipt-error" role="alert">
          <h3>We couldn’t build this plan</h3>
          <p>{error}</p>
          <button type="button" className="btn btn-dark" onClick={onRecalculate}>
            <RefreshCw size={15} aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : hasResult && plan && result && profit !== null && otherProfit !== null ? (
        <>
          <div className="mode-switch" role="group" aria-label="How to show quantities">
            <button
              type="button"
              className={mode === 'whole' ? 'is-active' : ''}
              aria-pressed={mode === 'whole'}
              onClick={() => onModeChange('whole')}
            >
              {result.pack_optimization ? 'Whole boxes' : 'Whole units'}
            </button>
            <button
              type="button"
              className={mode === 'lp' ? 'is-active' : ''}
              aria-pressed={mode === 'lp'}
              onClick={() => onModeChange('lp')}
            >
              {result.pack_optimization ? 'Continuous LP' : 'Exact LP'}
            </button>
          </div>

          <div className={`receipt-profit${justUpdated ? ' just-updated' : ''}`}>
            <span className="receipt-profit-label">
              {mode === 'whole' ? `Expected profit · ${result.pack_optimization ? 'whole-box' : 'whole-unit'} plan` : 'Expected profit · continuous optimum'}
            </span>
            <strong className="receipt-profit-number">{money(profit)}</strong>
            <p className="receipt-profit-compare">
              {mode === 'whole' ? (
                <>
                  Continuous optimum {money(result.lp_profit)} · LP gap {money(result.profit_gap)}
                </>
              ) : (
                <>
                  {result.pack_optimization ? 'Whole-box' : 'Whole-unit'} plan {money(result.rounded_profit)} · LP gap {money(result.profit_gap)}
                </>
              )}
            </p>
          </div>

          <dl className="receipt-lines">
            <div>
              <dt>Sales revenue</dt>
              <dd>{money(plan.summary.revenue)}</dd>
            </div>
            <div>
              <dt>Stock purchases</dt>
              <dd>− {money(plan.summary.purchases)}</dd>
            </div>
            <div>
              <dt>Delivery charge</dt>
              <dd>− {money(plan.summary.delivery)}</dd>
            </div>
            <div className="receipt-total">
              <dt>{mode === 'whole' ? (result.pack_optimization ? 'Whole-box profit' : 'Whole-unit profit') : 'Continuous profit'}</dt>
              <dd>{money(plan.summary.profit)}</dd>
            </div>
          </dl>

          <div className="capacity-block">
            <div className="capacity-head">
              <div>
                <h3>Shelf &amp; storage use</h3>
                <p>Display space sits inside your total storage.</p>
              </div>
              <span className="capacity-figure">
                {fmt(storageUsed)} / {fmt(storageCapacity)} units
              </span>
            </div>
            <div
              className="capacity-bar"
              role="img"
              aria-label={`Display ${fmt(displayUsed)} units, hidden storage ${fmt(hiddenUsed)} units, available ${fmt(storageRemaining)} units`}
            >
              <span className="cap-display" style={{ width: `${displayWidth}%` }} />
              <span className="cap-hidden" style={{ width: `${hiddenWidth}%` }} />
              <span className="cap-free" style={{ width: `${freeWidth}%` }} />
            </div>
            <div className="capacity-legend">
              <span>
                <i className="swatch swatch-display" aria-hidden="true" />
                Display {fmt(displayUsed)}
              </span>
              <span>
                <i className="swatch swatch-hidden" aria-hidden="true" />
                Hidden {fmt(hiddenUsed)}
              </span>
              <span>
                <i className="swatch swatch-free" aria-hidden="true" />
                Available {fmt(storageRemaining)}
              </span>
            </div>
          </div>

          <details className="space-value" open>
            <summary>Pick list · displayed and stored</summary>
            {plan.products.some((item) => item.order > 0) ? (
              <div className="table-scroll pick-list">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Display</th>
                      <th scope="col">Hidden</th>
                      <th scope="col">Order</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.products.filter((item) => item.order > 0).map((item) => (
                      <tr key={item.id}>
                        <th scope="row">{productName(item.id)}</th>
                        <td>{fmt(mode === 'whole' && item.visible_packs !== undefined ? item.visible_packs : item.visible)}</td>
                        <td>{fmt(mode === 'whole' && item.hidden_packs !== undefined ? item.hidden_packs : item.hidden)}</td>
                        <td>{fmt(mode === 'whole' && item.order_packs !== undefined ? item.order_packs : item.order)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="helper">
                  {mode === 'whole' && result.pack_optimization
                    ? 'Counts are packs. A single item counts as one pack.'
                    : 'Counts are units.'}
                </p>
              </div>
            ) : (
              <p className="helper">This plan recommends no stock to order.</p>
            )}
          </details>

          <details className="space-value">
            <summary>What is extra space worth?</summary>
            <div className="space-value-body">
              <div>
                <span>Extra storage unit</span>
                <strong>{money(result.shadow_prices.storage)}</strong>
                <p>
                  {result.capacity.storage_remaining < CAPACITY_EPSILON
                    ? 'Storage is fully used at the continuous optimum.'
                    : 'Storage still has room at the continuous optimum.'}
                </p>
              </div>
              <div>
                <span>Extra display unit</span>
                <strong>{money(result.shadow_prices.display)}</strong>
                <p>
                  {result.capacity.display_remaining < CAPACITY_EPSILON
                    ? 'Display shelf is fully used at the continuous optimum.'
                    : 'Display shelf has room at the continuous optimum.'}
                </p>
              </div>
              <p className="space-value-note">
                Shadow prices are local rates at the continuous optimum, not a promise for every whole-unit change.
              </p>
            </div>
          </details>

          <div className="receipt-notes">
            <p>
              <Info size={14} aria-hidden="true" />
              <span>
                {result.pack_optimization ? (
                  <>
                    {result.pack_optimization.status === 'OPTIMAL' ? 'The whole-box plan is optimal.' : 'Search reached its limit; this whole-box plan is feasible but optimality is not proven.'}
                    {' '}Best plan {money(result.rounded_profit)}; upper bound {money(result.pack_optimization.upper_bound_profit)} after {result.pack_optimization.nodes} search nodes. Expected sales can be fractional.
                  </>
                ) : (
                  <>Whole units are rounded down from the continuous solution, so they’re feasible but not guaranteed to be the best integer order.</>
                )} {' '}Delivery is charged once.
              </span>
            </p>
          </div>

          <div className="receipt-actions">
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={onRecalculate}
              disabled={status === 'loading'}
            >
              <RefreshCw size={16} className={status === 'loading' ? 'spin' : ''} aria-hidden="true" />
              {status === 'loading' ? 'Updating plan…' : 'Recalculate plan'}
            </button>
            <div className="receipt-downloads">
              <button type="button" className="btn btn-ghost" onClick={() => onDownload('csv')}>
                Download CSV
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => onDownload('json')}>
                Download JSON
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="receipt-loading" role="status">
          <div className="skeleton skeleton-lg" />
          <div className="skeleton skeleton-md" />
          <div className="skeleton skeleton-md" />
          <div className="skeleton skeleton-bar" />
          <p>Shaping your shelf plan…</p>
        </div>
      )}

      {!noProducts && (
        <footer className="receipt-foot">
          <span>Off-shelf stock sells at {Math.abs(rho - 1 / 3) < 1e-10 ? '1/3' : fmt(rho)} the pace.</span>
          <span>
            {products.length} {products.length === 1 ? 'product' : 'products'} in this plan
          </span>
        </footer>
      )}
    </section>
  );
}
