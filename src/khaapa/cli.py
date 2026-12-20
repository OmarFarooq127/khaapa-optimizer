"""Command-line interface."""
import argparse, json, sys
from pathlib import Path
from .io import load, validate
from .model import build
from .simplex import solve
from .report import make_report, show, write
from .pack_solver import solve_packs

def run(products,shop, args):
    c,A,b=build(products,shop); result=solve(c,A,b,trace=getattr(args,'trace',False),dump_tableaus=getattr(args,'dump_tableaus',False))
    if result.status != 'OPTIMAL': print(result.status); return None
    boxed = any(p.get('pack_size', 1) > 1 for p in products)
    pack_result = solve_packs(c, A, b, result) if boxed else None
    report=make_report(products,shop,result,pack_result=pack_result)
    if result.trace: report['trace']=result.trace
    if result.tableaus: report['tableaus']=result.tableaus
    return report

def main():
    parser=argparse.ArgumentParser(prog='khaapa'); subs=parser.add_subparsers(dest='command',required=True)
    for name in ('solve','validate'):
        p=subs.add_parser(name); p.add_argument('--products',required=True); p.add_argument('--shop',required=True)
        if name=='solve': p.add_argument('--out',default='results'); p.add_argument('--trace',action='store_true'); p.add_argument('--dump-tableaus',action='store_true')
    p=subs.add_parser('scenario'); p.add_argument('--base',required=True); p.add_argument('--scenarios',required=True); p.add_argument('--out',default='results')
    args=parser.parse_args()
    try:
        if args.command=='scenario':
            from .scenarios import execute
            execute(args.base,args.scenarios,args.out); return 0
        products,shop=load(args.products,args.shop)
        if args.command=='validate': print('Input valid'); return 0
        report=run(products,shop,args)
        if report is None: return 1
        show(report); write(report,args.out)
        if args.trace:
            for item in report.get('trace',[]): print(item)
        return 0
    except (ValueError, OSError, json.JSONDecodeError, KeyError) as e:
        print(f'Error: {e}',file=sys.stderr); return 2

if __name__=='__main__': sys.exit(main())
