"""Construct the reduced LP with sales in items and allocations in packs."""
import numpy as np

def build(products, shop):
    n = len(products); A = np.zeros((3*n+2,3*n)); b = np.zeros(3*n+2); c = np.zeros(3*n)
    for i,p in enumerate(products):
        pack_size = p.get('pack_size', 1)
        pack_cost = p['cost'] * pack_size
        visible_sales = p['visible_rate'] * pack_size
        c[i], c[n+i], c[2*n+i] = p['price'], -pack_cost, -pack_cost
        A[i,i] = 1; b[i] = p['demand']
        A[n+i,[i,n+i,2*n+i]] = [1,-pack_size,-pack_size]
        A[2*n+i,[i,n+i,2*n+i]] = [1,-visible_sales,-shop['visibility_ratio']*visible_sales]
        A[3*n,[n+i,2*n+i]] = p['space']; A[3*n+1,n+i] = p['space']
    b[-2:] = [shop['storage_capacity'],shop['display_capacity']]
    return c,A,b
