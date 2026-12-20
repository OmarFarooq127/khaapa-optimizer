"""Exercise the web API adapter against the real optimizer."""
from fastapi import HTTPException
import pytest
from khaapa.api import solve_plan, simplex_demo


def test_api_solves_and_rejects_bad_capacity():
    payload = {'products': [{'product_id': 'chips', 'cost': 40, 'price': 60, 'demand': 120, 'space': 1, 'visible_rate': 1}], 'shop': {'storage_capacity': 300, 'display_capacity': 80, 'delivery_charge': 500, 'visibility_ratio': 1/3}}
    result = solve_plan(payload)
    assert result['status'] == 'OPTIMAL'
    assert result['products'][0]['id'] == 'chips'
    assert result['rounded']['capacity']['display_used'] <= 80
    payload['shop']['display_capacity'] = 301
    with pytest.raises(HTTPException) as error:
        solve_plan(payload)
    assert error.value.status_code == 422

def test_simplex_demo_trace_and_hand_solution():
    result = simplex_demo()
    assert result['status'] == 'OPTIMAL'
    assert result['columns'][-1] == 'RHS'
    assert len(result['tableaus']) == len(result['trace']) + 1
    basis = result['initial_basis'].copy()
    for before, after, pivot in zip(result['tableaus'], result['tableaus'][1:], result['trace']):
        assert len(before) == len(after)
        assert all(len(row) == len(result['columns']) for row in before + after)
        row = basis.index(pivot['leaving'])
        assert before[row][pivot['entering']] == pytest.approx(pivot['pivot'])
        assert after[row][pivot['entering']] == pytest.approx(1)
        assert after[-1][-1] == pytest.approx(pivot['objective'])
        basis[row] = pivot['entering']
    assert result['solution'] == pytest.approx({'sold': 10, 'visible': 10, 'hidden': 0})
    assert result['objective'] == pytest.approx(30)
    assert result['profit'] == pytest.approx(29)
