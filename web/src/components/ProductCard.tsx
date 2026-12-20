import { Pencil } from 'lucide-react';
import { catalogItemFor, productInitials, productName, productTint } from '../lib/catalog';
import { fmt } from '../lib/api';
import type { PlanMode, Product, SolveResult } from '../types';

type Props = {
  product: Product;
  result: SolveResult | null;
  mode: PlanMode;
  busy: boolean;
  needsFix: boolean;
  stale: boolean;
  onEdit: () => void;
};

export default function ProductCard({ product, result, mode, busy, needsFix, stale, onEdit }: Props) {
  const name = productName(product.product_id);
  const catalogItem = catalogItemFor(product.product_id);
  const tint = productTint(product.product_id);
  const planRows = result ? (mode === 'whole' ? result.rounded.products : result.products) : [];
  const plan = planRows.find((row) => row.id === product.product_id);
  const isEmpty = Boolean(result && plan && plan.order <= 1e-9);
  const order = plan ? plan.order : 0;
  const displayShare = order > 0 ? Math.max(0, Math.min(1, (plan?.visible ?? 0) / order)) : 0;
  const hiddenShare = order > 0 ? Math.max(0, 1 - displayShare) : 0;

  return (
    <article className={`product-card${stale ? ' is-stale' : ''}`} aria-labelledby={`product-${product.product_id}`}>
      <div className="product-photo" style={{ background: tint }}>
        {catalogItem?.image ? (
          <img src={catalogItem.image} alt="" loading="lazy" draggable={false} />
        ) : (
          <span className="product-monogram" aria-hidden="true">
            {productInitials(product.product_id)}
          </span>
        )}
      </div>

      <div className="product-body">
        <div className="product-topline">
          <div className="product-titles">
            <h3 id={`product-${product.product_id}`}>{name}</h3>
            <p className="product-facts" aria-label={`Cost Rs ${fmt(product.cost)}, expected demand ${fmt(product.demand)}, space per ${(product.pack_size ?? 1) > 1 ? 'box' : 'item'} ${fmt(product.space)}, sell-through ${fmt(product.visible_rate)}`}>
              <span>Cost Rs {fmt(product.cost)}</span>
              <span>Demand {fmt(product.demand)}</span>
              <span>Space per {(product.pack_size ?? 1) > 1 ? 'box' : 'item'} {fmt(product.space)}</span>
              {(product.pack_size ?? 1) > 1 && <span>{product.pack_size} items per box</span>}
              <span>Sell-through {fmt(product.visible_rate)}</span>
            </p>
          </div>
          <span className="price-tag" aria-label={`Selling price Rs ${fmt(product.price)}`}>
            Rs {fmt(product.price)}
          </span>
        </div>

        <div className="product-plan">
          {plan ? (
            isEmpty ? (
              <div className="no-order">
                <span className="no-order-stamp">No order this week</span>
                <p>Not worth ordering at these numbers — the optimizer left it off.</p>
              </div>
            ) : (
              <>
                <div className="order-headline">
                  <span className="order-caption">{mode === 'whole' ? 'Order this week' : 'Exact LP order'}</span>
                  <span className="order-count">
                    <strong>{fmt(plan.order)}</strong> items{(plan.pack_size ?? product.pack_size ?? 1) > 1 && plan.order_packs !== undefined && ` · ${fmt(plan.order_packs)} boxes`}
                  </span>
                </div>
                <div
                  className="split-bar"
                  role="img"
                  aria-label={`${fmt(plan.visible)} units on display and ${fmt(plan.hidden)} in hidden storage`}
                >
                  <span className="split-display" style={{ width: `${displayShare * 100}%` }} />
                  <span className="split-hidden" style={{ width: `${hiddenShare * 100}%` }} />
                </div>
                <dl className="split-stats">
                  <div>
                    <dt>On display</dt>
                    <dd>{fmt(plan.visible)} items{plan.visible_packs !== undefined && (plan.pack_size ?? 1) > 1 && ` · ${fmt(plan.visible_packs)} boxes`}</dd>
                  </div>
                  <div>
                    <dt>In back</dt>
                    <dd>{fmt(plan.hidden)} items{plan.hidden_packs !== undefined && (plan.pack_size ?? 1) > 1 && ` · ${fmt(plan.hidden_packs)} boxes`}</dd>
                  </div>
                  <div>
                    <dt>Exp. sold</dt>
                    <dd>{fmt(plan.sold)}</dd>
                  </div>
                </dl>
              </>
            )
          ) : (
            <div className="plan-pending" role="status">
              {busy && (
                <span className="pending-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              {busy
                ? 'Working out this item…'
                : needsFix
                  ? 'Fix the shop inputs above to see this item'
                  : 'Run the plan to see this order'}
            </div>
          )}
        </div>

        <div className="product-footer">
          <span className="product-sellthrough">
            {mode === 'whole' ? result?.pack_optimization ? (result.pack_optimization.status === 'OPTIMAL' ? 'Whole boxes · optimal' : 'Whole boxes · feasible search limit') : 'Whole units · rounded down' : 'Continuous values · exact LP'}
          </span>
          <button type="button" className="edit-button" onClick={onEdit} aria-label={`Edit values for ${name}`}>
            <Pencil size={14} strokeWidth={2.2} />
            Edit values
          </button>
        </div>
      </div>
    </article>
  );
}
