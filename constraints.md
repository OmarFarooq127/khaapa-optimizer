# Khaapa inventory model

## Daily planner

The daily planner starts with the items already in the shop and looks seven calendar days ahead. It gives the seller a purchase date, a list of whole packs to order, and a separate shelf and back-room list for today. The shelf plan works even when no new purchase is recommended. A second placement list covers the recommended arrival day.

### Where the rules come from

| Shop decision | What the model represents |
|---|---|
| Khaapa sells pieces from boxes, and places boxes as boxes. | Sales and opening counts are in items. Purchases and placement are in boxes. An open carton has the same footprint as a full one. |
| The shelf has limited space and some cartons stay in the back. | Every box uses total shop space. Displayed boxes also use shelf space. Hidden stock has a lower sell-through factor in the forecast projection. |
| The counter already has stock, and some deliveries may be booked. | Carry forward unsold items. Add confirmed receipts before sales on their delivery date. Buy towards the shortfall left after both. |
| The seller can order now, wait, or skip a new delivery. | Compare projected net revenue for the same seven days. Include the supplier lead time and charge one fee if new stock is bought. |

The pack footprints and sales history in the demo are illustrative. The seven-day horizon, one confirmed receipt, one optional new delivery, and consolidation into one open carton per product are modeling choices that keep the workflow small enough to inspect.

### Inputs and units

| Symbol | Meaning | Unit |
|---|---|---|
| $i, t$ | Product and day index, with today at $t=0$ | Index |
| $I_{it}$ | Items in the shop before today's sales, including receipts already applied | Items |
| $H_{it}$ | Confirmed arrivals at the start of the day | Packs |
| $D_{it}$ | Forecast demand | Items per day |
| $q_i, B_i$ | Items in a full pack and footprint of that pack | Items per pack, space per pack |
| $r_i, c_i$ | Selling price and new purchase cost | Rs per item |
| $a_i, \rho$ | Display sell-through rate and hidden-stock factor | Rate, fraction |
| $L, V$ | Total shop space and maximum display space | Space units |
| $F, \ell$ | Fee for a new delivery and supplier lead time | Rs, days |
| $f_{it}, m_{it}$ | Full packs on hand and items in the one open pack | Packs, items |

### Demand from sales history

For each product and forecast weekday, $A_{it}$ is the set of matching weekdays in the previous 84 days when the product was available throughout the day. $u_{ih}$ is the observed sale count on historical day $h$.

$$
D_{it}=\operatorname{round}\!\left(\frac{\sum_{h\in A_{it}}u_{ih}}{|A_{it}|}\right)
$$

The forecast uses the overall in-stock daily average when a weekday is missing. A zero-sale day with stock available counts. A stockout day may have lost sales, so the forecast excludes it. This is a simple treatment of incomplete sales observations and can still bias the estimate. A product with no usable observations is marked unavailable and contributes zero forecast demand until history is supplied. The demo uses 2,016 synthetic sales records across 24 products.

### Items carry forward. Boxes take up space.

$$
f_{it}=\left\lfloor\frac{I_{it}}{q_i}\right\rfloor,
\quad m_{it}=I_{it}\bmod q_i,
\quad W_t=\sum_i B_i\left(f_{it}+\mathbf{1}_{m_{it}>0}\right)
$$

The indicator is 1 when any items remain in an open pack. Each product is represented by full packs plus at most one open pack, as if same-product leftovers were consolidated at the end of each day. Eleven Chocolatto items occupy two packs and 20 space units. An open pack contributes only the items actually in it. A Slice Juice box contains one item and takes two space units.

If $Y_{i,t+1}$ denotes newly planned boxes arriving the next morning, the projected item balance is

$$
I_{i,t+1}=I_{it}-\lfloor s_{it}\rfloor+q_i\bigl(H_{i,t+1}+Y_{i,t+1}\bigr).
$$

Sales deplete stock and both kinds of deliveries add stock before the next day's shelf decision. Total occupied space must be at most $L$ before sales. A confirmed delivery that cannot fit in the current stock projection produces an input error.

### What to buy on the recommended date

For each possible arrival day $\tau$, compute $G_i=\max(0,\sum_{t=\tau}^{6}D_{it}-I_{i\tau})$ using the stock forecast just before the proposed purchase, including confirmed receipts. Decision $y_i$ is new packs and $z_i$ is the number of uncovered forecast items those packs could sell. Simplex solves the following relaxation.

$$
\max_{y,z}\sum_i \left(r_i z_i-c_iq_i y_i\right)
$$

| Constraint | Why it is needed |
|---|---|
| $0\le z_i\le G_i$ | Buy toward uncovered demand. Existing stock reduces how much can be sold from the new order. |
| $z_i\le q_i y_i$ | New sales are backed by new items. |
| $y_i\ge0$ | The solver can buy stock or leave the product off the order. |
| $\sum_i B_i y_i\le L-W_\tau$ | The full footprint of new packs must fit after counting existing and confirmed stock. |

Revenue from covered demand is weighed against the cost of all items in the newly bought packs. The fixed fee is accounted for during the timing comparison. The buy LP targets demand over the rest of the horizon. The daily simulation then checks what that order could actually sell given shelf space and visibility.

### What to place today

For a fixed day's inventory, $x_i$ is full packs on the shelf, $o_i$ indicates whether its open pack goes on the shelf, and $s_{it}$ is projected item sales. The quantity visible is $Q_{it}=q_i x_i+m_{it}o_i$. All other packs go in the back. The shelf LP maximizes projected daily sales revenue.

$$
\max_{x,o,s}\sum_i r_i s_{it}
$$

| Constraint | Why it is needed |
|---|---|
| $0\le x_i\le f_{it}$ and $0\le o_i\le\mathbf{1}_{m_{it}>0}$ | Place existing full and open packs. |
| $0\le s_{it}\le D_{it}$ and $s_{it}\le I_{it}$ | Forecast demand and available items both limit sales. |
| $s_{it}\le a_i\left[Q_{it}+\rho(I_{it}-Q_{it})\right]$ | A hidden item contributes at a fraction of its displayed rate. The open pack contributes its remaining contents. |
| $\sum_i B_i(x_i+o_i)\le V$ | Every displayed pack, open or full, takes its full footprint. The back room shares the total capacity. |

Both LPs allow fractions during Simplex. The app rounds pack counts down and adds whole packs where the capacity and marginal benefit allow. In the shelf plan, spare room can bring more of the day's forecast items onto the shelf at the same projected revenue. The app projects whole item sales for stock carry-over. The whole-pack plans are feasible approximations of the LPs.

### When to order

Compare every order date that can deliver within the horizon. The supplier lead time is one to three days. A confirmed delivery has a fixed date and quantity. A proposed delivery arrives on or after that receipt. The planner considers at most one new supplier order.

For an order date $k$, $J_k$ is the seven-day projected sales revenue less the cost of the new boxes and one delivery fee. $J_{\varnothing}$ uses current and confirmed stock with no new purchase and no new fee.

$$
J_k=\sum_{t=0}^{6}\sum_i r_i\lfloor s_{it}^{(k)}\rfloor-\sum_i c_iq_i y_i^{(k)}-F,
\qquad
M_k=\max\left(J_k,M_{k+1}\right)
$$

Here $M_k$ is the best evaluated value from date $k$ onward and the terminal value is $J_{\varnothing}$. The backward DP compares committing to the order simulated for that date with waiting for the best later option. No order wins a tie against buying. Earlier purchase dates win ties with other purchases. Historical stock costs are sunk in this comparison. It measures forecast revenue after new spending and gives no credit for stock left after the seven-day horizon.

Timing uses $O(H)$ comparisons for $H$ days after the simulations. The implementation runs up to $H$ daily shelf solves for each of up to $H$ candidate schedules and at most one purchase solve per candidate, for $O(H^2)$ LP calls across the horizon. Simplex provides the continuous solutions. The DP selects the best of the **evaluated** whole-pack plans.

### What a recommendation trades off

Use the Dec 21 demo's two-day lead time. No order yields Rs 35,895 in projected sales after new spending. Ordering immediately yields Rs 47,965. Ordering Dec 23 for Dec 25 yields Rs 51,522, made up of Rs 79,305 in sales, less Rs 26,283 in new inventory and Rs 1,500 for delivery. The maximum compares shop-wide totals for the same seven days.

One item's result shows why checking the stock position still matters. The model can serve 11 of Monday's 19 Chocolatto forecasts before it runs out. The next three days add 12, 12, and 16 items of demand, giving 48 forecast items beyond available stock before Friday. The timing objective can choose to incur that shortfall when a later order yields more across the shop. There is no minimum in-stock level or separate penalty for missed sales beyond the revenue that would have been earned.

See [forecast.py](src/khaapa/forecast.py), [stock_plan.py](src/khaapa/stock_plan.py), and [simplex.py](src/khaapa/simplex.py).

## Weekly sandbox

The original one-period model in the Weekly sandbox and CLI uses a manually supplied demand cap and starts from an empty shop. Use it to inspect the continuous relaxation or compare changes in capacity and delivery cost.

### Inputs and decisions

| Symbol | Meaning | Measured in |
|---|---|---|
| $i$, $n$ | Product index and number of products | Products |
| $r_i$, $c_i$ | Selling price and purchase cost | Rs per item |
| $d_i$ | Expected demand cap for the week | Items |
| $q_i$ | Items per pack | Items per pack |
| $B_i$ | Footprint of a complete pack | Space units per pack |
| $a_i$ | Expected sales per item placed on display | Fraction or rate |
| $\rho$ | Hidden sales factor relative to display | Between 0 and 1 |
| $L$, $V$ | Total shop space and display capacity | Space units |
| $F$ | Fixed charge for one delivery | Rs |
| $v_i$, $h_i$ | **Decisions.** Packs put on display and packs kept in the back | Packs |
| $s_i$ | **Decision.** Expected items sold | Items |
| $x_i$ | **Derived.** Number of items ordered | Items |

$$
x_i=q_i(v_i+h_i)
$$

Each ordered pack goes in exactly one place. Chocolatto has 9 items per carton and takes 10 space units per carton in the demo. Slice Juice is handled one at a time and takes 2 space units, so its pack size is 1. Buying one of each buys 10 items and uses 12 total space units. Expected sales are still measured in individual items.

### Objective

$$
\max Z = \sum_{i=1}^{n}r_i s_i - \sum_{i=1}^{n}c_i q_i(v_i+h_i) - F
$$

Expected sales times price gives revenue. Every unit bought costs money, including stock that may remain unsold. The fixed delivery charge is subtracted once. Since the same charge applies to every plan, the solver can maximize contribution before delivery and subtract the charge afterwards. Increasing the fee by Rs 375 lowers profit by Rs 375 with the same inputs and allocation.

### Constraints

| Rule | Equation | Why it is needed |
|---|---|---|
| Demand | $s_i\le d_i$ | Buying more stock cannot create demand beyond the assumed weekly cap. |
| Available inventory | $s_i\le q_i(v_i+h_i)$ | Each expected sale must be backed by something ordered. |
| Visibility | $s_i\le a_iq_i(v_i+\rho h_i)$ | Hidden stock contributes at a fraction of the display rate. With a display rate of 1, a 9-item carton and a hidden factor of 0.75, a carton in the back contributes up to 6.75 expected sales before the other caps apply. |
| Total capacity | $\sum_i B_i(v_i+h_i)\le L$ | Both locations consume space in the shop. |
| Display capacity | $\sum_i B_iv_i\le V$ | Display packs must fit the display shelf. A carton on display counts toward both limits because display is part of total shop space. |
| Quantity domains | $v_i,h_i\in\mathbb{Z}_{\ge0},\ s_i\ge0$ | Pack counts are whole for the boxed order. Sales are an expectation and can be fractional. |

### From model to order ticket

- `build` converts the price, cost, item quantities and space rules into the objective vector and constraint rows. There are three rows per product plus two shared capacity rows.
- `solve` uses Simplex to optimize the continuous relaxation, which allows fractional packs. Its optimum is an upper bound on the profit from any whole-pack order.
- `solve_packs` uses branch and bound when the order contains a product with multiple items per pack. A fractional value such as 2.5 gives two branches, at most 2 or at least 3. The split covers every whole value. A branch is discarded if it cannot fit or its profit upper bound cannot beat the best feasible plan. Mandatory packs at a lower bound are substituted as fixed quantities plus a nonnegative remainder so the existing Simplex solver can still start from a slack basis.
- `make_report` checks the selected pack counts, sales caps and space use independently. It reports the order, shelf and hidden split, expected profit, and how much capacity remains. At the search limit, it also reports the bound on any improvement still possible. The separate single-item mode retains its original whole-unit rounding approach.

The model assumes one period, known inputs, a fixed delivery fee, and no replenishment during the week. The demo uses illustrative inputs. Actual use requires measurements for costs, sales, and pack footprints.
