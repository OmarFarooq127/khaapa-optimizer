"""HTTP interface to the same validated model used by the CLI."""
from types import SimpleNamespace
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from .io import validate
from .cli import run
from .model import build
from .simplex import solve as simplex_solve

DEMO_PRODUCTS = [{'product_id': 'chips', 'cost': 2, 'price': 5, 'demand': 10, 'space': 1, 'visible_rate': 1}]
DEMO_SHOP = {'storage_capacity': 20, 'display_capacity': 20, 'delivery_charge': 1, 'visibility_ratio': 1/3, 'planning_period': 'week'}

app = FastAPI(title='Khaapa optimizer')
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:5173', 'http://127.0.0.1:5173'], allow_methods=['*'], allow_headers=['*'])

@app.post('/api/solve')
def solve_plan(payload: dict):
    try:
        products, shop = validate(payload.get('products'), payload.get('shop', {}))
        result = run(products, shop, SimpleNamespace())
        if result is None:
            raise HTTPException(422, 'Solver did not find an optimum')
        return result
    except (ValueError, TypeError, KeyError) as exc:
        raise HTTPException(422, str(exc)) from exc

@app.get('/api/demo/simplex')
def simplex_demo():
    products, shop = validate(DEMO_PRODUCTS, DEMO_SHOP)
    c, A, b = build(products, shop)
    result = simplex_solve(c, A, b, trace=True, dump_tableaus=True)
    if result.status != 'OPTIMAL':
        raise HTTPException(500, 'Demo solver did not find an optimum')
    return {
        'example': {'products': products, 'shop': shop},
        'columns': ['sold_chips', 'visible_chips', 'hidden_chips', 'demand_slack', 'order_slack', 'sales_slack', 'storage_slack', 'display_slack', 'RHS'],
        'constraints': ['sold <= demand', 'sold - visible - hidden <= 0', 'sold - visible - (1/3) hidden <= 0', 'visible + hidden <= storage capacity', 'visible <= display capacity'],
        'initial_basis': list(range(len(c), len(c) + len(b))),
        'trace': result.trace,
        'tableaus': result.tableaus,
        'objective': result.objective,
        'profit': result.objective - shop['delivery_charge'],
        'solution': {'sold': float(result.z[0]), 'visible': float(result.z[1]), 'hidden': float(result.z[2])},
        'status': result.status,
    }
