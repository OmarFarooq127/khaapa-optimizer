import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { productName } from '../lib/catalog';
import { fmt, requestSolve, planForMode } from '../lib/api';
import type { Product, Scenario, Shop } from '../types';
import demoShop from '../data/demo-shop.json';

type Props = {
  products: Product[];
  shop: Shop;
};

type ScenarioValues = {
  display: number;
  storage: number;
  demand: number;
  price: number;
  delivery: number;
};

function defaultValues(products: Product[], shop: Shop, demandId: string): ScenarioValues {
  const selected = products.find((product) => product.product_id === demandId) ?? products[0];
  const demoCapacity = shop.storage_capacity === demoShop.storage_capacity &&
    shop.display_capacity === demoShop.display_capacity;
  return {
    display: demoCapacity ? 678 : Math.min(shop.storage_capacity, Math.ceil(shop.display_capacity * 1.25)),
    storage: demoCapacity ? 1574 : Math.ceil(shop.storage_capacity * 1.25),
    demand: demoCapacity && selected?.product_id === 'chocolatto' && selected.demand === 108
      ? 117
      : Math.ceil((selected?.demand ?? 0) * 1.25),
    price: (products[0]?.price ?? 0) * 1.05,
    delivery: Math.ceil(shop.delivery_charge * 1.25),
  };
}

const SCENARIO_META: Record<string, { short: string }> = {
  A: { short: 'Current plan' },
  B: { short: 'Display shelf' },
  C: { short: 'Total storage' },
  D: { short: 'Demand change' },
  E: { short: 'Price change' },
  F: { short: 'Delivery charge' },
};

export default function ScenarioPanel({ products, shop }: Props) {
  const [values, setValues] = useState<ScenarioValues>(() => defaultValues(products, shop, 'chocolatto'));
  const [demandProduct, setDemandProduct] = useState('chocolatto');
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState('');
  const runRef = useRef(0);

  useEffect(() => {
    runRef.current += 1;
    setValues(defaultValues(products, shop, demandProduct));
    setScenarios([]);
    setComparing(false);
    setError('');
  }, [products, shop]);

  const selectedDemandProduct = useMemo(() => {
    return products.find((product) => product.product_id === demandProduct) ?? products[0];
  }, [products, demandProduct]);
  const selectedDemandId = selectedDemandProduct?.product_id ?? '';
  const selectedDemandName = selectedDemandId ? productName(selectedDemandId) : 'Product';
  const firstProduct = products[0];
  const firstProductName = firstProduct ? productName(firstProduct.product_id) : 'First product';

  function updateValue(key: keyof ScenarioValues, raw: string) {
    setValues((current) => ({ ...current, [key]: raw === '' ? Number.NaN : Number(raw) }));
    setScenarios([]);
    setError('');
  }

  function updateDemandProduct(id: string) {
    setDemandProduct(id);
    setValues((current) => ({
      ...current,
      demand: defaultValues(products, shop, id).demand,
    }));
    setScenarios([]);
    setError('');
  }

  async function compare() {
    if (!products.length) {
      setError('Add a product before comparing scenarios.');
      return;
    }
    const reasons: [keyof ScenarioValues, string][] = [
      ['display', 'display capacity'],
      ['storage', 'total storage'],
      ['demand', 'expected demand'],
      ['price', 'selling price'],
      ['delivery', 'delivery charge'],
    ];
    for (const [key, label] of reasons) {
      if (!Number.isFinite(values[key])) {
        setError(`Enter a number for scenario ${label}.`);
        return;
      }
    }
    const generation = ++runRef.current;
    setComparing(true);
    setError('');
    const selected = selectedDemandProduct ?? products[0];
    try {
      const definitions: {
        id: string;
        change: string;
        products: Product[];
        shop: Shop;
      }[] = [
        {
          id: 'A',
          change: 'Your current shop and product inputs',
          products,
          shop,
        },
        {
          id: 'B',
          change: `Display capacity ${fmt(shop.display_capacity)} → ${fmt(values.display)}`,
          products,
          shop: { ...shop, display_capacity: values.display },
        },
        {
          id: 'C',
          change: `Total storage ${fmt(shop.storage_capacity)} → ${fmt(values.storage)}`,
          products,
          shop: { ...shop, storage_capacity: values.storage },
        },
        {
          id: 'D',
          change: `${productName(selected.product_id)} demand ${fmt(selected.demand)} → ${fmt(values.demand)}`,
          products: products.map((product) =>
            product.product_id === selected.product_id ? { ...product, demand: values.demand } : product,
          ),
          shop,
        },
        {
          id: 'E',
          change: `${firstProductName} price ${fmt(products[0].price)} → ${fmt(values.price)}`,
          products: products.map((product, index) => (index === 0 ? { ...product, price: values.price } : product)),
          shop,
        },
        {
          id: 'F',
          change: `Delivery charge ${fmt(shop.delivery_charge)} → ${fmt(values.delivery)}`,
          products,
          shop: { ...shop, delivery_charge: values.delivery },
        },
      ];
      const results = await Promise.all(
        definitions.map(async (definition) => ({
          id: definition.id,
          label: SCENARIO_META[definition.id].short,
          change: definition.change,
          result: await requestSolve(definition.products, definition.shop),
        })),
      );
      if (generation !== runRef.current) return;
      setScenarios(results);
    } catch (caught) {
      if (generation === runRef.current) setError((caught as Error).message);
    } finally {
      if (generation === runRef.current) setComparing(false);
    }
  }

  const maxProfit = useMemo(
    () =>
      Math.max(
        1,
        ...scenarios.flatMap((scenario) => [
          Math.abs(scenario.result.lp_profit),
          Math.abs(scenario.result.rounded_profit),
        ]),
      ),
    [scenarios],
  );

  const baseline = scenarios[0]?.result;

  function takeaway(scenario: Scenario): string {
    if (!baseline) return '';
    const current = scenario.result;
    const beforePlan = planForMode(baseline, 'whole');
    const afterPlan = planForMode(current, 'whole');
    if (scenario.id === 'A') return 'Your current inputs, using the recommended whole-unit or whole-box plan.';
    if (scenario.id === 'B') {
      return `Display shelf used ${fmt(beforePlan.capacity.display_used)} → ${fmt(afterPlan.capacity.display_used)} units; ${
        afterPlan.capacity.display_remaining < 1e-7 ? 'fully used' : 'still has room'
      } in this scenario. Hidden use ${fmt(beforePlan.capacity.storage_used - beforePlan.capacity.display_used)} → ${fmt(afterPlan.capacity.storage_used - afterPlan.capacity.display_used)}.`;
    }
    if (scenario.id === 'C') {
      return `Storage used ${fmt(beforePlan.capacity.storage_used)} → ${fmt(afterPlan.capacity.storage_used)} units; ${
        afterPlan.capacity.storage_remaining < 1e-7 ? 'fully used' : 'still has room'
      } in this scenario. Hidden use ${fmt(beforePlan.capacity.storage_used - beforePlan.capacity.display_used)} → ${fmt(afterPlan.capacity.storage_used - afterPlan.capacity.display_used)}.`;
    }
    if (scenario.id === 'D' || scenario.id === 'E') {
      const id = scenario.id === 'D' ? selectedDemandId : firstProduct?.product_id;
      if (!id) return '';
      const before = beforePlan.products.find((product) => product.id === id);
      const after = afterPlan.products.find((product) => product.id === id);
      if (!before || !after) return '';
      return `${productName(id)}: order ${fmt(before.order)} → ${fmt(after.order)}, expected sales ${fmt(before.sold)} → ${fmt(after.sold)}.`;
    }
    if (scenario.id === 'F') {
      return 'Same allocation as A — the fixed delivery charge only shifts profit.';
    }
    return '';
  }

  return (
    <section className="whatif" id="what-if" aria-labelledby="what-if-title">
      <div className="whatif-head">
        <div>
          <h2 id="what-if-title">What if something changes?</h2>
          <p>
            Change one number per scenario and compare it with your current plan (A). These sample comparison values
            don’t change the shelf plan above.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-accent whatif-compare"
          onClick={compare}
          disabled={comparing || !products.length}
        >
          <RefreshCw size={16} className={comparing ? 'spin' : ''} aria-hidden="true" />
          {comparing ? 'Comparing…' : 'Compare scenarios'}
          {!comparing && <ArrowRight size={16} aria-hidden="true" />}
        </button>
      </div>

      <div className="scenario-controls">
        <label className="field scenario-field">
          <span className="field-label">
            <span className="letter-stamp" aria-hidden="true">B</span> Display shelf
          </span>
          <div className="input-shell">
            <input
              type="number"
              step="any"
              min="0"
              value={Number.isNaN(values.display) ? '' : values.display}
              onChange={(event) => updateValue('display', event.target.value)}
            />
            <span className="unit">units</span>
          </div>
        </label>

        <label className="field scenario-field">
          <span className="field-label">
            <span className="letter-stamp" aria-hidden="true">C</span> Total storage
          </span>
          <div className="input-shell">
            <input
              type="number"
              step="any"
              min="0"
              value={Number.isNaN(values.storage) ? '' : values.storage}
              onChange={(event) => updateValue('storage', event.target.value)}
            />
            <span className="unit">units</span>
          </div>
        </label>

        <label className="field scenario-field">
          <span className="field-label">
            <span className="letter-stamp" aria-hidden="true">D</span> Demand product
          </span>
          <div className="input-shell is-select">
            <select
              value={selectedDemandId}
              onChange={(event) => updateDemandProduct(event.target.value)}
              disabled={!products.length}
            >
              {products.map((product) => (
                <option key={product.product_id} value={product.product_id}>
                  {productName(product.product_id)}
                </option>
              ))}
            </select>
          </div>
        </label>

        <label className="field scenario-field">
          <span className="field-label">
            <span className="letter-stamp" aria-hidden="true">D</span> Expected demand
          </span>
          <div className="input-shell">
            <input
              type="number"
              step="any"
              min="0"
              value={Number.isNaN(values.demand) ? '' : values.demand}
              onChange={(event) => updateValue('demand', event.target.value)}
            />
            <span className="unit">units</span>
          </div>
        </label>

        <label className="field scenario-field">
          <span className="field-label">
            <span className="letter-stamp" aria-hidden="true">E</span> {firstProductName} price
          </span>
          <div className="input-shell">
            <input
              type="number"
              step="any"
              min="0"
              value={Number.isNaN(values.price) ? '' : values.price}
              onChange={(event) => updateValue('price', event.target.value)}
            />
            <span className="unit">Rs</span>
          </div>
        </label>

        <label className="field scenario-field">
          <span className="field-label">
            <span className="letter-stamp" aria-hidden="true">F</span> Delivery charge
          </span>
          <div className="input-shell">
            <input
              type="number"
              step="any"
              min="0"
              value={Number.isNaN(values.delivery) ? '' : values.delivery}
              onChange={(event) => updateValue('delivery', event.target.value)}
            />
            <span className="unit">Rs</span>
          </div>
        </label>
      </div>

      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}

      {scenarios.length === 0 ? (
        <div className="scenario-empty">
          <span className="scenario-empty-mark" aria-hidden="true">
            A–F
          </span>
          <div>
            <h3>Compare six versions of your week</h3>
            <p>
              Scenario A is your current plan. B–F each change one shop or product number — display space, storage,
              demand, price or delivery — so you can see what moves profit.
            </p>
          </div>
        </div>
      ) : (
        <div className="scenario-results">
          <div className="profit-chart">
            <div className="chart-head">
              <h3>Profit by scenario</h3>
              <div className="chart-legend">
                <span>
                  <i className="swatch swatch-display" aria-hidden="true" /> Continuous
                </span>
                <span>
                  <i className="swatch swatch-hidden" aria-hidden="true" /> Whole unit
                </span>
              </div>
            </div>
            <div className="chart-rows">
              {scenarios.map((scenario) => {
                const lp = scenario.result.lp_profit;
                const rounded = scenario.result.rounded_profit;
                const lpWidth = (Math.abs(lp) / maxProfit) * 50;
                const roundedWidth = (Math.abs(rounded) / maxProfit) * 50;
                return (
          <div className="chart-row" key={scenario.id}>
            <span className="scenario-letter">{scenario.id}</span>
            <span className="chart-row-label">{scenario.label}</span>
            <div
              className="chart-track"
              role="img"
              aria-label={`${scenario.label}: continuous profit Rs ${fmt(lp)}, whole-unit profit Rs ${fmt(rounded)}`}
            >
              <span className="chart-center" aria-hidden="true" />
              <span
                className="chart-bar chart-continuous"
                style={
                  lp >= 0
                    ? { left: '50%', width: `${lpWidth}%` }
                    : { left: `${50 - lpWidth}%`, width: `${lpWidth}%` }
                }
              />
              <span
                className="chart-bar chart-whole"
                style={
                  rounded >= 0
                    ? { left: '50%', width: `${roundedWidth}%` }
                    : { left: `${50 - roundedWidth}%`, width: `${roundedWidth}%` }
                }
              />
            </div>
            <span className="chart-values">
              Rs {fmt(lp)} / {fmt(rounded)}
            </span>
          </div>
                );
              })}
            </div>
          </div>

          <div className="scenario-cards">
            {scenarios.map((scenario) => {
              const delta = baseline ? scenario.result.lp_profit - baseline.lp_profit : 0;
              const profit = scenario.result.rounded_profit;
              const continuous = scenario.result.lp_profit;
              const deltaLabel =
                Math.abs(delta) < 1e-7
                  ? 'No change vs A'
                  : `${delta > 0 ? '+' : '−'} Rs ${fmt(Math.abs(delta))} vs A`;
              return (
                <article
                  className={`scenario-card${scenario.id === 'A' ? ' is-baseline' : ''}`}
                  key={scenario.id}
                >
                  <header>
                    <span className="scenario-letter">{scenario.id}</span>
                    <div>
                      <h3>{scenario.label}</h3>
                      <p>{scenario.change}</p>
                    </div>
                  </header>
                  <div className="scenario-profit">
                    <span>{scenario.result.pack_optimization?.status === 'FEASIBLE_LIMIT' ? 'Best found profit' : 'Recommended plan profit'}</span>
                    <strong>Rs {fmt(profit)}</strong>
                    <small>Continuous Rs {fmt(continuous)}</small>
                  </div>
                  <p className={`scenario-delta${delta > 1e-7 ? ' is-up' : delta < -1e-7 ? ' is-down' : ''}`}>
                    {deltaLabel}
                  </p>
                  <p className="scenario-takeaway">{takeaway(scenario)}</p>
                </article>
              );
            })}
          </div>

          <details className="scenario-details">
            <summary>Exact comparison table</summary>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Scenario</th>
                    <th scope="col">Continuous profit</th>
                    <th scope="col">Whole-unit profit</th>
                    <th scope="col">Change vs A</th>
                    <th scope="col">Space used</th>
                  </tr>
                </thead>
                <tbody>
                  {scenarios.map((scenario, index) => {
                    const delta = scenario.result.lp_profit - scenarios[0].result.lp_profit;
                    return (
                      <tr key={scenario.id}>
                        <td>
                          <span className="scenario-letter">{scenario.id}</span> {scenario.label}
                        </td>
                        <td>Rs {fmt(scenario.result.lp_profit)}</td>
                        <td>Rs {fmt(scenario.result.rounded_profit)}</td>
                        <td>{index === 0 ? '—' : `Rs ${fmt(delta)}`}</td>
                        <td>{fmt(scenario.result.capacity.storage_used)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          <p className="helper">
            Profit columns compare the continuous LP upper bound with the whole-unit or whole-box plan of the same scenario. Box plans may be feasible without a proof of optimality when search reaches its limit. Scenario
            F changes a fixed delivery charge, so the allocation stays the same while profit shifts.
          </p>
        </div>
      )}
    </section>
  );
}
