"""Branch and bound over pack counts, using Simplex for the relaxation."""

from dataclasses import dataclass
import math

import numpy as np

from .simplex import SimplexResult, solve


@dataclass
class PackResult:
    status: str
    z: np.ndarray
    nodes: int
    upper_bound: float


def solve_packs(c, A, b, root: SimplexResult, *, node_limit=500, tol=1e-7):
    """Allocate whole packs while leaving expected item sales continuous."""
    n = len(c) // 3
    best = np.zeros_like(c)
    best_value = 0.0
    identity = np.eye(len(c))

    def consider(counts):
        nonlocal best, best_value
        candidate = np.concatenate((np.zeros(n), counts))
        remaining = b - A @ candidate
        if np.any(remaining < -tol):
            return False
        # The three sales rows each put a cap on the same sales variable.
        candidate[:n] = remaining[:3*n].reshape(3, n).min(axis=0)
        value = float(c @ candidate)
        if value > best_value:
            best, best_value = candidate, value
        return True

    def branch(solution, bound, lower, upper):
        counts = solution[n:]
        nearest = np.rint(counts)
        fractions = np.abs(counts - nearest)
        position = int(np.argmax(fractions))
        consider(np.maximum(0, np.floor(counts)))
        if fractions[position] <= tol and consider(nearest):
            return
        if bound <= best_value + tol:
            return
        value = counts[position]
        ceiling = math.ceil(value)
        floor = math.floor(value)
        if ceiling <= upper[position]:
            right = lower.copy()
            right[position] = ceiling
            pending.append((bound, right, upper))
        if floor >= lower[position]:
            left = upper.copy()
            left[position] = floor
            pending.append((bound, lower, left))

    pending = []
    branch(root.z, root.objective, np.zeros(2*n), np.full(2*n, np.inf))
    nodes = 1
    while pending and nodes < node_limit:
        parent_bound, lower, upper = pending.pop()
        if parent_bound <= best_value + tol:
            continue
        # Substituting pack = lower + residual keeps the residual nonnegative.
        # Setting residual packs and sales to zero is feasible whenever the
        # mandatory packs fit, so Simplex can still start from its slack basis.
        offset = np.concatenate((np.zeros(n), lower))
        rhs = b - A @ offset
        if np.any(rhs < -1e-9):
            continue
        limited = np.isfinite(upper)
        result = solve(
            c, np.vstack((A, identity[n:][limited])),
            np.concatenate((rhs, (upper - lower)[limited])),
        )
        nodes += 1
        if result.status != 'OPTIMAL':
            pending.append((parent_bound, lower, upper))
            break
        bound = min(parent_bound, float(result.objective + c @ offset))
        if bound > best_value + tol:
            branch(result.z + offset, bound, lower, upper)

    upper_bound = max(best_value, max((bound for bound, _, _ in pending), default=best_value))
    status = 'FEASIBLE_LIMIT' if upper_bound > best_value + tol else 'OPTIMAL'
    return PackResult(status, best, nodes, upper_bound)
