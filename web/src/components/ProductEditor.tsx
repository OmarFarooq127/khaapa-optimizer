import { useState } from 'react';
import { Info, Trash, X } from 'lucide-react';
import { catalogItemFor, productInitials, productTint } from '../lib/catalog';
import { useModalDialog } from '../lib/useModalDialog';
import type { Product } from '../types';

export type EditorState =
  | { kind: 'edit'; index: number; initial: Product }
  | { kind: 'new'; initial: Product }
  | null;

type Props = {
  target: Exclude<EditorState, null>;
  otherIds: string[];
  onClose: () => void;
  onSave: (product: Product) => void;
  onDelete: () => void;
};

type Draft = Record<keyof Product, string>;

function draftFrom(product: Product): Draft {
  const val = (value: number) => (Number.isFinite(value) ? String(value) : '');
  return {
    product_id: product.product_id,
    cost: val(product.cost),
    price: val(product.price),
    demand: val(product.demand),
    space: val(product.space),
    pack_size: val(product.pack_size ?? 1),
    visible_rate: val(product.visible_rate),
  };
}

function numericFields(): [Exclude<keyof Product, 'product_id'>, string, string][] {
  return [
    ['cost', 'Cost per unit', 'Rs'],
    ['price', 'Selling price', 'Rs'],
    ['demand', 'Expected demand', 'units'],
    ['pack_size', 'Items per box', 'items'],
    ['space', 'Space per box', 'space units'],
    ['visible_rate', 'On-shelf sell-through', '0–1+'],
  ];
}

export default function ProductEditor({ target, otherIds, onClose, onSave, onDelete }: Props) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(target.initial));
  const [error, setError] = useState('');
  const isNew = target.kind === 'new';
  const dialogRef = useModalDialog(onClose);

  const catalogItem = catalogItemFor(draft.product_id);
  const tint = productTint(draft.product_id || 'new-product');
  const pricePreview = Number(draft.price);
  const costPreview = Number(draft.cost);
  const belowCost =
    draft.price.trim() !== '' &&
    draft.cost.trim() !== '' &&
    Number.isFinite(pricePreview) &&
    Number.isFinite(costPreview) &&
    pricePreview < costPreview;

  function setField(key: keyof Product, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError('');
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const id = draft.product_id.trim();
    if (!id) {
      setError('Give this product a name.');
      return;
    }
    if (otherIds.some((existing) => existing.trim().toLowerCase() === id.toLowerCase())) {
      setError(`There is already a product named ${id}. Pick a different name or ID.`);
      return;
    }
    const next: Partial<Product> = { product_id: id };
    for (const [key, label] of numericFields()) {
      const raw = draft[key].trim();
      const parsed = Number(raw);
      if (raw === '' || !Number.isFinite(parsed)) {
        setError(`Enter a number for ${label.toLowerCase()}.`);
        return;
      }
      if (parsed < 0) {
        setError(`${label} can’t be negative.`);
        return;
      }
      if (key === 'pack_size' && (!Number.isSafeInteger(parsed) || parsed <= 0)) {
        setError('Items per box must be a positive whole number.');
        return;
      }
      if (key === 'space' && parsed <= 0) {
        setError('Space per box must be greater than zero.');
        return;
      }
      next[key] = parsed;
    }
    onSave(next as Product);
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside
        ref={dialogRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="sheet-head">
          <h2 id="editor-title">{isNew ? 'Add a product' : 'Edit product values'}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close product editor">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <form className="sheet-form" onSubmit={handleSubmit} noValidate>
          <div className="editor-preview">
            <div className="editor-preview-photo" style={{ background: tint }}>
              {catalogItem?.image ? (
                <img src={catalogItem.image} alt="" draggable={false} />
              ) : (
                <span className="product-monogram" aria-hidden="true">
                  {productInitials(draft.product_id || 'New product')}
                </span>
              )}
            </div>
            <div>
              <strong>{catalogItem?.name || draft.product_id || 'New product'}</strong>
              <p>
                {catalogItem
                  ? 'Matches a Khaapa catalog photo. These values are your shop’s numbers.'
                  : 'Custom items use a monogram tile until they match a Khaapa product name.'}
              </p>
            </div>
          </div>

          <label className="field field-wide">
            <span className="field-label">Product name or ID</span>
            <div className="input-shell">
              <input
                type="text"
                value={draft.product_id}
                onChange={(event) => setField('product_id', event.target.value)}
                placeholder="e.g. lays-paprika"
                autoFocus
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <span className="field-hint">Shown in your plan, downloads and CSV imports.</span>
          </label>

          <div className="editor-grid">
            {numericFields().map(([key, label, unit]) => (
              <label className="field" key={key}>
                <span className="field-label">{label}</span>
                <div className="input-shell">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={draft[key]}
                    onChange={(event) => setField(key, event.target.value)}
                  />
                  <span className="unit">{unit}</span>
                </div>
              </label>
            ))}
          </div>

          <div className="editor-guidance">
            <Info size={15} aria-hidden="true" />
            <p>
              <strong>Sell-through</strong> is how many units sell per unit on the shelf (1 = one-for-one). Demand is the
              most you expect to sell this week. Use 1 item per box for individually handled products. Space is the footprint of one box, in the same units as shop storage. Cost, price and demand are per item.
            </p>
          </div>

          {belowCost && (
            <p className="inline-note warn">
              Selling price is below cost, so the optimizer will leave this product out of the order.
            </p>
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <footer className="sheet-actions">
            {!isNew ? (
              <button type="button" className="btn btn-danger-ghost" onClick={onDelete}>
                <Trash size={15} aria-hidden="true" />
                Remove
              </button>
            ) : (
              <span />
            )}
            <div className="sheet-action-group">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {isNew ? 'Add to shelf' : 'Save values'}
              </button>
            </div>
          </footer>
        </form>
      </aside>
    </div>
  );
}
