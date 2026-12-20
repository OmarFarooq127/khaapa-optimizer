"""Seven-day stock projection and optional shared replenishment timing.

Days are zero-based; receipts arrive before sales. A new receipt is scheduled no
sooner than an already confirmed receipt, so both fit in the same projection.
"""
import math

from .simplex import solve


def plan_stock(products, shop, stock, forecast, lead_time, incoming=None):
    if isinstance(lead_time, bool) or lead_time not in (1, 2, 3):
        raise ValueError('lead_time must be 1, 2 or 3 days')
    ids = [p['product_id'] for p in products]
    if len(set(ids)) != len(ids) or not ids:
        raise ValueError('Products must have unique IDs')
    def whole(x, label):
        if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) or x < 0 or int(x) != x:
            raise ValueError(f'{label} must be a nonnegative whole number')
        return int(x)
    if set(stock) - set(ids) or set(forecast) != set(ids):
        raise ValueError('Stock and forecast product IDs must match products')
    initial = [whole(stock.get(k, 0), 'stock') for k in ids]
    demands = []
    for k in ids:
        if len(forecast[k]) != 7: raise ValueError('Forecast must contain seven days')
        demands.append([whole(x, 'forecast') for x in forecast[k]])
    arrival = None
    receipts = [0] * len(ids)
    if incoming:
        arrival = whole(incoming['arrival_day'], 'arrival day')
        if arrival > 6 or set(incoming.get('packs', {})) - set(ids): raise ValueError('Invalid incoming delivery')
        receipts = [whole(incoming.get('packs', {}).get(k, 0), 'incoming packs') for k in ids]
        if not any(receipts):
            arrival = None
    sizes = [whole(p.get('pack_size', 1), 'pack size') for p in products]
    if not all(sizes): raise ValueError('Pack sizes must be positive')
    spaces = [float(p['space']) for p in products]
    capacity = float(shop['storage_capacity']); display = float(shop['display_capacity'])
    ratio = float(shop['visibility_ratio'])
    if not all(math.isfinite(x) and x > 0 for x in spaces) or not 0 <= display <= capacity or not 0 <= ratio <= 1:
        raise ValueError('Invalid capacity, space or visibility')
    def footprint(items):
        return sum(math.ceil(items[i] / sizes[i]) * spaces[i] for i in range(len(ids)))
    if footprint(initial) > capacity + 1e-8: raise ValueError('Current stock exceeds storage capacity')
    def allocate_purchase(items, day):
        remaining = max(0., capacity - footprint(items))
        n = len(ids)
        shortage = [max(0, sum(demands[i][day:]) - items[i]) for i in range(n)]
        objective = [-float(products[i]['cost']) * sizes[i] for i in range(n)] + [float(p['price']) for p in products]
        A = [spaces + [0.] * n]; b = [remaining]
        for i in range(n):
            row = [0.] * (2*n); row[n+i] = 1; A.append(row); b.append(shortage[i])
            row = [0.] * (2*n); row[i] = -sizes[i]; row[n+i] = 1; A.append(row); b.append(0.)
        lp = solve(objective, A, b)
        if lp.status != 'OPTIMAL': raise ValueError('Purchase allocation failed')
        bound = lp.objective
        purchase = [int(lp.z[i] + 1e-8) for i in range(n)]
        remaining -= sum(purchase[i] * spaces[i] for i in range(n))
        while True:
            candidates = []
            for i in range(n):
                marginal = float(products[i]['price']) * min(sizes[i], max(0, shortage[i] - purchase[i]*sizes[i])) - float(products[i]['cost'])*sizes[i]
                if marginal > 1e-9 and spaces[i] <= remaining + 1e-9: candidates.append((marginal / spaces[i], -i, i))
            if not candidates: break
            i = max(candidates)[2]; purchase[i] += 1; remaining -= spaces[i]
        return purchase, bound

    def allocate_shelf(items, day):
        # Projection groups each product’s remaining items into at most one open carton.
        n = len(ids)
        full = [items[i] // sizes[i] for i in range(n)]
        partial = [items[i] % sizes[i] for i in range(n)]
        cartons = [full[i] + bool(partial[i]) for i in range(n)]
        objective = [0.] * (2*n) + [float(p['price']) for p in products]
        A = [spaces + spaces + [0.] * n]; b = [display]
        for i in range(n):
            for index, limit in ((i, full[i]), (n+i, int(bool(partial[i]))), (2*n+i, demands[i][day]), (2*n+i, items[i])):
                row = [0.] * (3*n); row[index] = 1; A.append(row); b.append(limit)
            rate = float(products[i]['visible_rate'])
            row = [0.] * (3*n); row[i] = -rate*(1-ratio)*sizes[i]; row[n+i] = -rate*(1-ratio)*partial[i]; row[2*n+i] = 1
            A.append(row); b.append(rate*ratio*items[i])
        lp = solve(objective, A, b)
        if lp.status != 'OPTIMAL': raise ValueError('Shelf allocation failed')
        front_full = [min(full[i], int(lp.z[i] + 1e-8)) for i in range(n)]
        front_open = [min(int(bool(partial[i])), int(lp.z[n+i] + 1e-8)) for i in range(n)]
        free = display - sum((front_full[i] + front_open[i])*spaces[i] for i in range(n))
        def expected(i):
            visible = ratio*items[i] + (1-ratio)*(sizes[i]*front_full[i] + partial[i]*front_open[i])
            return min(items[i], demands[i][day], float(products[i]['visible_rate'])*visible)
        while True:
            choices = []
            for i in range(n):
                if spaces[i] > free + 1e-9: continue
                before = expected(i)
                if front_full[i] < full[i]:
                    front_full[i] += 1; gain = expected(i)-before; front_full[i] -= 1
                    if gain > 1e-9: choices.append((gain*float(products[i]['price'])/spaces[i], -i, 0, i))
                if partial[i] and not front_open[i]:
                    front_open[i] = 1; gain = expected(i)-before; front_open[i] = 0
                    if gain > 1e-9: choices.append((gain*float(products[i]['price'])/spaces[i], -i, 1, i))
            if not choices: break
            _, _, kind, i = max(choices)
            if kind: front_open[i] = 1
            else: front_full[i] += 1
            free -= spaces[i]
        # Use spare shelf capacity to face forecast demand even when the
        # visibility model assigns the same revenue to back-room stock.
        while True:
            choices = []
            for i in range(n):
                if spaces[i] > free + 1e-9: continue
                front = sizes[i]*front_full[i] + partial[i]*front_open[i]
                shortage = max(0, demands[i][day] - front)
                if not shortage: continue
                if front_full[i] < full[i]:
                    choices.append((min(shortage, sizes[i])/spaces[i], -i, 0, i))
                if partial[i] and not front_open[i]:
                    choices.append((min(shortage, partial[i])/spaces[i], -i, 1, i))
            if not choices: break
            _, _, kind, i = max(choices)
            if kind: front_open[i] = 1
            else: front_full[i] += 1
            free -= spaces[i]
        shelf = [front_full[i]+front_open[i] for i in range(n)]
        sales = [int(expected(i) + 1e-9) for i in range(n)]

        return cartons, shelf, front_open, sales
    def project(order_day=None):
        items = initial.copy(); rows = []; revenue = 0.; cost = 0.; purchase = [0] * len(ids); bound = None
        for day in range(7):
            if day == arrival:
                items = [items[i] + receipts[i] * sizes[i] for i in range(len(ids))]
                if footprint(items) > capacity + 1e-8: raise ValueError('Confirmed delivery exceeds storage capacity')
            if day == order_day:
                purchase, bound = allocate_purchase(items, day)
                for i in range(len(ids)):
                    items[i] += purchase[i] * sizes[i]
                    cost += purchase[i] * sizes[i] * float(products[i]['cost'])
            cartons, shelf, front_open, sales = allocate_shelf(items, day)
            revenue += sum(sales[i] * float(products[i]['price']) for i in range(len(ids)))
            rows.append({'day': day, 'items_before_sales': dict(zip(ids, items)), 'shelf_packs': dict(zip(ids, shelf)), 'shelf_open_packs': dict(zip(ids, front_open)), 'back_packs': dict(zip(ids, [cartons[i]-shelf[i] for i in range(len(ids))])), 'sales': dict(zip(ids, sales))})
            items = [items[i] - sales[i] for i in range(len(ids))]
        fee = float(shop['delivery_charge']) if any(purchase) else 0.
        return {'arrival_day': order_day if any(purchase) else None, 'order_day': order_day - lead_time if any(purchase) else None, 'purchase_packs': dict(zip(ids, purchase)), 'revenue': revenue, 'purchase_cost': cost, 'delivery_charge': fee, 'value': revenue-cost-fee, 'purchase_lp_bound': bound, 'days': rows}
    baseline = project()
    # Backward wait-or-commit recurrence over the seven-day horizon.
    candidates = []
    options = []
    for day in range(lead_time, 7):
        if arrival is not None and day < arrival: continue
        candidate = project(day)
        if not any(candidate['purchase_packs'].values()): continue
        candidates.append(candidate)
        options.append({'order_day': day-lead_time, 'arrival_day': day, 'value': candidate['value'], 'uplift': candidate['value']-baseline['value']})
    best = baseline
    for candidate in reversed(candidates):
        if candidate['value'] > best['value'] + 1e-9 or (best is not baseline and abs(candidate['value'] - best['value']) <= 1e-9):
            best = candidate
    return {'recommendation': best, 'no_order': baseline, 'options': options}
