"""Sparse nonlinear regression on numeric observations, independent of the generator."""

import itertools
import math
from collections.abc import Callable, Iterator
from dataclasses import dataclass, replace

import numpy as np

from dataset import FUNCTIONS, FloatArray

Feature = tuple[str, Callable[[FloatArray], FloatArray]]
Parameters = tuple[float, ...]


def number(value: float) -> str:
    # Remove round-off in fitted constants, keeping small nonzero scales.
    return f"{float(value):.15g}"


def linear_expression(labels, weights) -> str:
    result = ""
    for label, weight in zip(labels, weights):
        if not weight:
            continue
        prefix = (" - " if weight < 0 else " + ") if result else ("-" if weight < 0 else "")
        value = number(abs(weight))
        result += prefix + (value if not label else label if value == "1" else f"{value} * {label}")
    return result or "0"


@dataclass(frozen=True)
class Atom:
    """A candidate feature with its tunable parameters and an equation renderer."""

    group: str
    parameters: Parameters
    build: Callable[[Parameters], Feature]
    wave: bool = False
    discrete: int = 0

    @property
    def cost(self):
        return 1 + len(self.parameters) + self.discrete

    def feature(self) -> Feature:
        return self.build(self.parameters)


def fixed(feature: Feature) -> Atom:
    return Atom(feature[0], (), lambda p: feature)


def apply(op: str, feature: Feature) -> Feature:
    label, evaluate = feature
    function = FUNCTIONS[op][0]
    return f"{op}({label})", lambda x: function(evaluate(x))


def product(a: Atom, b: Atom) -> Atom:
    index = len(a.parameters)

    def build(p):
        first, left = a.build(p[:index])
        second, right = b.build(p[index:])
        if second == "exp(0)":
            return first, left
        return f"{first} * {second}", lambda x: left(x) * right(x)

    return Atom(f"{a.group} * {b.group}", a.parameters + b.parameters, build)


def projection(op: str, inputs: list[Feature], rates: Parameters, offset=None) -> Atom:
    labels = [name for name, _ in inputs]
    group = f"{op}({','.join(labels)})"
    parameters = rates if offset is None else (*rates, offset)
    calls = [calc for _, calc in inputs]

    def build(p):
        bias = p[-1] if offset is not None else 0
        label = linear_expression([*labels, ""], p)

        def evaluate(x):
            result = p[0] * calls[0](x)
            for i in range(1, len(calls)):
                result += p[i] * calls[i](x)
            return result + bias

        return apply(op, (label, evaluate))

    return Atom(group, parameters, build, wave=op == "sin" and len(inputs) == 1)


def shifted(op: str, feature: Feature, offset: float, wrap=None) -> Atom:
    label, calc = feature

    def build(p):
        arg = (linear_expression([label, ""], [1, p[0]]), lambda x: calc(x) + p[0])
        return apply(op, apply(wrap, arg) if wrap else arg)

    return Atom(f"{op} shift {wrap} {label}", (offset,), build)


def power(feature: Feature, degree: int) -> Feature:
    name, calc = feature
    return f"{name}^{degree}", lambda x: calc(x) ** degree


def fitted_power(feature: Feature, start: float) -> Atom:
    name, calc = feature

    def build(p):
        return f"{name}^({number(p[0])})", lambda x: calc(x) ** p[0]

    return Atom(f"power {name}", (start,), build)


def staircase(feature: Feature, x: FloatArray, y: FloatArray) -> Iterator[Atom]:
    """Bracket equally spaced jumps after subtracting a local smooth slope."""
    name, calc = feature
    values = calc(x)
    order = np.argsort(values)
    left, right = values[order[:-1]], values[order[1:]]
    changes = np.diff(y[order])
    distinct = left < right
    left, right, changes = left[distinct], right[distinct], changes[distinct]
    if len(left) < 6:
        return
    slopes = changes / (right - left)
    local = np.array([np.median(slopes[max(i-3, 0):i+4]) for i in range(len(left))])
    jumps = changes - local * (right - left)
    spacing = (right[-1] - left[0]) / len(left)
    evidence = np.abs(jumps) / np.maximum(1, (right - left) / (1.5 * spacing))
    largest = np.argsort(-evidence)[:48]
    if not jumps[largest[0]]:
        return

    def inside(lo, hi):
        middle = (lo + hi) / 2
        for digits in range(13):
            rounded = round(float(middle), digits)
            if lo <= rounded < hi:
                return rounded
        return middle

    for count in range(3, len(largest) + 1):
        if jumps[largest[count-1]] / jumps[largest[0]] < 0.25:
            break
        ids = np.sort(largest[:count])
        a, b = np.tril_indices(count, -1)
        low = np.max((a-b) / (right[ids[a]] - left[ids[b]]))
        high = np.min((a-b) / (left[ids[a]] - right[ids[b]]))
        if not low < high < math.inf:
            continue
        rate = inside(low, high)
        lo = np.max(np.arange(count) - rate * right[ids])
        hi = np.min(np.arange(count) - rate * left[ids])
        if lo >= hi:
            continue
        offset = np.floor((lo + hi) / 2)
        shift = inside(lo-offset, hi-offset)
        arg = linear_expression([name, ""], (rate, shift))
        step = apply("floor", (arg, lambda rows, r=rate, c=shift: r * calc(rows) + c))
        yield replace(fixed(step), discrete=2)


def waves(feature: Feature, x: FloatArray, limit: int, nested=False) -> Iterator[Atom]:
    width = np.ptp(feature[1](x))
    if not 0 < width < math.inf:
        return
    for k in range(1, 3 * min(limit, len(x) // 4) + 1):
        rate = k * math.tau / (3 * width)
        for phase in (0, math.pi / 2):
            wave = projection("sin", [feature], (rate,), phase)
            yield wave
            if nested:
                for op in ("abs", "tanh"):
                    yield Atom(f"{op} wave", wave.parameters, lambda p, w=wave, op=op: apply(op, w.build(p)))


def library(x: FloatArray, inputs: list[Feature]) -> Iterator[Atom]:
    """Propose compositions using the generator's real-valued functions."""
    unary = [op for op, (_, arity) in FUNCTIONS.items()
             if arity == 1 and op not in {"ln", "log10", "log2"}]
    if len(inputs) == 3:
        # A multivariate oscillation can be invisible on every individual axis.
        spans = np.array([np.ptp(f(x)) / 2 for _, f in inputs])
        steps = (-5, -3, -1, 1, 3, 5)
        for direction in itertools.product((1, 3, 5), steps, steps):
            rates = tuple(direction / spans)
            for phase in (0, math.pi / 2):
                yield projection("sin", inputs, rates, phase)
            yield projection("tanh", inputs, rates, 0)
    for t in inputs:
        values = t[1](x)
        low, high = values.min(), values.max()
        span = (high - low) / 2
        yield fixed(t)
        for degree in (3, 4, 5, -1, -2):
            yield fixed(power(t, degree))
        for op in unary:
            yield fixed(apply(op, t))
        for inner in (apply("abs", t), apply("square", t)):
            for op in unary:
                if op not in {"abs", "square"}:
                    yield fixed(apply(op, inner))
            for op in ("log", "sqrt"):
                for gap in (0.1, 0.5, 1, 3):
                    yield shifted(op, inner, gap)
            yield projection("exp", [inner], (-1,))
        for degree in (-2.5, -0.5, 0.5, 1.5, 2.5, 4.5):
            yield fitted_power(t if low > 0 else apply("abs", t), degree)
        for op in ("tanh", "atan", "sinh", "cosh"):
            for width, position in itertools.product((0.5, 2, 6, 12), (-0.5, 0, 0.5)):
                rate = width / span
                yield projection(op, [t], (rate,), -rate * (low + high) / 2 - position * width)
        for rate in (-4, -1, -0.25, 0.25, 1, 4):
            yield projection("exp", [t], (rate / span,))
        for op in ("log", "sqrt"):
            for gap in (0.01, 0.5, 2):
                yield shifted(op, t, span * gap - low)
        for at in np.linspace(low, high, 19)[1:-1]:
            for op in ("abs", "cbrt"):
                yield shifted(op, t, -at)
            yield shifted("sqrt", t, -at, "abs")
        yield from waves(t, x, 36 if len(inputs) <= 6 else 12, nested=len(inputs) == 1)
        if len(inputs) <= 6:
            yield from waves(apply("square", t), x, 24)
            yield from waves(apply("abs", t), x, 8)

    for a, b in itertools.combinations(inputs, 2):
        pair = product(fixed(a), fixed(b))
        yield pair
        for u, v in ((a, b), (b, a)):
            yield fixed((f"({u[0]} / {v[0]})", lambda x, u=u, v=v: u[1](x) / v[1](x)))
        if len(inputs) > 6:
            continue
        label, calc = pair.feature()
        yield from waves((f"({label})", calc), x, 64 if len(inputs) <= 3 else 24)
        for op in unary:
            yield fixed(apply(op, pair.feature()))
        for op in ("min", "max"):
            yield fixed((f"{op}({a[0]}, {b[0]})",
                         lambda x, f=FUNCTIONS[op][0], a=a, b=b: f(a[1](x), b[1](x))))
        for sign in (-1, 1):
            for op in ("sin", "tanh", "atan", "exp"):
                for amount in (1, 3, 6):
                    rates = (2 * amount / np.ptp(a[1](x)), sign * 2 * amount / np.ptp(b[1](x)))
                    for phase in ((0, math.pi / 2) if op == "sin" else (0,)):
                        yield projection(op, [a, b], rates, None if op == "exp" else phase)
        factors = ("sin", "cos", "exp", "abs", "log", "sqrt", "tanh")
        for left, right in itertools.product(factors, repeat=2):
            yield product(fixed(apply(left, a)), fixed(apply(right, b)))


def solve(matrix: FloatArray, y: FloatArray, damp_from=None) -> FloatArray | None:
    scales = np.max(np.abs(matrix), axis=0)
    if not np.isfinite(scales).all():
        return None
    design = matrix / np.where(scales, scales, 1)
    if damp_from is not None:
        # Only regularize changes to shape parameters, never the amplitudes.
        damping = np.eye(len(scales))[damp_from:] * 1e-5
        design = np.vstack((design, damping))
        y = np.append(y, np.zeros(len(damping)))
    try:
        weights, _, rank, _ = np.linalg.lstsq(design, y, rcond=None)
    except np.linalg.LinAlgError:
        return None
    if rank != len(scales):
        return None
    weights /= np.where(scales, scales, 1)
    return weights if np.isfinite(weights).all() else None


@dataclass
class Trial:
    atoms: list[Atom]
    matrix: FloatArray
    weights: FloatArray
    residual: FloatArray
    loss: float

    @property
    def parameters(self):
        return 1 + sum(a.cost for a in self.atoms)


def project(atoms: list[Atom], x: FloatArray, y: FloatArray) -> Trial | None:
    if not all(math.isfinite(v) for a in atoms for v in a.parameters):
        return None
    matrix = np.column_stack([np.ones(len(y)), *(a.feature()[1](x) for a in atoms)])
    weights = solve(matrix, y)
    if weights is None:
        return None
    residual = y - matrix @ weights
    if not np.isfinite(residual).all():
        return None
    return Trial(atoms, matrix, weights, residual, float(np.linalg.norm(residual)))


def refine(atoms, x, y, iterations=12):
    """Variable projection with a damped Gauss-Newton step and backtracking."""
    best = project(atoms, x, y)
    if best is None:
        return None
    for _ in range(iterations):
        if best.loss < 2e-16:
            break
        jacobian = []
        for atom, weight in zip(best.atoms, best.weights[1:]):
            p = atom.parameters
            for j, v in enumerate(p):
                step = max(1, abs(v)) * 1e-6
                plus = atom.build((*p[:j], v + step, *p[j+1:]))[1](x)
                minus = atom.build((*p[:j], v - step, *p[j+1:]))[1](x)
                jacobian.append((plus - minus) * (weight / (2 * step)))
        if not jacobian:
            break
        size = len(best.weights)
        delta = solve(np.column_stack([best.matrix, *jacobian]), best.residual, size)
        if delta is None:
            break
        for fraction in (1, 0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625):
            changes = iter(delta[size:] * fraction)
            updated = [replace(a, parameters=tuple(v + next(changes) for v in a.parameters))
                       for a in best.atoms]
            trial = project(updated, x, y)
            if trial and trial.loss < best.loss:
                best = trial
                break
        else:
            break
    return best


def rational(x, y, inputs):
    """Fit P - y*(Q-1) = y, then let the caller score the actual quotient."""
    if len(inputs) > 5:
        return
    quadratic = [*inputs, *(power(t, 2) for t in inputs),
                 *(product(fixed(a), fixed(b)).feature() for a, b in itertools.combinations(inputs, 2))]
    for top, bottom in itertools.product((inputs, quadratic), repeat=2):
        count = 1 + len(top) + len(bottom)
        if count * 2 > len(x):
            continue
        matrix = np.column_stack([np.ones(len(x)), *(f(x) for _, f in top), *(-y * f(x) for _, f in bottom)])
        weights = solve(matrix, y)
        if weights is None:
            continue
        weights[np.abs(weights) * np.max(np.abs(matrix), axis=0) < 1e-13] = 0
        cut = len(top) + 1
        if not weights[cut:].any():
            continue
        features = [("", lambda x: np.ones(len(x))), *top]
        numerator = linear_expression([t[0] for t in features], weights[:cut])
        denominator = linear_expression(["", *(t[0] for t in bottom)], [1, *weights[cut:]])

        def quotient(rows, p=features, q=bottom, a=weights[:cut], b=weights[cut:]):
            return (sum(w * f(rows) for w, (_, f) in zip(a, p) if w)
                    / (1 + sum(w * f(rows) for w, (_, f) in zip(b, q) if w)))

        yield "Rational regression", [(f"(({numerator}) / ({denominator}))", quotient)], count - 1


def discover(x: FloatArray, target: FloatArray, names: tuple[str, ...]):
    """Yield fitted features and their nonlinear parameter counts, using training rows only."""
    if len(x) < 8:
        return
    inputs = [(name, lambda rows, i=i: rows[:, i]) for i, name in enumerate(names)
              if x[:, i].min() < x[:, i].max()]
    if not inputs:
        return
    with np.errstate(all="ignore"):
        fractions = list(rational(x, target, inputs))
    yield from fractions
    scale = float(np.max(np.abs(target))) or 1.0
    full_x, full_y = x, target / scale
    if len(x) > 320:
        sample = np.random.default_rng(117).choice(len(x), 320, replace=False)
        x, y = full_x[sample], full_y[sample]
    else:
        y = full_y
    limit = min(len(x) // 2, 20)
    empty = project([], x, y)
    if empty is None or not empty.loss:
        return
    candidates, columns = [], []
    with np.errstate(all="ignore"):
        steps = staircase(inputs[0], x, y) if len(inputs) == 1 else ()
        for atom in itertools.chain(steps, library(x, inputs)):
            if not all(math.isfinite(v) for v in atom.parameters):
                continue
            values = atom.feature()[1](x)
            peak = np.max(np.abs(values))
            if not np.isfinite(peak) or peak == 0:
                continue
            candidates.append(atom)
            columns.append(values / peak)
    if not columns:
        return
    bank = np.column_stack(columns)
    norms = np.sum(bank * bank, axis=0)

    def quality(fit):
        amplitude = np.max(np.abs(fit.weights) * np.max(np.abs(fit.matrix), axis=0))
        return (fit.loss * (1 + 0.04 * fit.parameters) + 0.0001 * empty.loss * fit.parameters
                + 1e-8 * amplitude)

    def screen(current):
        # Project the intercept and existing terms out of each feature.
        q, _ = np.linalg.qr(current.matrix)
        projection = q.T @ bank
        independent = norms - np.sum(projection**2, axis=0)
        lengths = np.sqrt(np.where(independent > 1e-9 * norms, independent, np.inf))
        dots = (current.residual @ bank) / lengths
        order = np.argsort(-np.abs(dots))
        seen, ranked = set(), []
        for i in order:
            if dots[i] and candidates[i].group not in seen:
                ranked.append(i)
                seen.add(candidates[i].group)
        return ranked, projection, lengths, dots

    def grow_pair(current):
        ranked, projected, lengths, dots = screen(current)
        # The gain of each pair is computed from its 2-by-2 Gram matrix.
        simple = [i for i in ranked if not candidates[i].parameters]
        pairs = []
        for i in dict.fromkeys(ranked[:12] + simple[:12]):
            overlap = (bank[:, i] @ bank - projected[:, i] @ projected) / (lengths[i] * lengths)
            independent = 1 - overlap**2
            gain = dots[i]**2 + (dots - overlap * dots[i])**2 / np.where(independent > 1e-6, independent, np.inf)
            j = np.argmax(gain)
            a, b = candidates[i], candidates[j]
            if current.parameters + a.cost + b.cost <= limit:
                pairs.append((gain[j], i, j))
        best = None
        for _, i, j in sorted(pairs, reverse=True)[:6]:
            trial = refine([*current.atoms, candidates[i], candidates[j]], x, y, 16)
            if trial and (best is None or quality(trial) < quality(best)):
                best = trial
        return best

    def grow(current, count):
        ranked, _, _, _ = screen(current)
        choices = [candidates[i] for i in ranked[:count]]
        best, wave = None, None

        def consider(a):
            nonlocal best, wave
            if current.parameters + a.cost > limit:
                return
            trial = refine([*current.atoms, a], x, y)
            if not trial or trial.loss >= current.loss:
                return
            if best is None or quality(trial) < quality(best):
                best = trial
            if a.wave and (wave is None or trial.loss < wave.loss):
                wave = trial

        for a in choices:
            consider(a)
            if best and best.loss < empty.loss * 1e-12:
                return best
        if wave and len(inputs) <= 5:
            envelopes = inputs[:]
            if len(inputs) == 1:
                envelopes.extend(apply(op, inputs[0]) for op in ("abs", "square"))
            for t in envelopes:
                consider(product(wave.atoms[-1], projection("exp", [t], (0,))))
        return best

    def export(current):
        model = current if full_x is x else refine(current.atoms, full_x, full_y, 8) or current
        active = [a for j, a in enumerate(model.atoms, 1)
                  if abs(model.weights[j]) * np.max(np.abs(model.matrix[:, j])) > 1e-13]
        # Snap insignificant parameters only if the resulting functions still
        # describe the same observations, including points near discontinuities.
        simple = [replace(a, parameters=tuple(0 if abs(v) < 1e-13 else float(number(v))
                                              for v in a.parameters)) for a in active]
        rounded = project(simple, full_x, full_y)
        if rounded and rounded.loss <= model.loss + 1e-13 * empty.loss:
            active = simple
        return (f"Sparse regression ({len(active)})", [a.feature() for a in active],
                sum(a.cost - 1 for a in active))

    starts = [[]]
    if len(inputs) <= 3:
        starts.append([fixed(t) for t in inputs])
        starts.append([*starts[-1], *(fixed(power(t, 2)) for t in inputs),
                       *(product(fixed(a), fixed(b)) for a, b in itertools.combinations(inputs, 2))])
        if len(inputs) == 1:
            starts.append([*starts[-1], fixed(power(inputs[0], 3))])
    for start in starts:
        with np.errstate(all="ignore"):
            current = project(start, x, y)
        if current is None:
            continue
        previous = None
        for _ in range(2 if start else 6):
            with np.errstate(all="ignore"):
                best = grow(current, 6)
                if (previous and not start and len(inputs) <= 5 and len(current.atoms) < 4
                        and (not best or best.loss > empty.loss * 1e-11)):
                    pair = grow_pair(previous)
                    if pair and (not best or quality(pair) < quality(best)):
                        best = pair
                if not best or best.loss >= current.loss * 0.999:
                    break
                if not start:
                    for j in range(len(current.atoms)):
                        if best.loss <= empty.loss * 1e-12:
                            break
                        rest = project(best.atoms[:j] + best.atoms[j+1:], x, y)
                        swap = grow(rest, 3) if rest else None
                        if swap and quality(swap) < quality(best):
                            best = swap
                previous = current
                current = refine(best.atoms, x, y, 20) or best
                candidate = export(current)
            yield candidate
