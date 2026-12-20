"""Independent plan checks, accounting, and exports."""
import csv, json, math

def make_report(products, shop, result, tol=1e-7):
    n = len(products); z = result.z; rho = shop['visibility_ratio']
    def plan(rounded):
        rows=[]
        for i,p in enumerate(products):
            s,v,h = z[i],z[n+i],z[2*n+i]
            if rounded:
                v,h = math.floor(v+1e-9),math.floor(h+1e-9)
                s = math.floor(min(p['demand'],v+h,p['visible_rate']*(v+rho*h))+1e-9)
            if min(s,v,h) < -tol or s > min(p['demand'],v+h,p['visible_rate']*(v+rho*h))+tol: raise RuntimeError('Product constraint violated')
            rows.append(dict(id=p['product_id'],order=float(v+h),visible=float(v),hidden=float(h),sold=float(s),revenue=float(p['price']*s),purchase_cost=float(p['cost']*(v+h)),unsold=float(v+h-s)))
        storage=sum(p['space']*r['order'] for p,r in zip(products,rows)); display=sum(p['space']*r['visible'] for p,r in zip(products,rows))
        if storage > shop['storage_capacity']+tol or display > shop['display_capacity']+tol: raise RuntimeError('Capacity constraint violated')
        revenue=sum(r['revenue'] for r in rows); purchases=sum(r['purchase_cost'] for r in rows)
        return {'products':rows,'summary':{'revenue':revenue,'purchases':purchases,'delivery':shop['delivery_charge'],'profit':revenue-purchases-shop['delivery_charge']},'capacity':{'storage_used':storage,'storage_remaining':shop['storage_capacity']-storage,'display_used':display,'display_remaining':shop['display_capacity']-display}}
    lp=plan(False); rounded=plan(True)
    return {'status':result.status,'iterations':result.iterations,'lp_profit':lp['summary']['profit'],'rounded_profit':rounded['summary']['profit'],'profit_gap':lp['summary']['profit']-rounded['summary']['profit'],'summary':lp['summary'],'capacity':lp['capacity'],'products':lp['products'],'rounded':rounded,'shadow_prices':{'storage':float(result.duals[-2]),'display':float(result.duals[-1])},'binding_constraints':[i for i,s in enumerate(result.slack) if abs(s)<tol]}

def write(report, out):
    from pathlib import Path
    out=Path(out); out.mkdir(parents=True,exist_ok=True)
    (out/'results.json').write_text(json.dumps(report,indent=2)+'\n')
    with (out/'plan.csv').open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=report['products'][0].keys()); writer.writeheader(); writer.writerows(report['products'])

def show(report):
    print(f"Status: {report['status']}  Iterations: {report['iterations']}  LP profit: {report['lp_profit']:.2f}  Rounded profit: {report['rounded_profit']:.2f}")
    print('Product             Order   Visible    Hidden      Sold')
    for p in report['products']: print(f"{p['id']:<18} {p['order']:8.2f} {p['visible']:9.2f} {p['hidden']:9.2f} {p['sold']:9.2f}")
    print('Capacity:',report['capacity'], 'Shadow prices:',report['shadow_prices'])
