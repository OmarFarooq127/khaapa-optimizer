"""Exercise the web API adapter against the real optimizer."""
from fastapi import HTTPException
import pytest
from khaapa.api import solve_plan, simplex_demo
from khaapa.report import write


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


def test_boxed_order_uses_full_footprints_and_exports_whole_packs(tmp_path):
    payload = {
        'products': [
            {'product_id': 'chocolatto', 'pack_size': 9, 'space': 10,
             'cost': 70, 'price': 110, 'demand': 60, 'visible_rate': 0.8},
            {'product_id': 'juice', 'space': 2, 'cost': 50, 'price': 80,
             'demand': 80, 'visible_rate': 1},
        ],
        'shop': {'storage_capacity': 300, 'display_capacity': 75, 'delivery_charge': 500},
    }
    result = solve_plan(payload)
    # Chocolate earns Rs 162 per box on display. The remaining five space
    # units after seven boxes can fit two juices at Rs 30 contribution each.
    assert result['pack_optimization']['status'] == 'OPTIMAL'
    assert result['rounded_profit'] == pytest.approx(694)
    assert result['lp_profit'] == pytest.approx(715)
    assert result['products'][0]['visible_packs'] == pytest.approx(7.5)
    chocolate, juice = result['rounded']['products']
    assert (chocolate['visible_packs'], chocolate['hidden_packs'], chocolate['order']) == (7, 0, 63)
    assert chocolate['sold'] == pytest.approx(50.4)
    assert juice['visible_packs'] == 2
    assert result['rounded']['capacity']['display_used'] == pytest.approx(74)
    write(result, tmp_path)
    assert (tmp_path / 'plan.csv').read_text().splitlines()[1].startswith('chocolatto,63.0,63.0,0.0,')
