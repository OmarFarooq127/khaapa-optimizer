"""Exercise the web API adapter against the real optimizer."""
from fastapi import HTTPException
import pytest
from khaapa.api import solve_plan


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
