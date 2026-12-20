"""Construct the reduced inventory LP."""
import numpy as np

def build(products, shop):
    n = len(products); A = np.zeros((3*n+2,3*n)); b = np.zeros(3*n+2); c = np.zeros(3*n)
    for i,p in enumerate(products):
        c[i], c[n+i], c[2*n+i] = p['price'], -p['cost'], -p['cost']
        A[i,i] = 1; b[i] = p['demand']
        A[n+i,[i,n+i,2*n+i]] = [1,-1,-1]
        A[2*n+i,[i,n+i,2*n+i]] = [1,-p['visible_rate'],-shop['visibility_ratio']*p['visible_rate']]
        A[3*n,[n+i,2*n+i]] = p['space']; A[3*n+1,n+i] = p['space']
    b[-2:] = [shop['storage_capacity'],shop['display_capacity']]
    return c,A,b
