# NUST Khaapa — Inventory Optimization: Development Specification

| | |
|---|---|
| **Project** | Profit maximization for a small retail shop via Linear Programming |
| **Core method** | Simplex algorithm (custom implementation) |
| **Doc status** | Draft v1.0 — ready for implementation |
| **Scope** | Single planning period, continuous quantities |

---

## 1. Purpose and Scope

### 1.1 Problem
NUST Khaapa sells snacks, biscuits and drinks. For one planning period the shop must decide, per product, **how many units to order** and **how to split them between visible display space and non-visible storage**, given limited space, bounded demand, and a fixed delivery charge.

### 1.2 Goal
Build a tool that reads product and shop data, formulates an LP, solves it with a self-written Simplex solver, and reports the optimal order, allocation, expected sales and profit.

### 1.3 In scope
- Multiple products, one planning period, one delivery.
- Visible vs. non-visible allocation using a linear sales-rate model.
- Custom Simplex solver (no solver library in the production path).
- CSV/JSON input, console + JSON/CSV output.
- Scenario runner and basic sensitivity output (shadow prices).
- Rounding of the continuous solution to whole units, with a feasibility check.

### 1.4 Out of scope (v1)
Demand forecasting, multi-period replenishment, optional/multiple deliveries (needs binary variables → MILP), spoilage/theft/price changes, exact integer optimization, GUI.

---

## 2. Modelling Assumptions

| # | Assumption |
|---|---|
| A1 | Planning period is fixed; costs, prices and demand are known and constant. |
| A2 | Demand $d_i$ is a known upper bound on units sold. |
| A3 | Sales from stocked units are linear: a unit placed on display yields $a_i$ expected sales; a unit in storage yields $\rho \cdot a_i$, where **$\rho$ is a global config parameter, default $1/3$**. |
| A4 | Every ordered unit is placed in display or storage; unsold units still cost money. |
| A5 | One delivery per period; delivery charge $F$ is a constant. |
| A6 | Quantities are continuous inside the LP. Whole-unit results come from post-processing (§7). |
| A7 | Total storage capacity $L$ **includes** the display area (display is a subset of the total). Valid input therefore requires $V \le L$. |

**Interpretation of $a_i$:** expected units sold per unit stocked in display over the period (a sell-through rate). Values above 1 are allowed; $s_i \le x_i$ and $s_i \le d_i$ keep the model sensible.

---

## 3. Mathematical Model

### 3.1 Notation

| Symbol | Type | Meaning |
|---|---|---|
| $i = 1..n$ | index | Product |
| $c_i$ | input | Purchase cost per unit |
| $r_i$ | input | Selling price per unit |
| $d_i$ | input | Max demand in period |
| $l_i$ | input | Space per unit |
| $a_i$ | input | Visible sell-through rate |
| $F$ | input | Fixed delivery charge |
| $L$ | input | Total storage capacity (includes display) |
| $V$ | input | Display capacity |
| $\rho$ | config | Non-visible sales factor (default $1/3$) |
| $v_i, h_i$ | variable | Units on display / in hidden storage |
| $s_i$ | variable | Expected units sold |
| $x_i$ | derived | Units ordered, $x_i = v_i + h_i$ |

### 3.2 Reduced formulation (used by the solver)
The original draft carried $x_i$ as a variable tied by an equality. Substituting $x_i = v_i + h_i$ removes $n$ variables and all equality rows, so **every constraint is of the form $\le$ with a non-negative right-hand side**.

**Variables:** $z = [\,s_1..s_n,\; v_1..v_n,\; h_1..h_n\,] \ge 0$ (size $3n$)

**Objective** (LP part; delivery charge applied afterwards):

$$\max\; Z' = \sum_i r_i s_i \;-\; \sum_i c_i (v_i + h_i), \qquad Z = Z' - F$$

**Constraints**

| ID | Constraint | Rows | Meaning |
|---|---|---|---|
| C1 | $s_i \le d_i$ | $n$ | Demand cap |
| C2 | $s_i - v_i - h_i \le 0$ | $n$ | Cannot sell more than ordered |
| C3 | $s_i - a_i v_i - \rho a_i h_i \le 0$ | $n$ | Visibility-limited sales |
| C4 | $\sum_i l_i (v_i + h_i) \le L$ | 1 | Total space |
| C5 | $\sum_i l_i v_i \le V$ | 1 | Display space |

Total: $m = 3n + 2$ rows, $3n$ structural columns, $m$ slack columns.

### 3.3 Why this simplifies the solver
- All $b \ge 0$ → the **slack basis is an initial basic feasible solution**. No Phase I / artificial variables.
- Origin is always feasible → the model is **never infeasible for valid input**.
- $s_i \le d_i$ and the space rows bound every variable (given $l_i > 0$) → **never unbounded for valid input**. The solver must still detect both statuses defensively (guards against bad input or bugs).
- C2 and C3 have $b = 0$ → the problem is **degenerate**; the pivoting rule must prevent cycling (§5.3).

### 3.4 Delivery charge
$F$ is constant, so it shifts reported profit but not the optimal allocation. Scenario F must therefore show **identical allocation, profit shifted by $\Delta F$**. This is a test, not a bug.

> Optional extension: if $F$ is incurred only when something is ordered, the model needs a binary variable (MILP). Not in v1.

---

## 4. Inputs

### 4.1 Product file — `products.csv`

| Column | Type | Constraint |
|---|---|---|
| `product_id` | string | unique, non-empty |
| `cost` | float | $\ge 0$ |
| `price` | float | $\ge 0$ |
| `demand` | float | $\ge 0$ |
| `space` | float | $> 0$ |
| `visible_rate` | float | $\ge 0$ |

### 4.2 Shop config — `shop.json`

```json
{
  "storage_capacity": 500.0,
  "display_capacity": 120.0,
  "delivery_charge": 800.0,
  "visibility_ratio": 0.3333333333,
  "planning_period": "week"
}
```

### 4.3 Validation (fail fast, exit code 2)
- Missing/non-numeric fields, negative values, duplicate IDs, empty product list.
- `space <= 0` for any product (would make a variable unbounded).
- `display_capacity > storage_capacity`.
- `visibility_ratio` outside $[0, 1]$.
- Warn (not fail) if `price < cost`: the solver will order zero of that product.

---

## 5. Simplex Solver Requirements

### 5.1 Interface
```python
solve(c, A, b, *, tol=1e-9, max_iter=10_000) -> SimplexResult
```
Solves $\max\, c^\top z$ s.t. $Az \le b,\; z \ge 0,\; b \ge 0$. The solver is generic and knows nothing about inventory; the model builder (§6) produces $c, A, b$.

`SimplexResult` fields: `status` (`OPTIMAL | UNBOUNDED | INFEASIBLE | ITERATION_LIMIT`), `objective`, `z`, `slack`, `duals`, `iterations`, `basis`, optional `trace`.

### 5.2 Algorithm (tableau form)
1. Build tableau $[A \mid I \mid b]$ with objective row $[-c \mid 0 \mid 0]$.
2. **Entering variable:** most negative reduced cost (Dantzig).
3. **Leaving variable:** minimum-ratio test over rows with pivot element $> tol$. No such row → `UNBOUNDED`.
4. Pivot (row normalization + elimination).
5. Stop when no reduced cost is $< -tol$ → `OPTIMAL`.
6. Extract $z$ from the basis, objective from the corner cell, **duals from the slack columns of the objective row**.

### 5.3 Degeneracy / anti-cycling
Because C2 and C3 have zero RHS, ties in the ratio test are expected. Switch to **Bland's rule** (lowest index enters and leaves) after $k$ consecutive degenerate pivots (default $k = 20$), or use it throughout in a "safe mode" flag.

### 5.4 Numerics
- Single tolerance `tol = 1e-9`; values with $|x| < tol$ snap to 0 after solve.
- `float64` by default; optional `fractions.Fraction` mode for small exact test cases.
- Iteration cap raises `ITERATION_LIMIT` rather than looping.

### 5.5 Trace output (for report / demo)
With `--trace`, log per iteration: entering var, leaving var, pivot value, objective. With `--dump-tableaus`, write the full tableau at each step (intended for small $n$).

---

## 6. System Design

### 6.1 Suggested layout
```
khaapa/
├── pyproject.toml
├── src/khaapa/
│   ├── io.py          # CSV/JSON loading + validation
│   ├── model.py       # builds c, A, b from inputs; maps z back to products
│   ├── simplex.py     # generic LP solver (§5)
│   ├── postprocess.py # whole-unit rounding, feasibility check, profit accounting
│   ├── report.py      # console tables, JSON/CSV export
│   ├── scenarios.py   # scenario definitions and batch runner
│   └── cli.py
├── data/              # sample products.csv, shop.json
├── scenarios/         # scenario definition files
└── tests/
```

### 6.2 Stack
Python 3.11+, `numpy` for the tableau. `scipy.optimize.linprog` (HiGHS) is a **test-only dependency** used as a reference oracle; `pytest` for tests; `matplotlib` for report charts.

### 6.3 Data flow
```
products.csv + shop.json → validate → build LP → simplex → map to products
  → whole-unit rounding → feasibility check → profit accounting → report
```

### 6.4 CLI
```
khaapa solve    --products data/products.csv --shop data/shop.json [--trace] [--out results/]
khaapa scenario --base data/ --scenarios scenarios/ --out results/
khaapa validate --products data/products.csv --shop data/shop.json
```
Exit codes: `0` optimal, `1` solver non-optimal status, `2` invalid input.

---

## 7. Post-Processing

### 7.1 Whole-unit handling
The LP returns fractional quantities. For each product:
1. $v_i' = \lfloor v_i \rfloor,\; h_i' = \lfloor h_i \rfloor$ (rounding down cannot violate C4/C5).
2. $x_i' = v_i' + h_i'$.
3. $s_i' = \lfloor \min(d_i,\; x_i',\; a_i v_i' + \rho a_i h_i') \rfloor$.

Report both the **LP (continuous) optimum** and the **rounded plan**, plus the profit gap between them. Exact integer optimality is out of scope.

### 7.2 Profit accounting
$$\text{Revenue} = \sum r_i s_i,\quad \text{Purchases} = \sum c_i x_i,\quad \text{Delivery} = F,\quad \text{Profit} = \text{Revenue} - \text{Purchases} - F$$

Remaining capacity: $L - \sum l_i x_i$ and $V - \sum l_i v_i$.

### 7.3 Independent check
After every solve, recompute all constraints directly from the final plan (not from the tableau) and fail loudly if any is violated beyond `tol`.

---

## 8. Outputs

**Per product:** order quantity, visible qty, non-visible qty, expected sales, revenue, purchase cost, unsold units.

**Summary:** total revenue, total purchases, delivery charge, expected profit (LP and rounded), capacity used / remaining (storage, display), solver status, iterations.

**Sensitivity:** shadow price of storage (C4) and display (C5) — the profit gained per extra unit of space — and which constraints are binding.

**Formats:** formatted console table; `results.json` (machine-readable); `plan.csv` (per-product table).

Example JSON shape:
```json
{
  "status": "OPTIMAL",
  "iterations": 14,
  "lp_profit": 1234.5,
  "rounded_profit": 1229.0,
  "summary": {"revenue": 0, "purchases": 0, "delivery": 0},
  "capacity": {"storage_used": 0, "storage_remaining": 0, "display_used": 0, "display_remaining": 0},
  "shadow_prices": {"storage": 0, "display": 0},
  "products": [
    {"id": "chips", "order": 0, "visible": 0, "hidden": 0, "sold": 0}
  ]
}
```

---

## 9. Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Load and validate product and shop inputs (§4.3). | Must |
| FR-2 | Build the reduced LP (§3.2) for arbitrary $n \ge 1$. | Must |
| FR-3 | Solve with the custom Simplex solver; return status. | Must |
| FR-4 | Detect and report `UNBOUNDED`, `INFEASIBLE`, `ITERATION_LIMIT`. | Must |
| FR-5 | Handle degeneracy without cycling (§5.3). | Must |
| FR-6 | Produce per-product plan and profit summary (§8). | Must |
| FR-7 | Whole-unit rounding and independent feasibility check (§7). | Must |
| FR-8 | Scenario runner with side-by-side comparison table. | Must |
| FR-9 | Shadow prices and binding-constraint report. | Should |
| FR-10 | Iteration trace and tableau dump. | Should |
| FR-11 | Charts: allocation per scenario, profit per scenario. | Should |
| FR-12 | Exact-arithmetic (`Fraction`) mode. | Could |

## 10. Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | **Correctness:** objective matches the reference solver within $10^{-6}$ relative on all test cases. |
| NFR-2 | **Performance:** $n = 50$ products solves in under 1 s on a laptop. |
| NFR-3 | **Determinism:** same input → identical output. |
| NFR-4 | **Readability:** solver module is self-contained, documented, and type-hinted so it can be explained in the report. |
| NFR-5 | **Test coverage:** $\ge 90\%$ for `simplex.py` and `model.py`. |

---

## 11. Testing Strategy

### 11.1 Unit tests (solver)
- Textbook LPs with known optima (e.g., 2-variable max problems).
- Unbounded LP (e.g., $\max z_1$ s.t. $-z_1 + z_2 \le 1$) → `UNBOUNDED`.
- Degenerate LP known to cycle under naive rules → terminates.
- Zero objective / all-negative objective → returns origin, `OPTIMAL`.

### 11.2 Property / oracle tests
Generate random valid instances (random $n$, parameters); assert Simplex objective equals `linprog` objective, and the plan satisfies every constraint.

### 11.3 Model tests
- $n = 1$ case solvable by hand; assert exact expected plan.
- Product with `price < cost` → order 0.
- Very large $L$ → plan limited by demand and display only.
- $\rho = 1$ → visible/hidden indistinguishable in sales (allocation between them becomes arbitrary within C5).

### 11.4 Scenarios (acceptance)

| ID | Change vs. baseline | Expected behaviour |
|---|---|---|
| A | Baseline | Reference plan |
| B | Reduce $V$ | Fewer visible units; more hidden or reduced orders; profit does not increase |
| C | Increase $L$ | Orders rise until demand caps bind; profit non-decreasing |
| D | Change demand on selected products | Allocation shifts toward higher-margin / higher-demand items |
| E | Change prices/costs | Product ranking by margin per space shifts accordingly |
| F | Change $F$ | **Allocation unchanged**; profit shifts by exactly $-\Delta F$ |

### 11.5 Definition of done
All FRs marked Must implemented; all tests green; scenarios A–F run via one command and produce a comparison table and charts; solver agrees with the oracle on ≥ 100 random instances.

---

## 12. Sample Dataset (starter)

| product_id | cost | price | demand | space | visible_rate |
|---|---|---|---|---|---|
| chips | 40 | 60 | 120 | 1.0 | 1.0 |
| biscuits | 25 | 35 | 150 | 0.8 | 0.9 |
| juice | 50 | 80 | 80 | 1.5 | 1.0 |
| soda | 60 | 90 | 100 | 2.0 | 1.0 |
| chocolate | 70 | 110 | 60 | 0.5 | 0.8 |

Shop: `storage_capacity = 300`, `display_capacity = 80`, `delivery_charge = 500`, `visibility_ratio = 1/3`.

*Values are illustrative placeholders; replace with real Khaapa data. Golden outputs for tests are generated with the reference solver and committed as fixtures.*

---

## 13. Milestones

| # | Deliverable | Exit criterion |
|---|---|---|
| M1 | Input loading + validation | Bad inputs rejected with clear messages |
| M2 | Model builder | $c, A, b$ match hand-derived $n=1$ and $n=2$ cases |
| M3 | Simplex solver | Passes unit and oracle tests |
| M4 | Post-processing + reports | Plan passes independent feasibility check |
| M5 | Scenario runner + charts | Scenarios A–F reproducible with one command |
| M6 | Final report and demo | Covers formulation, tableau walk-through, results, sensitivity |

---

## 14. Open Questions

1. **Capacity semantics (A7):** is display space part of total storage (assumed) or separate? If separate, C4 becomes a hidden-only constraint $\sum l_i h_i \le L$.
2. **Source of $a_i$:** estimated by hand, derived from past sales, or one global value? Affects data collection.
3. **Planning period length:** one day, week or month? Drives demand and capacity figures.
4. **Is $F$ ever avoidable?** If the shop can skip a delivery, the MILP extension becomes relevant.
5. **Minimum order / pack sizes:** needed if integer ordering must be exact.

## 15. Future Extensions
Multi-period replenishment, per-product visibility factors $\rho_i$, shelf-life constraints, integer programming (branch and bound on top of the Simplex solver), comparison with interior-point methods, parametric sensitivity analysis.
