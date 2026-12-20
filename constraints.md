# Khaapa inventory model

Khaapa plans one week at a time. For each product, the order ticket shows how much to buy, what to put on display, and what to keep in the back. The optimizer picks the feasible order with the highest expected profit under the supplied assumptions.

## Inputs and decisions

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

## Objective

$$
\max Z = \sum_{i=1}^{n}r_i s_i - \sum_{i=1}^{n}c_i q_i(v_i+h_i) - F
$$

Expected sales times price gives revenue. Every unit bought costs money, including stock that may remain unsold. The fixed delivery charge is subtracted once. Since the same charge applies to every plan, the solver can maximize contribution before delivery and subtract the charge afterwards. Increasing the fee by Rs 375 lowers profit by Rs 375 with the same inputs and allocation.

## Constraints

| Rule | Equation | Why it is needed |
|---|---|---|
| Demand | $s_i\le d_i$ | Buying more stock cannot create demand beyond the assumed weekly cap. |
| Available inventory | $s_i\le q_i(v_i+h_i)$ | Each expected sale must be backed by something ordered. |
| Visibility | $s_i\le a_iq_i(v_i+\rho h_i)$ | Hidden stock contributes at a fraction of the display rate. With a display rate of 1, a 9-item carton and a hidden factor of 0.75, a carton in the back contributes up to 6.75 expected sales before the other caps apply. |
| Total capacity | $\sum_i B_i(v_i+h_i)\le L$ | Both locations consume space in the shop. |
| Display capacity | $\sum_i B_iv_i\le V$ | Display packs must fit the display shelf. A carton on display counts toward both limits because display is part of total shop space. |
| Quantity domains | $v_i,h_i\in\mathbb{Z}_{\ge0},\ s_i\ge0$ | Pack counts are whole for the boxed order. Sales are an expectation and can be fractional. |

## From model to order ticket

- `build` converts the price, cost, item quantities and space rules into the objective vector and constraint rows. There are three rows per product plus two shared capacity rows.
- `solve` uses Simplex to optimize the continuous relaxation, which allows fractional packs. Its optimum is an upper bound on the profit from any whole-pack order.
- `solve_packs` uses branch and bound when the order contains a product with multiple items per pack. A fractional value such as 2.5 gives two branches, at most 2 or at least 3. The split covers every whole value. A branch is discarded if it cannot fit or its profit upper bound cannot beat the best feasible plan. Mandatory packs at a lower bound are substituted as fixed quantities plus a nonnegative remainder so the existing Simplex solver can still start from a slack basis.
- `make_report` checks the selected pack counts, sales caps and space use independently. It reports the order, shelf and hidden split, expected profit, and how much capacity remains. At the search limit, it also reports the bound on any improvement still possible. The separate single-item mode retains its original whole-unit rounding approach.

The model assumes one period, known inputs, a fixed delivery fee, and no replenishment during the week. The demo uses illustrative inputs. Actual use requires measurements for costs, sales, and pack footprints.
