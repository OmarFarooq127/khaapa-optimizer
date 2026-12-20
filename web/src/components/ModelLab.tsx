import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fmt, requestSimplexDemo } from '../lib/api';
import type { Shop, SimplexDemoData, SolveResult } from '../types';

type Props = {
  result: SolveResult | null;
  shop: Shop;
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
        {fmt(product.price)}, demand {fmt(product.demand)}, space per unit {fmt(product.space)}, sell-through{' '}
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

export default function ModelLab({ result, shop }: Props) {
  return (
    <main className="lab" id="main">
      <section className="lab-hero">
        <div>
          <h1>The math behind your order.</h1>
          <p>
            Every plan on the shop side comes from the linear program below, solved by this project’s own Simplex
            implementation. The continuous optimum is found first, then rounded down to whole units for the order you
            actually place.
          </p>
        </div>
        <aside className="lab-formula-slip" aria-label="Profit identity">
          <span>What the solver maximises</span>
          <code>profit = sales revenue − stock purchases − delivery</code>
        </aside>
      </section>

      <section id="model" className="lab-card" aria-labelledby="lab-model-title">
        <h2 id="lab-model-title">The linear programming model</h2>
        <p>
          For each product <em>i</em>, let <em>s</em>
          <sub>i</sub> be expected units sold, <em>v</em>
          <sub>i</sub> units displayed, and <em>h</em>
          <sub>i</sub> units held out of sight. All variables are nonnegative and continuous.
        </p>
        <div className="equation-block">
          <span>Maximize profit</span>
          <code>Σ (priceᵢ · sᵢ − costᵢ · (vᵢ + hᵢ)) − fixed delivery charge</code>
        </div>
        <ul className="constraint-list">
          <li>
            <strong>Demand:</strong> <code>sᵢ ≤ demandᵢ</code>
          </li>
          <li>
            <strong>Availability:</strong> <code>sᵢ ≤ vᵢ + hᵢ</code>
          </li>
          <li>
            <strong>Visibility:</strong> <code>sᵢ ≤ sell-throughᵢ × (vᵢ + hidden sales factor × hᵢ)</code>
          </li>
          <li>
            <strong>Total storage:</strong> <code>Σ spaceᵢ(vᵢ + hᵢ) ≤ storage capacity</code>
          </li>
          <li>
            <strong>Display:</strong> <code>Σ spaceᵢvᵢ ≤ display capacity</code>
          </li>
        </ul>
        <p>
          <strong>Assumptions:</strong> one period and one fixed delivery; known inputs; display space is included in
          total storage. The LP permits fractional units.
        </p>
        <p className="process-line">
          <strong>Process:</strong> Inputs → construct LP → solve with Simplex → round and report the plan.
        </p>
      </section>

      <section id="simplex" className="lab-card" aria-labelledby="lab-simplex-title">
        <h2 id="lab-simplex-title">Simplex step-through</h2>
        <p>
          Follow the illustrative example from the initial tableau to the optimum. This example is separate from the
          editable shop planner.
        </p>
        <SimplexDemo />
      </section>

      <section id="validation" className="lab-card" aria-labelledby="lab-validation-title">
        <h2 id="lab-validation-title">Validation and limitations</h2>
        <p>
          The test suite compares 120 random instances (seed 123) against SciPy HiGHS, checking optimal status and
          objective agreement with relative and absolute tolerance 10⁻⁶. It also checks delivery cost invariance and a
          hand-derived example. See <a href="https://github.com/scipy/scipy">SciPy</a> and the project’s{' '}
          <code>tests/test_core.py</code>.
        </p>
        <p>
          Separately, each successful report checks both plans for nonnegativity, demand, ordered quantity and visibility
          sales caps, and total and display capacities. The checks do not prove correctness for every input. The model
          assumes known inputs for one planning period; rounded quantities are not guaranteed to be the optimal integer
          solution.
        </p>
        {result ? (
          <p className="current-plan-note">
            <strong>Current plan:</strong> storage used {fmt(result.rounded.capacity.storage_used)} of{' '}
            {fmt(shop.storage_capacity)}; display used {fmt(result.rounded.capacity.display_used)} of{' '}
            {fmt(shop.display_capacity)}. Rounding gap: Rs {fmt(result.profit_gap)}.
          </p>
        ) : (
          <p className="current-plan-note">
            Run the planner on the shop side to inspect capacity use and the rounding gap for your inputs.
          </p>
        )}
      </section>
    </main>
  );
}
