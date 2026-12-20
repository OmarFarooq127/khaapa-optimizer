"""Simple weekday-aware sales forecasts from observed daily sales."""
from datetime import date, timedelta
from collections import defaultdict


def forecast_sales(products, history, as_of):
    """Forecast the next seven days for each product, using up to 12 weeks.

    History dates on/after ``as_of`` and unknown product IDs are ignored. Duplicate
    known SKU/day rows and malformed rows are rejected. Stockout days are excluded.
    """
    if isinstance(as_of, str):
        as_of = date.fromisoformat(as_of)
    if not isinstance(as_of, date):
        raise ValueError("as_of must be a date or YYYY-MM-DD string")
    ids = {p['product_id'] for p in products}
    cutoff = as_of - timedelta(days=84)
    eligible, stockouts, seen = [], [], set()
    for row in history:
        try:
            day = date.fromisoformat(row['date'])
            if day.isoformat() != row['date']:
                raise ValueError
            pid, sold, out = row['product_id'], row['sold'], row['stockout']
            if not isinstance(pid, str) or not pid.strip() or not isinstance(sold, int) or isinstance(sold, bool) or sold < 0 or not isinstance(out, bool):
                raise ValueError
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError(f"invalid history row: {row!r}") from exc
        if pid not in ids or not cutoff <= day < as_of:
            continue
        key = (day, pid)
        if key in seen:
            raise ValueError(f"duplicate history row for {day} / {pid}")
        seen.add(key)
        target = stockouts if out else eligible
        target.append(row)
    by_product = defaultdict(list)
    for row in eligible:
        by_product[row['product_id']].append(row)
    dates = [as_of + timedelta(days=i) for i in range(7)]
    output = []
    for p in products:
        pid = p['product_id']; rows = by_product[pid]
        weekday = defaultdict(list)
        for r in rows:
            weekday[date.fromisoformat(r['date']).weekday()].append(r['sold'])
        methods, daily = [], []
        overall = int(round(sum(r['sold'] for r in rows) / len(rows))) if rows else 0
        for day in dates:
            observations = weekday[day.weekday()]
            if observations:
                methods.append('weekday')
                daily.append(int(round(sum(observations) / len(observations))))
            elif rows:
                methods.append('overall')
                daily.append(overall)
            else:
                methods.append('unavailable')
                daily.append(0)
        source = 'overall' if 'overall' in methods else ('weekday' if rows else 'unavailable')
        output.append({'product_id': pid, 'daily': daily, 'methods': methods, 'available_days': len(rows), 'stockout_days': sum(r['product_id']==pid for r in stockouts), 'source': source})
    all_days = [date.fromisoformat(r['date']) for r in eligible + stockouts]
    return {'as_of': as_of.isoformat(), 'dates': [d.isoformat() for d in dates], 'history': {'records': len(eligible)+len(stockouts), 'eligible_records': len(eligible), 'stockout_records': len(stockouts), 'start_date': min(all_days).isoformat() if all_days else None, 'end_date': max(all_days).isoformat() if all_days else None}, 'products': output}
