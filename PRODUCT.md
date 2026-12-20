# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Working assumption pending user reply: React/Vite frontend with a FastAPI wrapper around the existing Python solver.

## Users

Working assumption pending user reply: shop staff entering planning data and a presenter demonstrating the optimization.

## Product Purpose

Help NUST Khaapa choose product order quantities and split units between display and storage for one planning period. Show the continuous optimum, a feasible whole-unit plan, expected profit, and capacity use.

## Positioning

The optimization is solved by this project's custom Simplex implementation, with delivery cost and visibility-limited expected sales represented explicitly. The shop planner presents this in seller language; the secondary Model lab exposes the LP formulation and a Simplex tableau step-through for presenters and technical reviewers.

## Operating Context

Users provide product costs, prices, demand, unit space, and visible sell-through rates, plus shop capacities, visibility ratio, and delivery charge. The existing CSV/JSON sample data is illustrative.

## Capabilities and Constraints

Keep the Python solver as the calculation source. Display capacity is included in total storage capacity. Delivery is always charged. The LP uses continuous quantities; the whole-unit plan is postprocessed and is not guaranteed integer optimal. The web app should permit editable inputs, an immediate solve, clear results, and scenario comparison.

## Evidence on Hand

`Spec.md` contains the mathematical model and acceptance criteria. `data/` and `scenarios/` contain illustrative inputs. Brand and product assets live in `products.png` (24-product catalog sheet) and `Pasted image.png` (official Khaapa logo); processed web copies are under `web/src/assets/`. Shop inputs remain illustrative; no measured shop data is present.

## Product Principles

- Make inputs and assumptions visible before users trust a result.
- Keep results readable in both numeric and per-product detail.
- Show capacity and profit effects when inputs change.
- Keep sample values clearly identified as illustrative.
