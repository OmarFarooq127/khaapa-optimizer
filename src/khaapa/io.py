"""Input loading and validation."""
import csv, json, math, warnings

def load(products_path, shop_path):
    with open(products_path, newline='', encoding='utf-8') as f: products = list(csv.DictReader(f))
    with open(shop_path, encoding='utf-8') as f: shop = json.load(f)
    return validate(products, shop)

def validate(products, shop):
    if not products: raise ValueError('Product list is empty')
    ids = set(); cleaned = []
    for p in products:
        name = str(p.get('product_id', '')).strip()
        if not name or name in ids: raise ValueError('Product IDs must be non-empty and unique')
        ids.add(name); q = {'product_id': name}
        for key in ('cost','price','demand','space','visible_rate'):
            try: value = float(p[key])
            except (KeyError, ValueError, TypeError): raise ValueError(f'{name}: invalid {key}') from None
            if not math.isfinite(value) or value < 0 or (key == 'space' and value == 0): raise ValueError(f'{name}: invalid {key}')
            q[key] = value
        if q['price'] < q['cost']: warnings.warn(f'{name}: price is below cost', stacklevel=2)
        cleaned.append(q)
    out = dict(shop)
    for key in ('storage_capacity','display_capacity','delivery_charge','visibility_ratio'):
        try: value = float(out.get(key, 1/3) if key == 'visibility_ratio' else out[key])
        except (KeyError, ValueError, TypeError): raise ValueError(f'Invalid shop {key}') from None
        if not math.isfinite(value) or value < 0: raise ValueError(f'Invalid shop {key}')
        out[key] = value
    if out['display_capacity'] > out['storage_capacity']: raise ValueError('Display capacity exceeds storage capacity')
    if out['visibility_ratio'] > 1: raise ValueError('visibility_ratio must be between 0 and 1')
    return cleaned, out
