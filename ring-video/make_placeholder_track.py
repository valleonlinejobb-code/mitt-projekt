"""Skapar ett eget stand-in-spår (inte en riktig låt) så att videon går att testa utan musikfil.

Spåret är syntetiserat här, så det finns inga rättigheter att bry sig om. Det har trummor, bas,
ackord och ljusa toner, så att man tydligt hör hur filtret öppnas och ljudet växer.
"""
import sys

import numpy as np

import audio_fx

SR = audio_fx.SR


def make(duration=32.0, bpm=124, seed=7):
    rng = np.random.default_rng(seed)
    n = int(duration * SR)
    t = np.arange(n) / SR
    beat = 60.0 / bpm
    L = np.zeros(n, np.float32)
    R = np.zeros(n, np.float32)

    def add(sig, at, pan=0.0, amp=1.0):
        i = int(at * SR)
        if i >= n:
            return
        seg = sig[: n - i] * amp
        L[i:i + len(seg)] += seg * (1 - max(pan, 0))
        R[i:i + len(seg)] += seg * (1 + min(pan, 0))

    def env(m, a=0.002, d=0.15):
        e = np.exp(-np.arange(m) / (d * SR))
        k = int(a * SR)
        e[:k] *= np.linspace(0, 1, k)
        return e

    # Kick: svepande sinus
    m = int(0.32 * SR); tt = np.arange(m) / SR
    kick = np.sin(2 * np.pi * (45 * tt + 75 * (1 - np.exp(-tt * 30)) / 30)) * env(m, 0.001, 0.11)
    # Klapp och hi-hat: brus
    m = int(0.18 * SR); clap = rng.normal(size=m) * env(m, 0.001, 0.045)
    m = int(0.06 * SR); hat = np.diff(rng.normal(size=m + 1)) * env(m, 0.0005, 0.012)
    # Plock: sågtand med många övertoner (hörs bara när filtret är öppet)
    def pluck(freq, dur=0.35):
        m = int(dur * SR); tt = np.arange(m) / SR
        s = sum(np.sin(2 * np.pi * freq * k * tt) / k for k in range(1, 14))
        return s * env(m, 0.002, 0.12) * 0.12
    # Bas: sågtand i låg oktav
    def bass(freq, dur):
        m = int(dur * SR); tt = np.arange(m) / SR
        s = sum(np.sin(2 * np.pi * freq * k * tt) / k for k in range(1, 6))
        return s * env(m, 0.005, dur * 0.7) * 0.35

    scale = [0, 3, 5, 7, 10, 12, 15, 17]  # molltonskala (pentatoniskt)
    root = 55.0  # A1
    bars = int(duration / (4 * beat)) + 1
    prog = [0, 0, 5, 3]  # basrotens rörelse per takt
    for b in range(bars):
        t0 = b * 4 * beat
        r = root * 2 ** (prog[b % 4] / 12)
        for q in range(4):
            tb = t0 + q * beat
            add(kick, tb, 0, 0.9)
            if q in (1, 3):
                add(clap, tb, 0.1, 0.45)
            for e in range(2):
                add(hat, tb + e * beat / 2 + beat / 4, -0.2 if e else 0.2, 0.22)
            add(bass(r, beat * 0.95), tb + beat / 2, 0, 0.9)
        for k in range(16):
            step = scale[(k * 3 + b * 2) % len(scale)]
            add(pluck(r * 4 * 2 ** (step / 12)), t0 + k * beat / 4, (-0.4 if k % 2 else 0.4), 1.0)
    out = np.stack([L, R], axis=1)
    out = np.tanh(out * 1.1)
    out *= 0.85 / np.abs(out).max()
    return out.astype(np.float32)


if __name__ == "__main__":
    dest = sys.argv[1] if len(sys.argv) > 1 else "placeholder_track.wav"
    audio_fx.save_wav(dest, make())
    print("sparade", dest)
