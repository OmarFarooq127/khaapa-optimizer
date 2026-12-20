"""Regression coverage for forecasts, optional deliveries, and physical packs."""

import json
from pathlib import Path

import pytest
from fastapi import HTTPException

from khaapa.api import solve_stock_plan, stock_demo, stock_demo_dates
from khaapa.forecast import forecast_sales


def test_forecast_preserves_zero_sales_and_excludes_censored_and_future_rows():
    products = [{'product_id': 'juice'}, {'product_id': 'chocolatto'}]
    history = [
        {'date': date, 'product_id': 'juice', 'sold': sold, 'stockout': stockout}
        for date, sold, stockout in [
            ('2026-12-07', 8, False), ('2026-12-14', 0, False),
            ('2026-12-17', 10, False), ('2026-12-18', 1, True),
            ('2026-12-21', 100, False), ('2026-09-21', 100, False),
        ]
    ]
    result = forecast_sales(products, history, '2026-12-21')
    juice, chocolates = result['products']
    assert juice['daily'] == [4, 6, 6, 10, 6, 6, 6]
    assert juice['methods'][:4] == ['weekday', 'overall', 'overall', 'weekday']
    assert juice['available_days'] == 3
    assert juice['stockout_days'] == 1
    assert chocolates['source'] == 'unavailable'
    assert result['history']['records'] == 4


def carton_plan(*, delivery_charge=600, display_capacity=10, incoming=None):
    return {
        'products': [{'product_id': 'chocolatto', 'pack_size': 9, 'space': 10,
                      'cost': 23, 'price': 40, 'visible_rate': 1}],
        'shop': {'storage_capacity': 30, 'display_capacity': display_capacity,
                 'visibility_ratio': 0, 'delivery_charge': delivery_charge},
        'as_of': '2026-12-21', 'lead_time': 1, 'incoming': incoming,
        'stock': {'chocolatto': 11},
        'history': [{'date': '2026-12-14', 'product_id': 'chocolatto', 'sold': 9, 'stockout': False}],
    }


def test_no_order_still_produces_a_shelf_plan_and_charges_no_fee():
    plan = solve_stock_plan(carton_plan())['recommendation']
    assert plan['order_day'] is None
    assert plan['delivery_charge'] == 0
    assert plan['days'][0]['items_before_sales']['chocolatto'] == 11
    assert plan['days'][0]['shelf_packs']['chocolatto'] == 1
    assert plan['days'][0]['back_packs']['chocolatto'] == 1
    assert plan['days'][0]['sales']['chocolatto'] == 9
    assert plan['days'][1]['items_before_sales']['chocolatto'] == 2
    assert plan['days'][1]['sales']['chocolatto'] == 2


def test_confirmed_delivery_affects_stock_and_new_purchase_respects_capacity():
    request = carton_plan(delivery_charge=0, incoming={'arrival_day': 2, 'packs': {'chocolatto': 1}})
    result = solve_stock_plan(request)
    assert result['no_order']['days'][2]['items_before_sales']['chocolatto'] == 9
    buy = result['recommendation']
    assert buy['arrival_day'] >= 2
    assert buy['order_day'] == buy['arrival_day'] - 1
    assert buy['purchase_packs']['chocolatto'] > 0
    assert buy['value'] > result['no_order']['value']
    for day in buy['days']:
        assert day['shelf_packs']['chocolatto'] <= 1
        assert day['shelf_packs']['chocolatto'] + day['back_packs']['chocolatto'] <= 3
    request['stock']['chocolatto'] = 28
    with pytest.raises(HTTPException, match='Current stock exceeds storage capacity'):
        solve_stock_plan(request)


def test_full_demo_has_real_stock_and_uses_back_room():
    data_dir = Path(__file__).parents[1] / 'web' / 'src' / 'data'
    products = json.loads((data_dir / 'demo-products.json').read_text())
    shop = json.loads((data_dir / 'demo-shop.json').read_text())
    fixture = stock_demo()
    assert set(fixture['stock']) == {p['product_id'] for p in products}
    result = solve_stock_plan({**fixture, 'products': products, 'shop': shop})
    assert result['forecast']['history']['records'] == 24 * 84
    assert result['forecast']['history']['stockout_records'] > 0
    plan = result['recommendation']
    assert plan['order_day'] is not None
    assert any(plan['days'][0]['back_packs'].values())
    assert any(plan['days'][plan['arrival_day']]['back_packs'].values())


def test_demo_snapshots_carry_receipts_and_sales_into_next_week():
    data_dir = Path(__file__).parents[1] / 'web' / 'src' / 'data'
    products = json.loads((data_dir / 'demo-products.json').read_text())
    shop = json.loads((data_dir / 'demo-shop.json').read_text())
    snapshots = [stock_demo(day['date']) for day in stock_demo_dates()]
    opening, delivery, next_week = snapshots
    assert opening == stock_demo()
    assert delivery['incoming']['arrival_day'] == 0
    assert sum(delivery['incoming']['packs'].values()) == 402
    assert next_week['incoming'] is None

    weekend_sales = {product['product_id']: 0 for product in products}
    for row in next_week['history']:
        if row['date'] >= delivery['as_of']:
            weekend_sales[row['product_id']] += row['sold']
    for product in products:
        pid = product['product_id']
        received = delivery['incoming']['packs'].get(pid, 0) * product.get('pack_size', 1)
        assert next_week['stock'][pid] == delivery['stock'][pid] + received - weekend_sales[pid]

    order_days = []
    for snapshot in snapshots:
        assert len(snapshot['history']) == 84 * len(products)
        assert all(row['date'] < snapshot['as_of'] for row in snapshot['history'])
        result = solve_stock_plan({**snapshot, 'products': products, 'shop': shop})
        order_days.append(result['recommendation']['order_day'])
    assert order_days == [2, 1, 0]
