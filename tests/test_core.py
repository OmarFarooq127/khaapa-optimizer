import numpy as np
import pytest
from scipy.optimize import linprog
from khaapa.simplex import solve
from khaapa.model import build
from khaapa.io import load, validate
from khaapa.report import make_report

def test_simplex_statuses():
    r=solve([3,2],[[1,1],[1,0],[0,1]],[4,2,3]); assert r.status=='OPTIMAL'; assert r.objective==pytest.approx(10)
    assert solve([1],[[-1]],[1]).status=='UNBOUNDED'
    assert solve([1],[[1]],[-1]).status=='INFEASIBLE'
    assert solve([1],[[1]],[1],max_iter=0).status=='ITERATION_LIMIT'
    assert solve([-1],[[1]],[1]).objective==0

def test_random_oracle():
    rng=np.random.default_rng(123)
    for _ in range(120):
        n=int(rng.integers(1,10)); products=[dict(product_id=str(i),cost=float(rng.uniform(1,50)),price=float(rng.uniform(1,100)),demand=float(rng.uniform(1,100)),space=float(rng.uniform(.3,3)),visible_rate=float(rng.uniform(.1,2))) for i in range(n)]
        shop=dict(storage_capacity=200.,display_capacity=50.,delivery_charge=10.,visibility_ratio=1/3)
        c,A,b=build(products,shop); result=solve(c,A,b); oracle=linprog(-c,A_ub=A,b_ub=b,bounds=(0,None),method='highs')
        assert result.status=='OPTIMAL'; assert result.objective==pytest.approx(-oracle.fun,rel=1e-6,abs=1e-6)
        make_report(products,shop,result)

def test_validation():
    products,shop=load('data/products.csv','data/shop.json')
    shop['display_capacity']=shop['storage_capacity']+1
    with pytest.raises(ValueError): validate(products,shop)

def test_delivery():
    products,shop=load('data/products.csv','data/shop.json'); c,A,b=build(products,shop); r=solve(c,A,b); a=make_report(products,shop,r); shop['delivery_charge']+=200; b=make_report(products,shop,r)
    assert a['products']==b['products']; assert a['lp_profit']-b['lp_profit']==pytest.approx(200)

def test_cycling_example():
    c=[10,-57,-9,-24]; A=[[.5,-5.5,-2.5,9],[.5,-1.5,-.5,1],[1,0,0,0]]; b=[0,0,1]
    r=solve(c,A,b); assert r.status=='OPTIMAL'; assert r.objective==pytest.approx(1); assert r.iterations<100

def test_single_product_hand_derived():
    p=[dict(product_id='x',cost=2.,price=5.,demand=10.,space=1.,visible_rate=1.)]
    shop=dict(storage_capacity=20.,display_capacity=20.,delivery_charge=1.,visibility_ratio=1/3)
    c,A,b=build(p,shop)
    np.testing.assert_allclose(c,[5,-2,-2]); np.testing.assert_allclose(A,[[1,0,0],[1,-1,-1],[1,-1,-1/3],[0,1,1],[0,1,0]])
    r=solve(c,A,b); assert r.objective==pytest.approx(30); np.testing.assert_allclose(r.z,[10,10,0])
