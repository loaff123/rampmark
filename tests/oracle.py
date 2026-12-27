"""Independent rational partition, brute-force perturbations and opacity sweep."""

from copy import deepcopy
from fractions import Fraction as F
from functools import lru_cache
from itertools import pairwise, product
import json
import math
from pathlib import Path
from random import Random
import subprocess
import sys


SEED = 638017
EPS = 1e-10
TONES = ("black", "white")


def require(ok, reason):
    if not ok:
        raise AssertionError(reason)


def channels(hexcode):
    return tuple(bytes.fromhex(hexcode[1:]))


def linear(byte):
    s = byte / 255
    return s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4


TABLE = [linear(b) for b in range(256)]


def luminance(rgb):
    r, g, b = rgb
    return 0.2126 * TABLE[r] + 0.7152 * TABLE[g] + 0.0722 * TABLE[b]


@lru_cache(maxsize=32768)
def adversary(background, ink, tolerance):
    """Enumerate the full clipped integer cube, including interior colours."""
    box = [range(max(0, c - tolerance), min(255, c + tolerance) + 1)
           for c in background]
    y = luminance(ink) + 0.05
    lowest = 21.0
    for v in product(*box):
        z = luminance(v) + 0.05
        lowest = min(lowest, z / y if z >= y else y / z)
    return lowest


def partition(d, label, tone, alpha):
    """Evaluate every boundary and one interior point of each open interval.

    A channel's unrounded value is affine on each stop pair. Fractions keep
    coincident half-integer crossings exact, even with opposite slopes.
    """
    overlay = 255 * alpha if tone == "white" else 0
    for (x, first), (y, last) in pairwise(d["stops"]):
        lo, hi = max(x, label["start"]), min(y, label["end"])
        if lo > hi:
            continue
        denom = 1000 * (y - x)
        lines = []
        points = {F(lo), F(hi)}
        for u, v in zip(channels(first), channels(last)):
            # Affine form (slope * position + intercept) / denom.
            slope = (v - u) * (1000 - alpha)
            intercept = (overlay + u * (1000 - alpha)) * (y - x) - x * slope
            lines.append((slope, intercept))
            if slope:
                a = slope * lo + intercept
                b = slope * hi + intercept
                for k in range(min(a, b) // denom, max(a, b) // denom + 1):
                    pos = F((2 * k + 1) * denom - 2 * intercept, 2 * slope)
                    if lo < pos < hi:
                        points.add(pos)

        def at(pos):
            p, q = pos.as_integer_ratio()
            return tuple((2 * (s * p + c * q) + denom * q) // (2 * denom * q)
                         for s, c in lines)

        prev = None
        for pt in sorted(points):
            if prev is not None:
                yield prev, pt, False, at((prev + pt) / 2)
            yield pt, pt, True, at(pt)
            prev = pt


def reference(d, tone, alpha):
    result = []
    for label in d["labels"]:
        ink = channels(label["ink"])
        low = 21.0
        failures = []
        inside = False
        for x, y, closed, rgb in partition(d, label, tone, alpha):
            score = adversary(rgb, ink, d["tolerance"])
            low = min(low, score)
            failed = score < label["target"]
            if failed:
                if inside:
                    failures[-1][1] = float(y)
                    failures[-1][3] = closed
                else:
                    failures.append([float(x), float(y), closed, closed])
            inside = failed
        result.append({"ratio": low, "fail": failures})
    return result


def exhaustive(d):
    answer = {}
    for tone in TONES:
        runs = []
        for alpha in range(1001):
            if all(adversary(rgb, channels(label["ink"]), d["tolerance"]) >= label["target"]
                   for label in d["labels"]
                   for _, _, _, rgb in partition(d, label, tone, alpha)):
                if runs and runs[-1][1] == alpha - 1:
                    runs[-1][1] = alpha
                else:
                    runs.append([alpha, alpha])
        answer[tone] = runs
    return answer


def case(colours, inks, tolerance=0):
    stops = [[1000 * i // (len(colours) - 1), "#" + colour]
             for i, colour in enumerate(colours)]
    labels = [dict(name=chr(65 + i), ink="#" + c, start=0, end=1000, target=4.5)
              for i, c in enumerate(inks)]
    return dict(stops=stops, labels=labels, tolerance=tolerance)


def fixtures():
    tiny = [
        case(["8B6F7A", "8C6E7A"], ["FFFFFF"]),  # isolated failure
        case(["8B6B7B", "8C6A7B"], ["000000"]),  # isolated pass
        case(["777777", "777777"], ["FFFFFF", "000000"]),
        case(["858585", "848486"], ["777777"]),
        case(["FCFCFC", "FFFFFF"], ["181818", "111111"], 2),
        case(["000000", "010203"], ["FFFFFF", "EEEEEE"], 1),
        case(["707070", "727272", "737373"], ["FFFFFF", "000000"], 2),
        case(["010203", "020301"], ["777777"], 0),
    ]
    tiny[7]["labels"][0]["target"] = 3
    trials = [(d, "black", 0) for d in tiny]
    rng = Random(SEED)

    def colour():
        return f"#{rng.randrange(1 << 24):06X}"

    for _ in range(128):
        pts = [0, *sorted(rng.sample(range(1, 1000), rng.randrange(4))), 1000]
        labels = []
        for i in range(rng.randint(1, 3)):
            x, y = sorted(rng.sample(range(1001), 2)) if i else [0, 1000]
            labels.append(dict(name=chr(65 + i), ink=rng.choice(["#FFFFFF", "#000000", colour()]),
                               start=x, end=y, target=rng.choice([3, 4.5, 7])))
        d = dict(stops=[[x, colour()] for x in pts], labels=labels, tolerance=rng.randrange(3))
        trials.append((d, rng.choice(TONES), rng.choice([0, 500, 1000, rng.randrange(1001)])))
    return trials, len(tiny)


def check(actual, expected):
    require(len(actual) == len(expected), "labels")
    for got, ref in zip(actual, expected):
        require(math.isfinite(got["ratio"]) and abs(got["ratio"] - ref["ratio"]) <= EPS, "ratio")
        require(len(got["fail"]) == len(ref["fail"]), "components")
        for r, s in zip(got["fail"], ref["fail"]):
            require(len(r) == 4 and all(abs(r[k] - s[k]) <= EPS for k in (0, 1)), "location")
            require(r[2] is s[2] and r[3] is s[3], "endpoint")


def controls(results):
    damages = [
        (0, "labels", lambda a: a.clear()),
        (0, "ratio", lambda a: a[0].update(ratio=4.5)),
        (0, "components", lambda a: a[0]["fail"].clear()),
        (0, "location", lambda a: a[0]["fail"][0].__setitem__(0, 499.9)),
        (0, "endpoint", lambda a: a[0]["fail"][0].__setitem__(2, False)),
        (1, "components", lambda a: a[0].update(fail=[[0, 1000, True, True]])),
        (1, "endpoint", lambda a: a[0]["fail"][0].__setitem__(3, True)),
    ]
    for i, error, mutate in damages:
        broken = deepcopy(results[i])
        mutate(broken)
        try:
            check(broken, results[i])
        except AssertionError as exc:
            require(str(exc) == error, "wrong control")
        else:
            raise AssertionError("missed " + error)
    return len(damages)


def main():
    trials, n = fixtures()
    extra = json.loads(subprocess.check_output(["node", "tests/compare.mjs", "--inputs"], cwd=Path(__file__).resolve().parents[1]))
    trials.extend((d, "black", 0) for d in extra)
    expected = [reference(*trial) for trial in trials]
    require(expected[0][0]["fail"] == [[500, 500, True, True]], "isolated failure")
    require(expected[1][0]["fail"] == [[0, 500, True, False], [500, 1000, False, True]], "isolated pass")
    ranges = [exhaustive(d) for d, _, _ in trials[:n]]
    require(any(len(r[t]) > 1 for r in ranges for t in TONES), "no disconnected runs")
    if sys.argv[1:] == ["--self-test"]:
        print(json.dumps({"referenceOnly": True, "ranges": ranges, "controls": controls(expected)}))
        return
    program = """
    import {audit,solve} from './engine.mjs'
    import {readFileSync} from 'node:fs'
    const [trials,n] = JSON.parse(readFileSync(0,'utf8'))
    console.log(JSON.stringify(trials.map(([d,t,a],i)=>{
      try {
        return [audit(d,t,a).map(({ratio,fail})=>({ratio,fail})),i<n?solve(d).ranges:null]
      } catch(err) {
        console.error(JSON.stringify({i,d,t,a}))
        throw err
      }
    })))
    """
    actual = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", program], cwd=Path(__file__).resolve().parents[1],
        input=json.dumps([trials, n]), text=True, timeout=90))
    for i, ((audit, runs), ref) in enumerate(zip(actual, expected, strict=True)):
        try:
            check(audit, ref)
            if i < n:
                require(runs == ranges[i], "opacity")
        except Exception:
            print(json.dumps({"case": i, "trial": trials[i], "expected": ref, "got": audit,
                              "runs": runs, "referenceRuns": ranges[i] if i < n else None}),
                  file=sys.stderr)
            raise
    print(json.dumps(dict(seed=SEED, randomCases=len(trials)-n-len(extra), paired=len(extra), cases=len(trials),
                          labels=sum(map(len, expected)), tolerance=EPS, exhaustiveCases=n,
                          toneOpacityPairs=2002*n, rejected=controls([a for a, _ in actual]))))


if __name__ == "__main__":
    main()
