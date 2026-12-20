"""HTTP interface to the same validated model used by the CLI."""
from types import SimpleNamespace
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from .io import validate
from .cli import run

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
