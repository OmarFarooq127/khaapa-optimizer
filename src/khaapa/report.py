"""Independent plan checks, accounting, and exports."""
import csv, json, math

def make_report(products, shop, result, tol=1e-7, pack_result=None):
    n = len(products)
    rho = shop['visibility_ratio']

    def plan(z, executable=False):
        rows = []
        for i, product in enumerate(products):
            pack_size = product.get('pack_size', 1)
            sold, visible_packs, hidden_packs = map(float, (z[i], z[n+i], z[2*n+i]))
            if executable and pack_result is not None:
                if any(abs(count - round(count)) > tol for count in (visible_packs, hidden_packs)):
                    raise RuntimeError('Pack solver returned fractional pack count')
                visible_packs, hidden_packs = round(visible_packs), round(hidden_packs)
            if executable and pack_result is None:
                visible_packs = math.floor(visible_packs + 1e-9)
                hidden_packs = math.floor(hidden_packs + 1e-9)

            visible, hidden = pack_size * visible_packs, pack_size * hidden_packs
            order = visible + hidden
            sales_cap = min(product['demand'], order, product['visible_rate'] * (visible + rho * hidden))
            if executable and pack_result is None:
                sold = math.floor(sales_cap + 1e-9)
            if min(sold, visible, hidden) < -tol or sold > sales_cap + tol:
                raise RuntimeError('Product constraint violated')
            rows.append(dict(
                id=product['product_id'], order=float(order), visible=float(visible), hidden=float(hidden),
                sold=float(sold), revenue=float(product['price'] * sold),
                purchase_cost=float(product['cost'] * order), unsold=float(order - sold),
                pack_size=pack_size, order_packs=visible_packs + hidden_packs,
                visible_packs=visible_packs, hidden_packs=hidden_packs,
            ))

        storage = sum(product['space'] * row['order_packs'] for product, row in zip(products, rows))
        display = sum(product['space'] * row['visible_packs'] for product, row in zip(products, rows))
        if storage > shop['storage_capacity'] + tol or display > shop['display_capacity'] + tol:
            raise RuntimeError('Capacity constraint violated')
        revenue = sum(row['revenue'] for row in rows)
        costs = sum(row['purchase_cost'] for row in rows)
        delivery = shop['delivery_charge']
        return {
            'products': rows,
            'summary': {'revenue': revenue, 'purchases': costs, 'delivery': delivery,
                        'profit': revenue - costs - delivery},
            'capacity': {'storage_used': storage, 'storage_remaining': shop['storage_capacity'] - storage,
                         'display_used': display, 'display_remaining': shop['display_capacity'] - display},
        }
    lp=plan(result.z)
    rounded=plan(pack_result.z if pack_result else result.z,True)
    report={'status':result.status,'iterations':result.iterations,'lp_profit':lp['summary']['profit'],'rounded_profit':rounded['summary']['profit'],'profit_gap':lp['summary']['profit']-rounded['summary']['profit'],'summary':lp['summary'],'capacity':lp['capacity'],'products':lp['products'],'rounded':rounded,'shadow_prices':{'storage':float(result.duals[-2]),'display':float(result.duals[-1])},'binding_constraints':[i for i,s in enumerate(result.slack) if abs(s)<tol]}
    if pack_result:
        report['pack_optimization']={'status':pack_result.status,'nodes':pack_result.nodes,'upper_bound_profit':float(pack_result.upper_bound-shop['delivery_charge'])}
        report['status']=pack_result.status
    return report

def write(report, out):
    from pathlib import Path
    out=Path(out); out.mkdir(parents=True,exist_ok=True)
    (out/'results.json').write_text(json.dumps(report,indent=2)+'\n')
    with (out/'plan.csv').open('w',newline='') as f:
        rows = report['rounded']['products'] if 'pack_optimization' in report else report['products']
        writer=csv.DictWriter(f,fieldnames=rows[0].keys()); writer.writeheader(); writer.writerows(rows)

def show(report):
    print(f"Status: {report['status']}  Iterations: {report['iterations']}  "
          f"LP profit: {report['lp_profit']:.2f}  Recommended profit: {report['rounded_profit']:.2f}")
    packs = report.get('pack_optimization')
    shown = report['rounded'] if packs else report
    if packs:
        print(f"Pack search: {packs['nodes']} nodes  Upper bound: {packs['upper_bound_profit']:.2f}")
    header = 'Product             Order   Visible    Hidden      Sold'
    print(header + ('   Display packs   Hidden packs' if packs else ''))
    for row in shown['products']:
        line = (f"{row['id']:<18} {row['order']:8.2f} {row['visible']:9.2f} "
                f"{row['hidden']:9.2f} {row['sold']:9.2f}")
        if packs:
            line += f" {row['visible_packs']:15.0f} {row['hidden_packs']:14.0f}"
        print(line)
    print('Capacity:', shown['capacity'], 'LP shadow prices:', report['shadow_prices'])
