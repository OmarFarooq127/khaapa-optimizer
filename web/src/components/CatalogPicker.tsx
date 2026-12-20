import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import {
  CATALOG,
  CATEGORY_LABELS,
  type CatalogCategory,
  type CatalogItem,
} from '../lib/catalog';
import { useModalDialog } from '../lib/useModalDialog';

type Props = {
  existingIds: string[];
  onPick: (item: CatalogItem) => void;
  onCustom: () => void;
  onClose: () => void;
};

type Filter = CatalogCategory | 'all';

const FILTERS: Filter[] = ['all', 'chips', 'biscuits', 'drinks', 'chocolate', 'candy'];

export default function CatalogPicker({ existingIds, onPick, onCustom, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const dialogRef = useModalDialog(onClose);

  const existing = useMemo(
    () => new Set(existingIds.map((id) => id.trim().toLowerCase())),
    [existingIds],
  );

  const visibleItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    return CATALOG.filter((item) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (!term) return true;
      return item.name.toLowerCase().includes(term) || item.category.includes(term);
    });
  }, [filter, query]);

  return (
    <div className="dialog-backdrop is-center" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section
        ref={dialogRef}
        className="catalog-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-title"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="catalog-head">
          <div>
            <h2 id="catalog-title">Add from the Khaapa shelf</h2>
            <p>Pick a product photo from the shop sheet. Starting costs and demand are illustrative — adjust them after adding.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close product picker">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="catalog-tools">
          <label className="search-field">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search products</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search snacks, drinks, biscuits…"
              autoFocus
            />
          </label>
          <button type="button" className="btn btn-outline" onClick={onCustom}>
            <Plus size={16} aria-hidden="true" />
            Custom product
          </button>
        </div>

        <div className="catalog-filters" role="group" aria-label="Filter by category">
          {FILTERS.map((key) => (
            <button
              type="button"
              key={key}
              className={filter === key ? 'is-active' : ''}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {CATEGORY_LABELS[key]}
            </button>
          ))}
        </div>

        {visibleItems.length ? (
          <div className="catalog-grid">
            {visibleItems.map((item) => {
              const added = existing.has(item.id.toLowerCase());
              return (
                <button
                  type="button"
                  key={item.id}
                  className="catalog-item"
                  disabled={added}
                  onClick={() => onPick(item)}
                  aria-label={added ? `${item.name} is already on your shelf` : `Add ${item.name}, Rs ${item.price}`}
                >
                  <span className="catalog-photo" style={{ background: item.tint }}>
                    <img src={item.image} alt="" loading="lazy" draggable={false} />
                  </span>
                  <span className="catalog-name">{item.name}</span>
                  <span className="catalog-price">Rs {item.price}</span>
                  <span className="catalog-state">{added ? 'Already added' : 'Add to shelf'}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="catalog-empty">
            <h3>No products match “{query.trim()}”</h3>
            <p>Try another search, or add it as a custom product with your own name.</p>
            <button type="button" className="btn btn-primary" onClick={onCustom}>
              <Plus size={16} aria-hidden="true" />
              Add custom product
            </button>
          </div>
        )}

        <footer className="catalog-foot">
          <span>Product photos are cropped from the Khaapa product sheet you supplied.</span>
        </footer>
      </section>
    </div>
  );
}
