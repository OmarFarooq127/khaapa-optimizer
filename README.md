# Khaapa inventory optimization

The planner uses a custom Simplex solver to optimize profit for one period. Display space counts toward total storage, and delivery is charged once per period.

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

## Products ordered by the box

Set **Items per box** in the product editor or include an optional `pack_size` column in the products CSV. Enter `space` as the footprint of one full box. Cost, selling price, demand, and sell-through still describe individual items. A juice box sold individually has `pack_size=1` and takes `space=2` in the boxed example. A Chocolatto carton with nine items and a footprint of ten has `pack_size=9` and `space=10`.

```sh
.venv/bin/khaapa solve --products data/products-boxed.csv --shop data/shop.json --out results/boxed
```

When any product has multiple items per box, branch and bound uses Simplex to find an order in whole packs. Each ordered pack goes entirely on display or into hidden storage. Expected sales can be fractional. The report compares the feasible order against the continuous upper bound and identifies whether the search proved optimality. When all products are sold and stocked individually, the planner uses its original continuous solve and whole-unit rounding.

## Web planning desk

The web app uses the same custom solver as the CLI. In two terminals:

```bash
.venv/bin/python -m pip install -e .
.venv/bin/uvicorn khaapa.api:app --reload
```

```bash
cd web
npm install
npm run dev
```

Open [the isolated demo](http://localhost:5173/?demo=1) to load all 24 catalog products without overwriting a plan saved in the browser. The product names and catalog images are from the app. Costs, demand, pack sizes, space and sales rates are illustrative.

1. **Set shop inputs.** Start with the defaults. Point to 538 display space units, 1,308 total space units, and a full Chocolatto carton of 9 items that occupies 10 space units.
2. **Read the order ticket.** The best plan selects 12 products, uses 538 space units on display and 770 in the back, and has expected profit of Rs 12,190. The pick list shows what to place where.
3. **Compare scenarios.** Run the comparison and show C. Total capacity rises to 1,574 while display stays at 538. Hidden space used rises to 1,036 and expected profit reaches Rs 13,444.

For the DAA explanation, open **Model lab**. Step through the two Simplex pivots, then show the pack example. The LP allows 2.5 packs, but only two fit. The search proves the two-pack plan is optimal. The [presentation](presentation/Khaapa-DAA-Presentation.pptx) uses the same examples and includes the first tableau and a knapsack reduction in its appendix. See [constraints.md](constraints.md) for the notation and implementation map.

Open http://localhost:5173 for the regular shop planner. To try a smaller boxed example, import `data/products-boxed.csv` with the original shop settings in `data/shop.json`.
