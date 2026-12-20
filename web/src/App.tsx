import { useEffect, useState } from 'react';
import { CalendarDays, FlaskConical, Store } from 'lucide-react';
import demoProducts from './data/demo-products.json';
import demoShop from './data/demo-shop.json';
import logoUrl from './assets/khaapa-logo.png';
import Planner from './components/Planner';
import DemoGuide from './components/DemoGuide';
import DailyPlanner from './components/DailyPlanner';
import type { DailyResult } from './components/DailyPlanner';
import ModelLab from './components/ModelLab';
import ProductEditor, { type EditorState } from './components/ProductEditor';
import CatalogPicker from './components/CatalogPicker';
import {
  SAMPLE_SHOP,
  defaultProductFor,
  type CatalogItem,
} from './lib/catalog';
import {
  downloadResult,
  parseProductsCSV,
  parseShopJSON,
  requestSolve,
  validateDraft,
} from './lib/api';
import type { PlanMode, Product, Shop, SolveResult, SolveStatus } from './types';

type View = 'daily' | 'planner' | 'lab';

const STORAGE_KEY = 'khaapa-inputs-v2';
const MODEL_SECTIONS = new Set(['#model', '#lab-timing', '#simplex', '#whole-packs', '#validation']);

type SavedData = { products: Product[]; shop: Shop };

function sampleData(): SavedData {
  return {
    products: demoProducts.map((product) => ({ ...product })),
    shop: { ...demoShop },
  };
}

function finiteNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number.NaN;
}

function readSaved(): SavedData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { products?: unknown; shop?: unknown } | null;
    if (!parsed || !Array.isArray(parsed.products) || !parsed.shop || typeof parsed.shop !== 'object') {
      return null;
    }
    const products: Product[] = parsed.products.map((entry) => {
      const item = (entry ?? {}) as Record<string, unknown>;
      return {
        product_id: typeof item.product_id === 'string' ? item.product_id : '',
        cost: finiteNumber(item.cost),
        price: finiteNumber(item.price),
        demand: finiteNumber(item.demand),
        space: finiteNumber(item.space),
        pack_size: item.pack_size === undefined ? 1 : finiteNumber(item.pack_size),
        visible_rate: finiteNumber(item.visible_rate),
      };
    });
    const shopEntry = parsed.shop as Record<string, unknown>;
    const shop: Shop = {
      storage_capacity: finiteNumber(shopEntry.storage_capacity),
      display_capacity: finiteNumber(shopEntry.display_capacity),
      delivery_charge: finiteNumber(shopEntry.delivery_charge),
      visibility_ratio: finiteNumber(shopEntry.visibility_ratio),
      planning_period:
        typeof shopEntry.planning_period === 'string' && shopEntry.planning_period.trim()
          ? shopEntry.planning_period
          : 'week',
    };
    if (validateDraft(products, shop) !== null) return null;
    return { products, shop };
  } catch {
    return null;
  }
}

function readView(): View {
  const hash = window.location.hash;
  return hash === '#model-lab' || MODEL_SECTIONS.has(hash) ? 'lab' : ['#weekly', '#shop-inputs', '#order-ticket', '#what-if'].includes(hash) ? 'planner' : 'daily';
}

export default function App() {
  const [demoSession] = useState(() => new URLSearchParams(window.location.search).get('demo') === '1');
  const [initial] = useState<SavedData>(() => demoSession ? sampleData() : readSaved() ?? sampleData());
  const [products, setProducts] = useState<Product[]>(initial.products);
  const [shop, setShop] = useState<Shop>(initial.shop);
  const [result, setResult] = useState<SolveResult | null>(null);
  const [dailyResult, setDailyResult] = useState<DailyResult | null>(null);
  const [status, setStatus] = useState<SolveStatus>('loading');
  const [solveError, setSolveError] = useState('');
  const [nonce, setNonce] = useState(0);
  const [mode, setMode] = useState<PlanMode>('whole');
  const [view, setView] = useState<View>(readView);
  const [guideHash, setGuideHash] = useState(window.location.hash);
  const [editor, setEditor] = useState<EditorState>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [importError, setImportError] = useState('');

  useEffect(() => {
    try {
      if (!demoSession && validateDraft(products, shop) === null) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ products, shop }));
      }
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }, [products, shop, demoSession]);

  useEffect(() => {
    let cancelled = false;
    const issue = validateDraft(products, shop);
    if (issue) {
      setResult(null);
      setSolveError(issue);
      setStatus('error');
      return;
    }
    setStatus('loading');
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        requestSolve(products, shop, controller.signal)
          .then((data) => {
            if (cancelled) return;
            setResult(data);
            setSolveError('');
            setStatus('ready');
          })
          .catch((caught: unknown) => {
            if (cancelled) return;
            if (caught instanceof DOMException && caught.name === 'AbortError') return;
            setResult(null);
            setSolveError(caught instanceof Error ? caught.message : 'Could not solve this plan.');
            setStatus('error');
          });
      },
      nonce === 0 ? 0 : 300,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [products, shop, nonce]);

  useEffect(() => {
    const onHashChange = () => {
      setView(readView());
      setGuideHash(window.location.hash);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!demoSession && view !== 'lab') return;
    const id = guideHash.slice(1);
    if (id === 'weekly' || id === 'model-lab' || id === 'demo-start' || !id) {
      window.scrollTo({ top: 0 });
    } else {
      document.getElementById(id)?.scrollIntoView();
    }
  }, [demoSession, view, guideHash]);

  function changeView(next: View) {
    if (demoSession) {
      navigateGuide(next === 'lab' ? 'lab-timing' : next === 'planner' ? 'weekly' : 'daily-inputs');
      return;
    }
    setView(next);
    const nextHash = next === 'lab' ? '#model-lab' : next === 'planner' ? '#weekly' : '';
    setGuideHash(nextHash);
    try {
      history.replaceState(
        null,
        '',
        next === 'lab' ? '#model-lab' : next === 'planner' ? '#weekly' : `${window.location.pathname}${window.location.search}`,
      );
    } catch {
      // History updates can be blocked in embedded frames; view state still changes.
    }
    window.scrollTo({ top: 0 });
  }

  function navigateGuide(id: string) {
    const hash = `#${id}`;
    if (hash === guideHash) {
      if (id === 'weekly' || id === 'demo-start') window.scrollTo({ top: 0 });
      else document.getElementById(id)?.scrollIntoView();
      return;
    }
    history.pushState(null, '', hash);
    setGuideHash(hash);
    setView(readView());
  }

  function updateShop(key: keyof Shop, raw: string) {
    setShop(
      (current) =>
        ({
          ...current,
          [key]: key === 'planning_period' ? raw : raw.trim() === '' ? Number.NaN : Number(raw),
        }) as Shop,
    );
  }

  async function importProducts(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseProductsCSV(text);
      setImportError('');
      setProducts(parsed);
      setEditor(null);
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Could not read that CSV file.');
    }
  }

  async function importShop(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseShopJSON(text, SAMPLE_SHOP);
      setImportError('');
      setShop(parsed);
      setEditor(null);
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Could not read that JSON file.');
    }
  }

  function loadSample() {
    setProducts(demoProducts.map((product) => ({ ...product })));
    setShop({ ...demoShop });
    setImportError('');
    setEditor(null);
  }

  function openEditor(index: number) {
    const current = products[index];
    if (!current) return;
    setEditor({ kind: 'edit', index, initial: { ...current } });
  }

  function saveProduct(product: Product) {
    if (!editor) return;
    if (editor.kind === 'edit') {
      const index = editor.index;
      setProducts((current) => current.map((entry, i) => (i === index ? product : entry)));
    } else {
      setProducts((current) => [...current, product]);
    }
    setEditor(null);
  }

  function deleteProduct() {
    if (!editor || editor.kind !== 'edit') return;
    const index = editor.index;
    setProducts((current) => current.filter((_, i) => i !== index));
    setEditor(null);
  }

  function pickCatalogItem(item: CatalogItem) {
    setPickerOpen(false);
    setEditor({ kind: 'new', initial: defaultProductFor(item) });
  }

  function openCustomProduct() {
    setPickerOpen(false);
    setEditor({
      kind: 'new',
      initial: { product_id: '', cost: 0, price: 0, demand: 60, space: 1, visible_rate: 1 },
    });
  }

  const otherIds = editor
    ? products
        .filter((_, index) => !(editor.kind === 'edit' && editor.index === index))
        .map((product) => product.product_id)
    : [];

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand"
            onClick={() => changeView('daily')}
            aria-label="Khaapa order planner — open shop planner"
          >
            <img src={logoUrl} alt="" className="brand-logo" draggable={false} />
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-name">Order planner</span>
          </button>
          <nav className="mode-tabs" aria-label="Planner views">
            <button type="button" className={view === 'daily' ? 'is-active' : ''} aria-current={view === 'daily' ? 'page' : undefined} onClick={() => changeView('daily')}>
              <CalendarDays size={16} aria-hidden="true" />
              <span>Daily planner</span>
            </button>
            <button
              type="button"
              className={view === 'planner' ? 'is-active' : ''}
              aria-current={view === 'planner' ? 'page' : undefined}
              onClick={() => changeView('planner')}
            >
              <Store size={16} aria-hidden="true" />
              <span>Weekly sandbox</span>
            </button>
            <button
              type="button"
              className={view === 'lab' ? 'is-active' : ''}
              aria-current={view === 'lab' ? 'page' : undefined}
              onClick={() => changeView('lab')}
            >
              <FlaskConical size={16} aria-hidden="true" />
              <span>Model lab</span>
            </button>
          </nav>
        </div>
      </header>

      {demoSession && <DemoGuide hash={guideHash} navigate={navigateGuide} />}
      <div hidden={view !== 'daily'}>
        <DailyPlanner
          onPlanChange={setDailyResult}
          products={demoSession ? initial.products : products}
          shop={demoSession ? initial.shop : shop}
          demoSession={demoSession}
          onEditCatalog={() => changeView('planner')}
        />
      </div>
      {view === 'planner' ? (
        <Planner
          demoSession={demoSession}
          products={products}
          shop={shop}
          result={result}
          status={status}
          error={solveError}
          importError={importError}
          mode={mode}
          onModeChange={setMode}
          onShopChange={updateShop}
          onEditProduct={openEditor}
          onOpenPicker={() => setPickerOpen(true)}
          onOpenCustom={openCustomProduct}
          onLoadSample={loadSample}
          onImportProducts={importProducts}
          onImportShop={importShop}
          onRecalculate={() => setNonce((value) => value + 1)}
          onDownload={(type) => {
            if (result) downloadResult(result, type);
          }}
        />
      ) : view === 'lab' ? (
        <ModelLab dailyResult={dailyResult} />
      ) : null}

      <footer className="site-footer">
        <div className="footer-inner">
          <button
            type="button"
            className="footer-brand"
            onClick={() => changeView('daily')}
            aria-label="Back to Khaapa shop planner"
          >
            <img src={logoUrl} alt="" draggable={false} />
            <span>Khaapa order planner</span>
          </button>
          <p>One week at a time · Sample values are illustrative</p>
          <button
            type="button"
            className="text-link"
            onClick={() => changeView(view === 'lab' ? 'daily' : 'lab')}
          >
            {view === 'lab' ? 'Back to daily planner' : 'How the math works'}
          </button>
        </div>
      </footer>

      {pickerOpen && (
        <CatalogPicker
          existingIds={products.map((product) => product.product_id)}
          onPick={pickCatalogItem}
          onCustom={openCustomProduct}
          onClose={() => setPickerOpen(false)}
        />
      )}

      {editor && (
        <ProductEditor
          key={
            editor.kind === 'edit'
              ? `edit-${editor.index}-${editor.initial.product_id}`
              : 'new-product'
          }
          target={editor}
          otherIds={otherIds}
          onClose={() => setEditor(null)}
          onSave={saveProduct}
          onDelete={deleteProduct}
        />
      )}
    </>
  );
}
