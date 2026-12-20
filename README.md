# Khaapa inventory optimization

Khaapa's daily planner forecasts sales from history, recommends when and what to reorder, and makes a shelf plan for stock already in the shop. It uses a seven-day timing DP and a custom Simplex solver for the buying and shelf LPs. Display space counts toward total storage, and a new delivery incurs one shared fee.

Create a virtual environment and install the package on Python 3.11 or newer:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -e '.[test]'
```

Run:

```sh
.venv/bin/khaapa validate --products data/products.csv --shop data/shop.json
.venv/bin/khaapa solve --products data/products.csv --shop data/shop.json --out results
.venv/bin/khaapa scenario --base data --scenarios scenarios --out results/scenarios
.venv/bin/pytest
```

Use `--trace` to print pivots and `--dump-tableaus` to include tableaus for the continuous solve in JSON. Scenario files are JSON objects with `shop` field overrides and `products` overrides keyed by product ID. Reports include the continuous and recommended allocations, capacity use, and the shadow prices of the continuous model. Sample inputs are illustrative.

## Weekly sandbox and products ordered by the box

Set **Items per box** in the product editor or include an optional `pack_size` column in the products CSV. Enter `space` as the footprint of one full box. Cost, selling price, demand, and sell-through still describe individual items. A juice box sold individually has `pack_size=1` and takes `space=2` in the boxed example. A Chocolatto carton with nine items and a footprint of ten has `pack_size=9` and `space=10`.

```sh
.venv/bin/khaapa solve --products data/products-boxed.csv --shop data/shop.json --out results/boxed
```

When any product has multiple items per box, branch and bound uses Simplex to find an order in whole packs. Each ordered pack goes entirely on display or into hidden storage. Expected sales can be fractional. The report compares the feasible order against the continuous upper bound and identifies whether the search proved optimality. When all products are sold and stocked individually, the planner uses its original continuous solve and whole-unit rounding.

## Web planning desk

The web app uses the same custom solver as the CLI. Install dependencies once from the project root:

```bash
.venv/bin/python -m pip install -e .
npm --prefix web ci
```

Start the API and web app in separate terminals:

```bash
.venv/bin/uvicorn khaapa.api:app --port 8000
```

```bash
npm --prefix web run dev -- --strictPort
```

Open [the isolated demo](http://localhost:5173/?demo=1) to use three preloaded dates for the same sample shop. Each date loads opening stock, 2,016 synthetic sales records from the preceding 12 weeks, and any booked delivery. The demo session leaves the browser's saved plan intact.

### Five-minute live demo

Before presenting, open the demo and choose **Start with your inputs**. Check that **Shop snapshot** opens on Dec 21 and shows 2,016 sales records. Use **Reset demo** to return to the opening screen. The route below uses date choices and navigation only.

| Time | On screen | What to show |
|---|---|---|
| 0:00–0:30 | Demo introduction | The Weekly sandbox began with an empty shop and a supplied weekly demand estimate. The live case begins with stock, sales records, and an order already on the way. The sandbox link is available for questions. |
| 0:30–1:10 | **Your inputs** → **Forecast** | Point to 11 Chocolatto items in two cartons, one open, and the confirmed Dec 22 delivery. Chocolatto is selected in **Forecast**. Point to the Monday estimate of 19 and Sunday estimate of 26 from past days in stock. |
| 1:10–2:00 | **When to order** | The model recommends ordering Dec 23 for Dec 25, worth Rs 51,522 after new spending. Point to Rs 47,965 for ordering today and Rs 35,895 for skipping. Open the stock gap details to show the risk before Friday. |
| 2:00–3:00 | **What to buy** → **What to place today** | Find seven Chocolatto cartons, or 63 items against 67 forecast. An eighth costs Rs 207 and could add up to Rs 160 of sales. Then show the shelf plan for stock already available, with 536 space units on display and 662.5 in back. |
| 3:00–4:20 | **Shop timeline** | Keep the December 21 view long enough to see the order and shelf summary. Click **Next date** for Dec 25. The 402 boxes are now a booked receipt due today, and placement accounts for them. Click **Next date** again for Dec 28. Weekend sales have drawn opening stock down to 10 items and the planner recommends ordering that day. No later order was booked in this sample. |
| 4:20–5:00 | **Model lab** → **Simplex** | The order-date comparisons follow the selected snapshot. Use **Next** twice in Simplex to reach the final tableau and show its Rs 30 objective before the example’s delivery charge. |

Use **Next step**, **Previous step**, or the named stage buttons to navigate. **Next date** advances the sample shop across checkpoints. **Reset demo** returns to Dec 21. The preloaded Dec 25 delivery is based on the opening plan and is part of the sample history. Recommendations during the demo do not book supplier orders.

In the regular [daily planner](http://localhost:5173), set a planning date, enter opening stock in items and any confirmed delivery in packs, and upload your history. CSV columns are `date,product_id,sold,stockout`. Dates use `YYYY-MM-DD`, sales are nonnegative whole items, and `stockout` accepts `true`/`false` or `1`/`0`. Match product IDs to the catalog, and include zero-sale days when a product was available. Edit prices, pack sizes, and shop capacity in **Weekly sandbox**.

The [DAA presentation](presentation/Khaapa-DAA-Presentation.pptx) follows the same daily workflow. See [constraints.md](constraints.md) for the notation, explanation of each rule, and implementation details.
