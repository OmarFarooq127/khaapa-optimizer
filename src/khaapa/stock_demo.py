"""Deterministic seeded inventory and daily sales example for the web demo."""
from datetime import date, timedelta


OPENING_DAY = date(2026, 12, 21)
FIRST_RECEIPT_DAY = date(2026, 12, 22)
FRIDAY_RECEIPT_DAY = date(2026, 12, 25)
NEXT_WEEK = date(2026, 12, 28)

# The sample shop booked this fixed Friday receipt between snapshots.
# Counts and pack sizes are stored together to keep the fixture reproducible.
FRIDAY_RECEIPT = {
    'chilli-milli': (5, 12), 'ding-dong': (3, 12), 'prince-biscuit': (9, 6),
    'chocolatto': (7, 9), 'kake': (7, 6), 'aamrus': (3, 20), 'frisky': (5, 6),
    'cocomo': (11, 6), 'slice-juice': (60, 1), 'lays-paprika': (3, 1),
    'water-500ml': (98, 1), 'peak-freans': (6, 6), 'sooper-biscuit': (13, 6),
    'cola-next-500ml': (66, 1), 'gatorade': (29, 1), 'cola-next-80': (67, 1),
    'chocolate-sandwich': (1, 6), 'rio-chocolate': (9, 6),
}


def demo_inputs(snapshot_date=None):
    # Compact IDs/rates copied from the demo catalog so installed packages work alone.
    catalog = [('chilli-milli',108),('ding-dong',72),('flo',72),('prince-biscuit',90),('chocolatto',108),('kake',72),('aamrus',120),('frisky',54),('cheetos-flamin-hot',87),('cocomo',108),('slice-juice',96),('slanty-30',63),('lays-paprika',93),('water-500ml',156),('peak-freans',72),('sooper-biscuit',126),('cola-next-500ml',105),('gatorade',45),('lemon-sandwich',54),('cola-next-80',105),('chocolate-sandwich',72),('rio-chocolate',90),('cheetos-ketchup',75),('slanty',60)]
    as_of = OPENING_DAY
    history = []
    stock = []
    rates = [1.2, .8, .8, 1, 1.2, 1.5, 1.7]
    for i, (pid, demand) in enumerate(catalog):
        weekly = demand / 7
        for offset in range(84, 0, -1):
            day = as_of - timedelta(days=offset)
            # Mild recurring weekday pattern plus deterministic variation.
            factor = rates[day.weekday()] * (0.92 + ((offset * (i + 3)) % 17) / 100)
            out = (i % 6 == 0 and offset in (19, 47))
            sold = max(0, round(weekly * factor * (0.35 if out else 1)))
            history.append({'date': day.isoformat(), 'product_id': pid, 'sold': sold, 'stockout': out})
        # Opening stock approximates 2–4 forecast days, with a few thinner buffers.
        on_hand = max(1, round(weekly * [2.5, 3, 2, 3.5, 2.5, 3][i % 6]))
        if pid == 'chocolatto':
            on_hand = 11  # 1 full carton plus 2 items from an opened carton.
        stock.append((pid, on_hand))
    result = {'as_of': as_of.isoformat(), 'history': history, 'stock': dict(stock),
              'lead_time': 2, 'incoming': {'arrival_day': 1, 'packs': {'chilli-milli': 2}}}
    if snapshot_date is None or snapshot_date == as_of.isoformat():
        return result
    if snapshot_date not in {entry['date'] for entry in demo_dates()}:
        raise ValueError('Unknown demo date; choose a date from /api/stock/demo/dates')
    target = date.fromisoformat(snapshot_date)
    counts = result['stock']
    day = as_of
    while day < target:
        # The original confirmed delivery arrives December 22. A fixed illustrative
        # replenishment is received December 25, independently of recommendations.
        if day == FIRST_RECEIPT_DAY:
            counts['chilli-milli'] += 24
        if day == FRIDAY_RECEIPT_DAY:
            for pid, (packs, pack_size) in FRIDAY_RECEIPT.items():
                counts[pid] += packs * pack_size
        for i, (pid, demand) in enumerate(catalog):
            wanted = max(0, round(demand / 7 * rates[day.weekday()] * (0.92 + ((day.toordinal() * (i + 3)) % 17) / 100)))
            sold = min(counts[pid], wanted)
            counts[pid] -= sold
            history.append({'date': day.isoformat(), 'product_id': pid, 'sold': sold, 'stockout': sold < wanted})
        day += timedelta(days=1)
    result['as_of'] = snapshot_date
    result['history'] = [row for row in history if (target - timedelta(days=84)).isoformat() <= row['date'] < snapshot_date]
    result['incoming'] = None
    if target == FRIDAY_RECEIPT_DAY:
        result['incoming'] = {
            'arrival_day': 0,
            'packs': {pid: packs for pid, (packs, _) in FRIDAY_RECEIPT.items()},
        }
    return result


def demo_dates():
    return [
        {'date': OPENING_DAY.isoformat(), 'title': 'Opening plan',
         'description': 'Start with stock on hand, sales history and the Dec 22 delivery already booked.'},
        {'date': FRIDAY_RECEIPT_DAY.isoformat(), 'title': 'Delivery day',
         'description': 'Open the shop before today’s booked delivery of 402 boxes.'},
        {'date': NEXT_WEEK.isoformat(), 'title': 'Next week',
         'description': 'Open with stock left after the weekend and the latest sample sales on record.'},
    ]
