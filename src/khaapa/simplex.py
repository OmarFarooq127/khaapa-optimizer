"""Primal tableau simplex for nonnegative variables and <= constraints."""
from dataclasses import dataclass
import numpy as np

@dataclass
class SimplexResult:
    status: str
    objective: float | None
    z: np.ndarray | None
    slack: np.ndarray | None
    duals: np.ndarray | None
    iterations: int
    basis: list[int]
    trace: list
    tableaus: list

def solve(c, A, b, *, tol=1e-9, max_iter=10000, safe_mode=False, trace=False, dump_tableaus=False):
    c, A, b = np.asarray(c, dtype=float), np.asarray(A, dtype=float), np.asarray(b, dtype=float)
    if c.ndim != 1 or b.ndim != 1 or A.shape != (len(b), len(c)) or not all(np.isfinite(x).all() for x in (c, A, b)):
        raise ValueError('Invalid or non-finite LP dimensions/data')
    if tol <= 0 or max_iter < 0:
        raise ValueError('Invalid tolerance or iteration limit')
    m, n = A.shape
    basis = list(range(n, n + m)); logs = []; tables = []
    def result(status, iterations, tableau=None):
        if status != 'OPTIMAL':
            return SimplexResult(status, None, None, None, None, iterations, basis.copy(), logs, tables)
        values = np.zeros(n + m)
        values[basis] = tableau[:-1, -1]
        values[np.abs(values) < tol] = 0
        duals = tableau[-1, n:n+m].copy(); duals[np.abs(duals) < tol] = 0
        return SimplexResult(status, float(tableau[-1,-1]), values[:n], values[n:], duals, iterations, basis.copy(), logs, tables)
    if np.any(b < -tol):
        return result('INFEASIBLE', 0)
    t = np.zeros((m+1,n+m+1)); t[:m,:n] = A; t[:m,n:n+m] = np.eye(m); t[:m,-1] = np.maximum(b,0); t[-1,:n] = -c
    degenerate = 0; bland = safe_mode
    for iteration in range(max_iter + 1):
        if dump_tableaus: tables.append(t.tolist())
        candidates = np.flatnonzero(t[-1,:-1] < -tol)
        if not len(candidates): return result('OPTIMAL', iteration, t)
        if iteration == max_iter: return result('ITERATION_LIMIT', iteration)
        col = int(candidates[0] if bland else candidates[np.argmin(t[-1,candidates])])
        eligible = np.flatnonzero(t[:m,col] > tol)
        if not len(eligible): return result('UNBOUNDED', iteration)
        ratios = t[eligible,-1] / t[eligible,col]; minimum = ratios.min()
        tied = eligible[ratios <= minimum + tol]
        row = int(min(tied, key=lambda j: basis[j]))
        pivot = t[row,col]; leaving = basis[row]
        t[row] /= pivot
        factors = t[:,col].copy(); factors[row] = 0
        t -= factors[:,None] * t[row]
        basis[row] = col
        if trace: logs.append({'iteration': iteration+1, 'entering': col, 'leaving': leaving, 'pivot': float(pivot), 'objective': float(t[-1,-1])})
        degenerate = degenerate + 1 if minimum <= tol else 0
        if degenerate >= 20: bland = True
    raise AssertionError('unreachable')
