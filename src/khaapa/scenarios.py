"""Run JSON scenario overrides and generate comparison charts."""
import copy, json
from pathlib import Path
from types import SimpleNamespace
from .io import load, validate
from .report import write

def execute(base, definitions, out):
    from .cli import run
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    base=Path(base); out=Path(out); out.mkdir(parents=True,exist_ok=True)
    products,shop=load(base/'products.csv',base/'shop.json'); reports={}
    files=sorted(Path(definitions).glob('*.json'))
    if not files: raise ValueError('No scenario JSON files found')
    for path in files:
        config=json.loads(path.read_text()); ps=copy.deepcopy(products); sh=copy.deepcopy(shop); sh.update(config.get('shop',{}))
        for name,changes in config.get('products',{}).items():
            match=next((p for p in ps if p['product_id']==name),None)
            if match is None: raise ValueError(f'Unknown product {name}')
            match.update(changes)
        ps,sh=validate(ps,sh); report=run(ps,sh,SimpleNamespace())
        if report is None: raise RuntimeError(f'Scenario {path.stem} failed')
        reports[path.stem]=report; write(report,out/path.stem)
    print('Scenario                 LP profit   Recommended profit')
    for name,r in reports.items(): print(f"{name:<24} {r['lp_profit']:10.2f} {r['rounded_profit']:16.2f}")
    names=list(reports); fig,ax=plt.subplots(); ax.bar(names,[reports[n]['lp_profit'] for n in names]); ax.set_ylabel('Profit'); fig.tight_layout(); fig.savefig(out/'profit.png'); plt.close(fig)
    fig,ax=plt.subplots(); bottom=[0]*len(names)
    for i,p in enumerate(products):
        vals = [
            (report['rounded'] if 'pack_optimization' in report else report)['products'][i]['order']
            for report in reports.values()
        ]
        ax.bar(names, vals, bottom=bottom, label=p['product_id'])
        bottom = [a+b for a,b in zip(bottom, vals)]
    ax.set_ylabel('Units ordered'); ax.legend(); fig.tight_layout(); fig.savefig(out/'allocation.png'); plt.close(fig)
