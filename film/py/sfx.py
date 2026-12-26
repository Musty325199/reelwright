"""Procedural sound effects (no downloads, no licences). All return float32 mono arrays at 44100 Hz."""
import numpy as np

SR = 44100


def _t(d):
    return np.linspace(0, d, int(SR * d), endpoint=False)


def _env(n, a=0.005, r=0.1):
    e = np.ones(n)
    na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na)
    e[-nr:] *= np.linspace(1, 0, nr)
    return e


def whoosh(d=0.45, seed=1):
    rng = np.random.default_rng(seed)
    n = int(SR * d)
    x = rng.standard_normal(n)
    # sweep a moving low-pass by blending smoothed copies
    k = np.linspace(0, 1, n)
    out = np.zeros(n)
    for w in (4, 16, 64, 256):
        c = np.convolve(x, np.ones(w) / w, mode="same")
        centre = {4: 0.85, 16: 0.65, 64: 0.45, 256: 0.25}[w]
        out += c * np.exp(-((k - centre) ** 2) / 0.04)
    out *= np.sin(np.pi * k) ** 1.5
    return (0.8 * out / (np.abs(out).max() + 1e-9)).astype(np.float32)


def pop(d=0.12):
    t = _t(d)
    f = 900 * np.exp(-t * 18) + 180
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 30)
    return (0.8 * x).astype(np.float32)


def impact(d=0.7, seed=2):
    t = _t(d)
    rng = np.random.default_rng(seed)
    f = 70 * np.exp(-t * 3) + 38
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6)
    hit = rng.standard_normal(len(t)) * np.exp(-t * 40) * 0.5
    return np.tanh(1.8 * (body + hit)).astype(np.float32) * 0.9


def ding(d=0.9):
    t = _t(d)
    x = (np.sin(2 * np.pi * 1318.5 * t) + 0.6 * np.sin(2 * np.pi * 1760 * t) + 0.3 * np.sin(2 * np.pi * 2637 * t))
    return (0.45 * x * np.exp(-t * 5) * _env(len(t), 0.002, 0.05)).astype(np.float32)


def womp(d=1.0):
    t = _t(d)
    f = 311 * (1 - 0.35 * np.minimum(t / d, 1)) * (1 + 0.012 * np.sin(2 * np.pi * 6 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(k * ph) / k for k in (1, 2, 3, 4, 5))
    x = np.convolve(x, np.ones(6) / 6, mode="same")
    return (0.32 * x * _env(len(t), 0.02, 0.25)).astype(np.float32)


def boing(d=0.6):
    t = _t(d)
    f = 260 + 220 * np.sin(2 * np.pi * 7 * t) * np.exp(-t * 4)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5)
    return (0.6 * x * _env(len(t), 0.003, 0.05)).astype(np.float32)


def rewind(d=0.5, seed=3):
    rng = np.random.default_rng(seed)
    t = _t(d)
    f = 300 + 1700 * (t / d) ** 2
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.35 + rng.standard_normal(len(t)) * 0.12
    return (x * _env(len(t), 0.01, 0.12)).astype(np.float32) * 0.8


LIBRARY = {"whoosh": whoosh, "pop": pop, "impact": impact, "ding": ding,
           "womp": womp, "boing": boing, "rewind": rewind}


def get(name):
    return LIBRARY[name]()


# ---- v2 comedy sounds -------------------------------------------------------
def airhorn(d=0.9):
    t = _t(d)
    f = 440 * (1 + 0.003 * np.sin(2 * np.pi * 9 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(k * ph) / k ** 0.6 for k in (1, 2, 3, 4, 5, 6))
    x += 0.8 * sum(np.sin(k * 2 * np.pi * np.cumsum(f * 1.5) / SR) / k for k in (1, 2, 3))
    g = np.where(t < 0.28, 1, np.where(t < 0.34, 0, 1)) * np.where(t > 0.34, 1, 1)
    env = _env(len(t), 0.01, 0.12) * g
    return np.tanh(0.5 * x * env).astype(np.float32) * 0.55


def boom(d=1.0):
    """vine-boom style: low thump + decaying sub"""
    t = _t(d)
    f = 55 * np.exp(-t * 1.6) + 32
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2)
    rng = np.random.default_rng(7)
    x += rng.standard_normal(len(t)) * np.exp(-t * 55) * 0.6
    return np.tanh(2.4 * x).astype(np.float32) * 0.9


def scratch(d=0.55):
    rng = np.random.default_rng(5)
    t = _t(d)
    f = 900 + 700 * np.sin(2 * np.pi * 7 * t) * (1 - t / d)
    x = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.5 + rng.standard_normal(len(t)) * 0.25
    x = np.convolve(x, np.ones(3) / 3, mode="same")
    return (x * _env(len(t), 0.005, 0.1) * 0.55).astype(np.float32)


def slide(d=0.7):
    t = _t(d)
    f = 1900 * np.exp(-t * 3.2) + 250
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.5)
    return (0.5 * x * _env(len(t), 0.005, 0.08)).astype(np.float32)


def honk(d=0.45):
    t = _t(d)
    f = 330 * (1 + 0.04 * np.sin(2 * np.pi * 18 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(k * ph) / k for k in (1, 2, 3, 4, 5, 6, 7))
    x = np.tanh(1.3 * x)
    return (0.4 * x * _env(len(t), 0.01, 0.06)).astype(np.float32)


def click(d=0.12):
    t = _t(d)
    return (0.8 * np.sin(2 * np.pi * 2200 * t) * np.exp(-t * 60)).astype(np.float32)


def sparkle(d=0.6):
    t = _t(d)
    x = sum(np.sin(2 * np.pi * f * t) * np.exp(-(t - o) * 9) * (t >= o)
            for f, o in ((1568, 0.0), (2093, 0.07), (2637, 0.14), (3136, 0.21)))
    return (0.3 * x).astype(np.float32)


LIBRARY.update({"airhorn": airhorn, "boom": boom, "scratch": scratch, "slide": slide, "honk": honk,
                "click": click, "sparkle": sparkle})
