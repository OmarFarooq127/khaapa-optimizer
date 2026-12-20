# Khaapa inventory optimization

A continuous, single-period inventory LP solved by a custom primal simplex tableau. Display capacity is included in total storage; delivery is always charged. Whole-unit plans are rounded down and are not necessarily integer optimal.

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

Use `--trace` to print pivots and `--dump-tableaus` to include tableaus in JSON. Scenario files are JSON objects with `shop` field overrides and `products` overrides keyed by product ID. Reports include continuous and rounded allocations, independent feasibility checks, capacity use, dual prices, and binding constraint row indices. Outputs are illustrative; replace the sample data with measured inputs. A negative RHS to the generic solver is outside its slack-basis domain and returns `INFEASIBLE`; it does not run phase I.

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

Open http://localhost:5173 for the shop planner, or http://localhost:5173/#model-lab for the LP model and Simplex step-through. Sample values are illustrative; replace them with your shop's data. The whole-unit plan is rounded down from the continuous optimum and is not an exact integer optimum.
