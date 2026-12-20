import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Product, Shop } from "../types";
import { productLabel, parseCSV, fmt, money } from "../lib/api";
import "./DailyPlanner.css";

type Row = {
  date: string;
  product_id: string;
  sold: number;
  stockout: boolean;
};
type Input = {
  as_of: string;
  history: Row[];
  stock: Record<string, number>;
  lead_time: number;
  incoming?: { arrival_day: number; packs: Record<string, number> };
};
type SnapshotDate = { date: string; title: string; description: string };
type Day = {
  day: number;
  shelf_packs: Record<string, number>;
  back_packs: Record<string, number>;
  shelf_open_packs?: Record<string, number>;
  items_before_sales: Record<string, number>;
};
type Plan = {
  value: number;
  revenue: number;
  purchase_cost: number;
  delivery_charge: number;
  order_day: number | null;
  arrival_day: number | null;
  purchase_packs: Record<string, number>;
  days: Day[];
};
export type DailyResult = {
  forecast: {
    dates: string[];
    history: {
      records: number;
      eligible_records: number;
      stockout_records: number;
      start_date: string;
      end_date: string;
    };
    products: {
      product_id: string;
      daily: number[];
      available_days: number;
      stockout_days: number;
      source: string;
    }[];
  };
  recommendation: Plan;
  no_order: Plan;
  options: {
    order_day: number;
    arrival_day: number;
    value: number;
    uplift: number;
  }[];
};
const key = "khaapa-daily-v1";
const today = () => new Date().toLocaleDateString("en-CA");
const blank = (): Input => ({
  as_of: today(),
  history: [],
  stock: {},
  lead_time: 1,
});
const dateOffset = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-CA");
};
const number = (v: string) => Math.max(0, Number(v) || 0);
const leadTimes = [1, 2, 3];
const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

async function requestPlan(input: Input, products: Product[], shop: Shop, signal: AbortSignal): Promise<DailyResult> {
  const productIds = new Set(products.map((product) => product.product_id));
  const forCatalog = (counts: Record<string, number>) =>
    Object.fromEntries(Object.entries(counts).filter(([id]) => productIds.has(id)));
  const response = await fetch("/api/stock/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      products,
      shop,
      ...input,
      stock: forCatalog(input.stock),
      incoming: input.incoming && {
        ...input.incoming,
        packs: forCatalog(input.incoming.packs),
      },
    }),
    signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || "Could not build the daily plan.");
  return data;
}

export default function DailyPlanner({
  products,
  shop,
  demoSession,
  onEditCatalog,
  onPlanChange,
}: {
  products: Product[];
  shop: Shop;
  demoSession: boolean;
  onEditCatalog: () => void;
  onPlanChange?: (result: DailyResult | null) => void;
}) {
  const [input, setInput] = useState<Input>(() => {
    try {
      return (
        (!demoSession && JSON.parse(localStorage.getItem(key) || "null")) ||
        blank()
      );
    } catch {
      return blank();
    }
  });
  const [result, setResult] = useState<DailyResult | null>(null);
  const [error, setError] = useState("");
  const [arrivalNotice, setArrivalNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(() =>
    demoSession && products.some((product) => product.product_id === "chocolatto")
      ? "chocolatto"
      : products[0]?.product_id || "",
  );
  const [query, setQuery] = useState("");
  const [demoLoading, setDemoLoading] = useState(false);
  const [initialized, setInitialized] = useState(
    () => !demoSession && !!localStorage.getItem(key),
  );
  const [dates, setDates] = useState<SnapshotDate[]>([]);
  const [datesError, setDatesError] = useState("");
  const [requestedDate, setRequestedDate] = useState("");
  const snapshotRequest = useRef<AbortController | null>(null);
  const timelineSection = useRef<HTMLElement>(null);
  async function loadDates() {
    setDatesError("");
    try {
      const response = await fetch("/api/stock/demo/dates");
      if (!response.ok) throw new Error();
      setDates(await response.json());
    } catch {
      setDatesError("Could not load the list of sample dates.");
    }
  }

  async function loadDemo(date = "") {
    snapshotRequest.current?.abort();
    const controller = new AbortController();
    snapshotRequest.current = controller;
    setRequestedDate(date);
    setDemoLoading(true);
    setError("");
    try {
      const query = date ? `?date=${encodeURIComponent(date)}` : "";
      const response = await fetch(`/api/stock/demo${query}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Could not load sample data.");
      const data: Input = await response.json();
      // Switch both the stock snapshot and its computed plan together.
      if (demoSession) setResult(await requestPlan(data, products, shop, controller.signal));
      setInput(data);
      setInitialized(true);
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "Could not load sample data.");
        if (!demoSession) setInitialized(true);
      }
    } finally {
      if (!controller.signal.aborted) setDemoLoading(false);
    }
  }
  useEffect(() => {
    if (demoSession || !localStorage.getItem(key)) void loadDemo();
    if (demoSession) void loadDates();
    return () => snapshotRequest.current?.abort();
  }, []);
  useEffect(() => {
    if (!demoSession && initialized)
      try {
        localStorage.setItem(key, JSON.stringify(input));
      } catch {
        /* private browsing */
      }
  }, [input, demoSession, initialized]);
  useEffect(() => {
    if (!products.some((p) => p.product_id === selected))
      setSelected(products[0]?.product_id || "");
  }, [products, selected]);
  useEffect(() => {
    if (!initialized || demoSession) return;
    const controller = new AbortController();
    setLoading(true);
    setResult(null);
    const timer = window.setTimeout(async () => {
      try {
        setResult(await requestPlan(input, products, shop, controller.signal));
        setError("");
      } catch (e) {
        if (!controller.signal.aborted) {
          setResult(null);
          setError(
            e instanceof Error ? e.message : "Could not build the daily plan.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [products, shop, input, initialized, demoSession]);
  useEffect(() => {
    onPlanChange?.(loading || demoLoading ? null : result);
  }, [loading, demoLoading, result, onPlanChange]);
  useLayoutEffect(() => {
    if (demoSession && result && !demoLoading && window.location.hash === "#sample-timeline") {
      timelineSection.current?.scrollIntoView({ behavior: "instant" });
    }
  }, [demoSession, result, demoLoading]);
  async function importHistory(file?: File) {
    if (!file) return;
    try {
      const lines = parseCSV((await file.text()).replace(/^\uFEFF/, ""));
      const headers = lines.shift()?.map((s) => s.trim().toLowerCase()) || [];
      const indexes = ["date", "product_id", "sold", "stockout"].map((h) =>
        headers.indexOf(h),
      );
      if (indexes.some((i) => i < 0))
        throw new Error(
          "CSV needs date, product_id, sold and stockout columns.",
        );
      const rows = lines
        .filter((line) => line.some(Boolean))
        .map((line) => {
          const cells = line.map((s) => s.trim());
          const [date, product_id, sold, stockout] = indexes.map(
            (i) => cells[i],
          );
          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !product_id ||
            !/^\d+$/.test(sold) ||
            Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ||
            new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date ||
            !["true", "false", "1", "0"].includes(stockout.toLowerCase())
          )
            throw new Error(
              "Check dates, quantities and stockout values in your CSV.",
            );
          return {
            date,
            product_id,
            sold: Number(sold),
            stockout: ["true", "1"].includes(stockout.toLowerCase()),
          };
        });
      setInput((v) => ({ ...v, history: rows }));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read CSV.");
    }
  }
  const snapshotNav = (label: string) => {
    const index = dates.findIndex((day) => day.date === input.as_of);
    const previous = dates[index - 1];
    const next = index >= 0 ? dates[index + 1] : undefined;
    return (
      <div className="daily-snapshot-nav">
        <label>
          {label}
          <select value={index >= 0 ? input.as_of : ""} disabled={demoLoading || !dates.length} onChange={(e) => void loadDemo(e.target.value)}>
            {index < 0 && <option value="" disabled>Choose a sample date</option>}
            {dates.map((day) => (
              <option key={day.date} value={day.date}>
                {shortDate.format(new Date(day.date))} · {day.title}
              </option>
            ))}
          </select>
        </label>
        <button className="daily-button" type="button" disabled={demoLoading || !previous} onClick={() => previous && void loadDemo(previous.date)}>Previous date</button>
        <button className="daily-button" type="button" disabled={demoLoading || !next} onClick={() => next && void loadDemo(next.date)}>Next date</button>
        <p role="status">{demoLoading ? "Loading and recalculating the sample…" : dates[index]?.description}</p>
        {datesError && <p role="alert">{datesError}{" "}<button className="daily-link" type="button" onClick={loadDates}>Retry</button></p>}
        {error && !demoLoading && <p role="alert">{error}{" "}<button className="daily-link" type="button" onClick={() => void loadDemo(requestedDate)}>Retry sample data</button></p>}
      </div>
    );
  };
  const forecast = result?.forecast.products.find(
    (p) => p.product_id === selected,
  );
  const plan = result?.recommendation;
  const orderToday = result?.options.find((option) => option.order_day === 0);
  const arrivalDate =
    plan?.arrival_day != null ? result?.forecast.dates[plan.arrival_day] ?? "—" : "—";
  const openingExample = products.find((product) => product.product_id === "chocolatto");
  const openingItems = input.stock.chocolatto ?? 0;
  const itemsPerBox = openingExample?.pack_size || 1;
  const openingBoxes = Math.ceil(openingItems / itemsPerBox);
  const incomingBoxes = Object.values(input.incoming?.packs ?? {}).reduce(
    (sum, packs) => sum + packs,
    0,
  );
  const incomingProductIds = Object.keys(input.incoming?.packs ?? {})
    .filter((id) => (input.incoming?.packs[id] ?? 0) > 0);
  const incomingChocolatto = input.incoming?.packs.chocolatto;

  function updateLeadTime(days: number) {
    setInput((current) => ({ ...current, lead_time: days }));
  }
  const stockGaps =
    plan?.arrival_day == null
      ? []
      : products
          .map((p) => {
            const forecastProduct = result?.forecast.products.find(
              (f) => f.product_id === p.product_id,
            );
            const gap = plan.days
              .slice(0, plan.arrival_day!)
              .reduce(
                (sum, day, i) =>
                  sum +
                  Math.max(
                    0,
                    (forecastProduct?.daily[i] || 0) -
                      (day.items_before_sales[p.product_id] || 0),
                  ),
                0,
              );
            return { product: p, gap };
          })
          .filter((item) => item.gap > 0)
          .sort((a, b) => b.gap - a.gap);
  const purchases = products.filter(
    (p) => (plan?.purchase_packs[p.product_id] || 0) > 0,
  );
  const current = result?.no_order.days[0];
  const arrival =
    plan?.arrival_day != null ? plan.days[plan.arrival_day] : undefined;
  const visible = products.filter((p) =>
    productLabel(p.product_id).toLowerCase().includes(query.toLowerCase()),
  );
  const placement = (day?: Day) =>
    day && (
      <div className="daily-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>On shelf</th>
              <th>In back</th>
              <th>Shelf space</th>
              <th>Back space</th>
            </tr>
          </thead>
          <tbody>
            {products
              .filter(
                (p) =>
                  (day.shelf_packs[p.product_id] || 0) +
                    (day.back_packs[p.product_id] || 0) >
                  0,
              )
              .map((p) => (
                <tr key={p.product_id}>
                  <td>{productLabel(p.product_id)}</td>
                  <td>
                    {day.shelf_packs[p.product_id] || 0} boxes
                    {day.shelf_open_packs?.[p.product_id]
                      ? ` (${day.shelf_open_packs[p.product_id]} open)`
                      : ""}
                  </td>
                  <td>{day.back_packs[p.product_id] || 0} boxes</td>
                  <td>{fmt((day.shelf_packs[p.product_id] || 0) * p.space)}</td>
                  <td>{fmt((day.back_packs[p.product_id] || 0) * p.space)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    );
  const shelfSpace = current
    ? products.reduce(
        (sum, p) => sum + (current.shelf_packs[p.product_id] || 0) * p.space,
        0,
      )
    : 0;
  const backSpace = current
    ? products.reduce(
        (sum, p) => sum + (current.back_packs[p.product_id] || 0) * p.space,
        0,
      )
    : 0;
  return (
    <main className={`daily-page${demoSession ? " daily-page-demo" : ""}`}>
      {!demoSession && <div className="daily-intro">
        <div>
          <h1>Plan your shop today</h1>
          <p className="daily-status">
            {input.history.length
              ? "Your current planning data"
              : "Add sales history to get started"}
          </p>
          <p>
            Sample values are illustrative. Use recent sales and the stock you
            have to decide when to order, what to buy, and where to put it.
          </p>
        </div>
        <button
          className="daily-button secondary"
          onClick={() => void loadDemo(requestedDate)}
          disabled={demoLoading}
        >
          {demoLoading ? "Loading…" : "Load sample data"}
        </button>
      </div>}
      {!demoSession && plan && result && (
        <section className="daily-decision" aria-label="Today's decision">
          <strong>
            {plan.order_day == null
              ? "No new order"
              : plan.order_day === 0
                ? "Order now"
                : "Wait"}
          </strong>
          <p>
            {plan.order_day == null
              ? "No new order is recommended in this seven-day window."
              : `Order ${dateOffset(input.as_of, plan.order_day)} · arrive ${arrivalDate}`}
          </p>
          {plan.order_day != null && plan.order_day > 0 && orderToday && (
            <p>
              Projected value is {money(plan.value - orderToday.value)} higher
              than ordering today; no new order: {money(result.no_order.value)}.
            </p>
          )}
          {stockGaps.length > 0 && (
            <p>
              {stockGaps.length}{" "}
              {stockGaps.length === 1 ? "product could" : "products could"} run
              short before delivery. <a href="#timing">See timing details</a>
            </p>
          )}
          <p>
            Today: set up the shelf using stock on hand.{" "}
            <a href="#place">What to place today</a> ·{" "}
            <a href="#buy">What to buy</a>
          </p>
        </section>
      )}
      {!demoSession && <nav className="daily-jumps" aria-label="Daily plan sections">
        <a href="#daily-inputs">Your inputs</a>
        <a href="#forecast">Forecast</a>
        <a href="#timing">When to order</a>
        <a href="#buy">What to buy</a>
        <a href="#place">What to place today</a>
      </nav>}
      {error && !demoSession && (
        <p className="daily-error" role="alert">
          {error}
        </p>
      )}
      {loading && !demoSession && <p role="status">Updating your plan…</p>}
      <section id="daily-inputs" className="daily-section">
        <h2>Your inputs</h2>
        {demoSession && snapshotNav("Shop snapshot")}
        {demoSession && (demoLoading && !initialized ? (
          <p role="status">Loading the sample shop…</p>
        ) : input.history.length > 0 && (
          <dl className="daily-snapshot" aria-label="Starting shop snapshot">
            <div>
              <dt>Sales history</dt>
              <dd>{fmt(input.history.length)} records across {products.length} products</dd>
              <dd className="daily-muted">Sample sales include stockout flags.</dd>
            </div>
            {openingExample && (
              <div>
                <dt>Chocolatto on hand</dt>
                <dd>{openingItems} items in {openingBoxes} boxes</dd>
                <dd className="daily-muted">
                  {itemsPerBox} items per full box · {fmt(openingBoxes * openingExample.space)} space units
                  {openingItems % itemsPerBox > 0 ? " · one open box" : ""}
                </dd>
              </div>
            )}
            <div>
              <dt>Confirmed receipt</dt>
              <dd>{input.incoming && incomingBoxes > 0
                ? `${incomingBoxes} boxes on ${dateOffset(input.as_of, input.incoming.arrival_day)}`
                : "No boxes scheduled"}</dd>
              {incomingChocolatto ? (
                <dd className="daily-muted">Includes {incomingChocolatto} Chocolatto boxes.</dd>
              ) : incomingProductIds.length > 0 && (
                <dd className="daily-muted">{incomingProductIds.map(productLabel).join(", ")}</dd>
              )}
            </div>
          </dl>
        ))}
        {!demoSession && <><p>
          Enter opening stock in individual items, before any confirmed arrival
          due today. Product prices, box sizes and shop capacity are in the{" "}
          <button className="daily-link" onClick={onEditCatalog}>
            weekly sandbox
          </button>
          .
        </p>
        {arrivalNotice && <p role="status">{arrivalNotice}</p>}
        <div className="daily-controls">
          <label>
            Planning date
            <input
              type="date"
              value={input.as_of}
              onChange={(e) => {
                const nextDate = e.target.value;
                if (!nextDate) return;
                let incoming = input.incoming;
                if (incoming) {
                  const arrivalDate = dateOffset(
                    input.as_of,
                    incoming.arrival_day,
                  );
                  const offset = Math.round(
                    (Date.parse(`${arrivalDate}T00:00:00Z`) -
                      Date.parse(`${nextDate}T00:00:00Z`)) /
                      86400000,
                  );
                  if (offset < 0 || offset > 6) {
                    incoming = undefined;
                    setArrivalNotice(
                      `The confirmed arrival on ${arrivalDate} is outside the new seven-day window and was cleared.`,
                    );
                  } else {
                    incoming = { ...incoming, arrival_day: offset };
                    setArrivalNotice("");
                  }
                }
                setInput((v) => ({ ...v, as_of: nextDate, incoming }));
              }}
            />
          </label>
          <label>
            Supplier lead time
            <select
              value={input.lead_time}
              onChange={(e) => updateLeadTime(Number(e.target.value))}
            >
              {leadTimes.map((days) => <option key={days} value={days}>{days} {days === 1 ? "day" : "days"}</option>)}
            </select>
          </label>
          <label>
            Sales history CSV
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void importHistory(e.target.files?.[0])}
            />
          </label>
        </div>
        <p className="daily-muted">
          {input.incoming
            ? `Confirmed arrival on ${dateOffset(input.as_of, input.incoming.arrival_day)} · ${Object.values(input.incoming.packs).reduce((a, b) => a + b, 0)} boxes. `
            : "No confirmed arrival. "}
          CSV columns: date, product_id, sold, stockout.{" "}
          {input.history.length.toLocaleString()} records loaded.
        </p>
        <details>
          <summary>Edit opening stock and confirmed arrival</summary>
          <div className="daily-controls">
            <label>
              Find a product
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products"
              />
            </label>
            <label>
              Confirmed arrival
              <select
                value={input.incoming ? input.incoming.arrival_day : ""}
                onChange={(e) =>
                  setInput((v) => ({
                    ...v,
                    incoming:
                      e.target.value === ""
                        ? undefined
                        : {
                            arrival_day: Number(e.target.value),
                            packs: v.incoming?.packs || {},
                          },
                  }))
                }
              >
                <option value="">None</option>
                {Array.from({ length: 7 }, (_, i) => (
                  <option value={i} key={i}>
                    {dateOffset(input.as_of, i)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="daily-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Opening stock · items</th>
                  {input.incoming && <th>Arrival · boxes</th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.product_id}>
                    <td>{productLabel(p.product_id)}</td>
                    <td>
                      <input
                        aria-label={`${productLabel(p.product_id)} opening stock`}
                        type="number"
                        min="0"
                        step="1"
                        value={input.stock[p.product_id] || 0}
                        onChange={(e) =>
                          setInput((v) => ({
                            ...v,
                            stock: {
                              ...v.stock,
                              [p.product_id]: number(e.target.value),
                            },
                          }))
                        }
                      />
                    </td>
                    {input.incoming && (
                      <td>
                        <input
                          aria-label={`${productLabel(p.product_id)} arrival boxes`}
                          type="number"
                          min="0"
                          step="1"
                          value={input.incoming.packs[p.product_id] || 0}
                          onChange={(e) =>
                            setInput((v) => ({
                              ...v,
                              incoming: v.incoming && {
                                ...v.incoming,
                                packs: {
                                  ...v.incoming.packs,
                                  [p.product_id]: number(e.target.value),
                                },
                              },
                            }))
                          }
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details></>}
        {demoSession && initialized && <p>Supplier lead time: {input.lead_time} {input.lead_time === 1 ? "day" : "days"}</p>}
      </section>
      <section id="forecast" className="daily-section">
        <h2>Forecast</h2>
        <p>
          Expected sales for the next seven days, based on available sales
          records. Stockout days are excluded so empty shelves do not look like
          low demand.
        </p>
        <label className="daily-select">
          Product
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.product_id} value={p.product_id}>
                {productLabel(p.product_id)}
              </option>
            ))}
          </select>
        </label>
        {forecast && result && (
          <>
            <div className="daily-forecast">
              {result.forecast.dates.map((date, i) => (
                <div key={date}>
                  <span>{date}</span>
                  <strong>
                    {forecast.source === "unavailable"
                      ? "—"
                      : fmt(forecast.daily[i])}
                  </strong>
                  <small>items</small>
                </div>
              ))}
            </div>
            <p className="daily-muted">
              {forecast.available_days} available-day records used ·{" "}
              {forecast.stockout_days} stockout days excluded ·{" "}
              {forecast.source === "weekday"
                ? "Matched by weekday"
                : forecast.source === "overall"
                  ? "Overall average used where weekday history is sparse"
                  : "No usable history; forecast unavailable"}
              . History: {result.forecast.history.start_date || "—"} to{" "}
              {result.forecast.history.end_date || "—"}.
            </p>
          </>
        )}
      </section>
      <section id="timing" className="daily-section">
        <h2>When to order</h2>
        {plan && result && (
          <div className={`daily-decision${loading ? " daily-recalculating" : ""}`} aria-busy={loading}>
            <strong>
              {plan.order_day == null
                ? "No new order"
                : plan.order_day === 0
                  ? "Order now"
                  : "Wait"}
            </strong>
            <p>
              {plan.order_day == null
                ? "The plan does not recommend a new order in this window."
                : `Order on ${result.forecast.dates[plan.order_day]} · Expected arrival ${arrivalDate}`}
            </p>
            <p>
              Projected sales {money(plan.revenue)} less purchases{" "}
              {money(plan.purchase_cost)} and delivery{" "}
              {money(plan.delivery_charge)} = {money(plan.value)}; no order:{" "}
              {money(result.no_order.value)}.
            </p>
            {stockGaps.length > 0 && (
              <details>
                <summary>Stock that could run short before delivery</summary>
                <p>
                  The five largest gaps are shown. This compares forecast demand
                  with expected stock; display and sales limits can add further
                  gaps.
                </p>
                <ul>
                  {stockGaps.slice(0, 5).map(({ product, gap }) => (
                    <li key={product.product_id}>
                      {productLabel(product.product_id)}: {fmt(gap)} more items
                      forecast than on hand
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {result.options?.length > 0 && (
              <details open={demoSession || undefined}>
                <summary>Compare order dates</summary>
                <ul>
                  {result.options.map((option) => (
                    <li key={option.order_day}>
                      Order {result.forecast.dates[option.order_day]} · arrive{" "}
                      {result.forecast.dates[option.arrival_day]} · value{" "}
                      {money(option.value)} · change from no order{" "}
                      {money(option.uplift)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </section>
      <section id="buy" className="daily-section">
        <h2>What to buy</h2>
        <p>Whole boxes for the recommended order.</p>
        {plan &&
          (purchases.length ? (
            <div className="daily-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Boxes</th>
                    <th>Items</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((p) => (
                    <tr key={p.product_id}>
                      <td>{productLabel(p.product_id)}</td>
                      <td>{plan.purchase_packs[p.product_id]}</td>
                      <td>
                        {plan.purchase_packs[p.product_id] * (p.pack_size || 1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No boxes to buy in this plan.</p>
          ))}
      </section>
      <section id="place" className="daily-section">
        <h2>What to place today</h2>
        <p>
          Use today’s available stock for the shelf and back room. An open box
          occupies one box footprint; individual items are counted inside it.
          Space uses your catalog settings.
        </p>
        <p>
          Shelf: {fmt(shelfSpace)} / {fmt(shop.display_capacity)} space · Back:{" "}
          {fmt(backSpace)} space · Total: {fmt(shelfSpace + backSpace)} /{" "}
          {fmt(shop.storage_capacity)} space
        </p>
        {placement(current)}
        {arrival && (
          <details>
            <summary>
              Placement after the recommended arrival ·{" "}
              {arrivalDate}
            </summary>
            <p>
              Shelf:{" "}
              {fmt(
                products.reduce(
                  (sum, p) =>
                    sum + (arrival.shelf_packs[p.product_id] || 0) * p.space,
                  0,
                ),
              )}{" "}
              · Back:{" "}
              {fmt(
                products.reduce(
                  (sum, p) =>
                    sum + (arrival.back_packs[p.product_id] || 0) * p.space,
                  0,
                ),
              )}{" "}
              · Total:{" "}
              {fmt(
                products.reduce(
                  (sum, p) =>
                    sum +
                    ((arrival.shelf_packs[p.product_id] || 0) +
                      (arrival.back_packs[p.product_id] || 0)) *
                      p.space,
                  0,
                ),
              )}{" "}
              space
            </p>
            {placement(arrival)}
          </details>
        )}
      </section>
      {demoSession && (
        <section id="sample-timeline" className="daily-section" ref={timelineSection}>
          <h2>Shop timeline</h2>
          <p>Step from the opening plan to delivery day, then see what is left after the weekend.</p>
          {snapshotNav("Timeline snapshot")}
          {plan && result && (
            <dl className="daily-snapshot" aria-label={`Plan for ${input.as_of}`} aria-busy={demoLoading}>
              <div>
                <dt>At opening · {input.as_of}</dt>
                <dd>{fmt(Object.values(input.stock).reduce((sum, items) => sum + items, 0))} items before receipts</dd>
                <dd className="daily-muted">{incomingBoxes ? `${fmt(incomingBoxes)} boxes already booked` : "No shipment already booked"}</dd>
              </div>
              <div>
                <dt>Next order</dt>
                <dd>{plan.order_day == null ? "No new order" : `Order ${result.forecast.dates[plan.order_day]} · arrive ${arrivalDate}`}</dd>
                <dd className="daily-muted">{fmt(Object.values(plan.purchase_packs).reduce((sum, packs) => sum + packs, 0))} boxes · {money(plan.value)} projected value</dd>
              </div>
              <div>
                <dt>Placement today</dt>
                <dd>{fmt(shelfSpace)} shelf · {fmt(backSpace)} back room</dd>
                <dd className="daily-muted">Space units after any delivery due today</dd>
              </div>
            </dl>
          )}
        </section>
      )}
    </main>
  );
}
