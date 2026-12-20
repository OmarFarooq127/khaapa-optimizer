import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fmt, requestSimplexDemo } from '../lib/api';
import type { SimplexDemoData } from '../types';
import type { DailyResult } from './DailyPlanner';

type Props = {
  dailyResult: DailyResult | null;
};

function ExampleDetails({ data }: { data: SimplexDemoData }) {
  const product = data.example.products[0];
  const shop = data.example.shop;
  const solution = data.solution;
  const quantity = (value: number | number[]) =>
    Array.isArray(value) ? value.map(fmt).join(', ') : fmt(value);
  const rho = shop.visibility_ratio;

  return (
    <div className="example-details">
      <p>
        <strong>Example inputs:</strong> {product.product_id}: unit cost Rs {fmt(product.cost)}, price Rs{' '}
        {fmt(product.price)}, demand {fmt(product.demand)}, space per box {fmt(product.space)}, sell-through{' '}
        {fmt(product.visible_rate)}. Total storage {fmt(shop.storage_capacity)}, display capacity{' '}
        {fmt(shop.display_capacity)}, hidden sales factor{' '}
        {Math.abs(rho - 1 / 3) < 1e-10 ? '1/3' : fmt(rho)}, delivery Rs {fmt(shop.delivery_charge)}.
      </p>
      <p>
        <strong>Final solution:</strong> sold {quantity(solution.sold)}, displayed {quantity(solution.visible)}, hidden{' '}
        {quantity(solution.hidden)}.
      </p>
    </div>
  );
}

function SimplexDemo() {
  const [data, setData] = useState<SimplexDemoData | null>(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    setError('');
    try {
      const loaded = await requestSimplexDemo();
      setData(loaded);
      setStep(0);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const pivot = data && step > 0 ? data.trace[step - 1] : null;
  const basis: number[] = data ? [...data.initial_basis] : [];
  let pivotRow = -1;
  if (data) {
    for (let i = 0; i < step; i++) {
      const entry = data.trace[i];
      const row = basis.indexOf(entry.leaving);
      if (i === step - 1) pivotRow = row;
      if (row >= 0) basis[row] = entry.entering;
    }
  }

  if (busy) return <p className="lab-loading">Loading the worked example…</p>;
  if (error) {
    return (
      <p className="notice error" role="alert">
        {error}.{' '}
        <button type="button" className="text-link" onClick={load}>
          Retry
        </button>
      </p>
    );
  }
  if (!data) return null;

  const lastStep = data.tableaus.length - 1;

  return (
    <div className="simplex-demo">
      <ExampleDetails data={data} />
      <div className="step-controls">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Previous
        </button>
        <strong className="step-label" aria-live="polite">
          {step === 0 ? 'Initial tableau' : step === lastStep ? 'Final tableau' : `Pivot ${step}`}
        </strong>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={step === lastStep}
          onClick={() => setStep(step + 1)}
        >
          Next
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      <p>
        {pivot
          ? `After pivot ${step}: ${data.columns[pivot.entering]} entered, ${data.columns[pivot.leaving]} left · Pivot value ${fmt(pivot.pivot)} · Objective Rs ${fmt(pivot.objective)}.`
          : 'The slack variables form the initial basis.'}{' '}
        {step === lastStep &&
          'The final objective row has no improving negative reduced cost under this tableau’s sign convention.'}
      </p>
      <p className="helper">Tableau values are rounded for display. Scroll horizontally on smaller screens.</p>
      <div className="table-scroll">
        <table className="data-table tableau-table">
          <thead>
            <tr>
              <th scope="col">Constraint / basis</th>
              {data.columns.map((column, index) => (
                <th
                  scope="col"
                  className={pivot && index === pivot.entering ? 'pivot-column' : undefined}
                  key={index}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.tableaus[step].map((row, rowIndex) => (
              <tr key={rowIndex}>
                <th scope="row" className={rowIndex === pivotRow ? 'pivot-row' : undefined}>
                  {rowIndex === data.tableaus[step].length - 1
                    ? 'Objective'
                    : `${data.constraints[rowIndex]} / ${data.columns[basis[rowIndex]]}`}
                </th>
                {row.map((value, columnIndex) => (
                  <td
                    className={
                      rowIndex === pivotRow && pivot && columnIndex === pivot.entering
                        ? 'pivot-cell'
                        : undefined
                    }
                    key={columnIndex}
                  >
                    {fmt(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="simplex-summary">
        Final objective before delivery: Rs {fmt(data.objective)} · Profit after delivery: Rs {fmt(data.profit)} ·{' '}
        {data.status}
      </p>
    </div>
  );
}

export default function ModelLab({ dailyResult }: Props) {
  const options = dailyResult?.options ?? [];
  let suffix = dailyResult?.no_order.value ?? 0;
  const steps = [...options].reverse().map(option => {
    suffix = Math.max(suffix, option.value);
    return { ...option, best: suffix };
  }).reverse();
  return (
    <main className="lab">
      <section className="lab-hero">
        <div><h1>From sales history to a daily decision.</h1><p>Follow the seven-day projection from forecast through shelf allocation and the choice of when to buy.</p></div>
        <aside className="lab-formula-slip"><span>Projected value</span><code>sales revenue − purchase cost − delivery</code></aside>
      </section>
      <nav className="intro-jumps lab-jumps" aria-label="Model Lab sections">
        <a href="#model">Daily model</a><a href="#lab-timing">Timing comparison</a><a href="#simplex">Simplex</a><a href="#whole-packs">Weekly sandbox</a><a href="#validation">Assumptions</a>
      </nav>
      <section id="model" className="lab-card">
        <h2>1. Forecast, stock, then allocation</h2>
        <p>For each product and weekday, average observed sales from the last 12 weeks when the item was in stock. Stockout observations are excluded; zero sales on an in-stock day count. If a weekday has no observations, use the product’s overall in-stock average; without history the forecast is unavailable and zero is used only for simulation.</p>
        <div className="equation-block"><span>Forecast for product i on weekday w</span><code>D<sub>it</sub> = rounded mean of eligible sales for product i on weekday t</code></div>
        <p>Start with opening items and add confirmed deliveries before sales. A candidate new delivery also arrives before sales, after its lead time. The buy LP allocates remaining storage across products to maximise projected sales value less purchase cost, subject to shortage and space limits.</p>
        <div className="equation-block"><span>Buy LP: maximise covered shortage value less purchase cost</span><code>max Σᵢ (rᵢ zᵢ − cᵢ qᵢ yᵢ)</code><code>Σᵢ Bᵢ yᵢ ≤ L − Wₐ</code><code>0 ≤ zᵢ ≤ min(shortageᵢ, qᵢ yᵢ); yᵢ ≥ 0</code></div>
        <p>yᵢ is packs bought, zᵢ shortage covered in items, qᵢ items per pack, Bᵢ pack footprint, rᵢ price per item and cᵢ cost per item. L is total capacity and Wₐ is occupied space at arrival.</p>
        <div className="equation-block"><span>Shelf LP: maximise projected sales revenue</span><code>max Σᵢ rᵢ sᵢₜ</code><code>Σᵢ Bᵢ(xᵢ + oᵢ) ≤ V</code><code>Qᵢ = qᵢ xᵢ + mᵢ oᵢ</code><code>0 ≤ sᵢₜ ≤ min(Dᵢₜ, Iᵢₜ, aᵢ[ρ Iᵢₜ + (1 − ρ)Qᵢ])</code><code>0 ≤ xᵢ ≤ fᵢ; 0 ≤ oᵢ ≤ availability of an open pack</code></div>
        <p>Dᵢₜ is forecast demand, Iᵢₜ available stock, sᵢₜ sales, aᵢ on-display sell-through and ρ the hidden-stock sales factor. xᵢ and oᵢ are displayed full and open packs, fᵢ full packs available, mᵢ items in an open pack, Qᵢ displayed items and V the shelf limit. The three sales caps are demand, stock and visibility.</p>
        <p>Each day a shelf LP allocates display space to maximise sales revenue, subject to available cartons, demand and the visibility sales cap. Fractional LP solutions are rounded and completed greedily; projected sales are whole items. Forecasts describe demand; purchase packs and shelf positions are decisions.</p>
      </section>
      <section id="lab-timing" className="lab-card">
        <h2>2. Wait or commit</h2>
        <p>Compare each feasible order date with waiting. The terminal alternative is no new order. Jₖ is the projected value of committing at date k, J∅ is the no-buy value, and Mₖ is the best value from date k onward. The API chooses the recommendation; the table shows the backward best value among that date and later choices.</p>
        <div className="equation-block"><span>Backward recurrence</span><code>Mₖ = max(Jₖ, Mₖ₊₁); terminal value = J<sub>∅</sub></code></div>
        {dailyResult ? <>
          <p><strong>Recommendation</strong> {dailyResult.recommendation.order_day === null ? 'No new buy' : dailyResult.recommendation.order_day === 0 ? 'Order now' : `Schedule order for ${dailyResult.forecast.dates[dailyResult.recommendation.order_day]}`}. Projected value Rs {fmt(dailyResult.recommendation.value)}.</p>
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Order date</th><th>Arrival</th><th>Commit value</th><th>Best from here</th><th>Decision</th></tr></thead><tbody>
            {steps.map(o => <tr key={o.order_day}><th scope="row">{dailyResult.forecast.dates[o.order_day]}</th><td>{dailyResult.forecast.dates[o.arrival_day]}</td><td>Rs {fmt(o.value)}</td><td>Rs {fmt(o.best)}</td><td>{dailyResult.recommendation.order_day === o.order_day ? 'Selected' : '—'}</td></tr>)}
            <tr><th scope="row">No new buy</th><td>—</td><td>Rs {fmt(dailyResult.no_order.value)}</td><td>Rs {fmt(dailyResult.no_order.value)}</td><td>{dailyResult.recommendation.order_day === null ? 'Selected' : '—'}</td></tr>
          </tbody></table></div>
          <p>Each row shows projected revenue after new purchase and delivery spending across all seven days. The order date is when to place the order; the arrival date is when stock becomes available.</p>
        </> : <p className="current-plan-note">Run the daily planner to see its live dates, values and recommendation here.</p>}
      </section>
      <section id="simplex" className="lab-card"><h2>Simplex step-through</h2><p>This separate worked toy illustrates two pivots; it is not the live daily allocation.</p><SimplexDemo /></section>
      <section id="whole-packs" className="lab-card"><h2>Weekly sandbox</h2><p>The weekly sandbox preserves the earlier empty-shop experiment, using LP bounds and branch-and-bound whole-pack search.</p><a href="#weekly">Explore the weekly planner</a></section>
      <section id="validation" className="lab-card"><h2>Assumptions and complexity</h2><p>The horizon H is seven days. The planner evaluates a no-order projection and up to H candidate arrival dates; each projection runs H daily shelf LPs and at most one buy LP. This is O(H²) LP calls across projections and O(H) backward comparisons. Runtime per LP depends on product count and Simplex pivots, with additional greedy allocation; it is not a guarantee of a globally optimal whole-pack plan.</p><p>Demand is a historical estimate, not a promise. One shared new order is considered, confirmed arrivals are fixed, and shelf and purchase rounding are approximations. Compare projected gains with supplier constraints and real stock before acting.</p></section>
    </main>
  );
}
