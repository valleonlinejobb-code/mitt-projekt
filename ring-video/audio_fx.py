"""Ljudmotor: gör en låt högre och bättre för varje ring som bollarna tar sig igenom.

Allt som ändras styrs av en enda kurva, progress p(t) mellan 0 och 1:
  1. Klarhet: ett lågpassfilter öppnas från 300 Hz (dovt, som genom en vägg) till fullt ljud.
  2. Volym: från cirka -10 dB till full nivå, plus en liten extra knuff vid varje milstolpe.
  3. Bredd: börjar i mono och blir stereo.
  4. Punch och luft: bas och höga toner läggs till gradvis, och en mjuk begränsare limmar ihop ljudet.
"""
import subprocess

import numpy as np
from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d
from scipy.signal import butter, sosfilt

SR = 44100
CUTOFFS = np.geomspace(300, 20000, 8)  # lågpassfilterstegen, jämnt fördelade för örat


def load_audio(path, start=0.0, duration=30.0):
    """Läser valfri ljudfil (mp3, wav, m4a ...) som stereo med exakt längd, tystnad fylls på."""
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{start}", "-t", f"{duration}", "-i", str(path),
           "-vn", "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    a = np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
    n = int(round(duration * SR))
    if len(a) < n:
        a = np.vstack([a, np.zeros((n - len(a), 2), np.float32)])
    return a[:n]


def save_wav(path, a):
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", str(path)]
    subprocess.run(cmd, input=np.ascontiguousarray(a, np.float32).tobytes(), check=True)


def onset_times(a, hop=512, win=1024):
    """Hittar tidpunkter där något slås an i ljudet (trummor, toner), för att kunna passa in milstolpar på takten."""
    x = a.mean(axis=1)
    n = (len(x) - win) // hop
    if n < 8:
        return np.array([])
    idx = np.arange(win)[None, :] + hop * np.arange(n)[:, None]
    mag = np.abs(np.fft.rfft(x[idx] * np.hanning(win)[None, :], axis=1))
    flux = np.maximum(0, np.diff(mag, axis=0)).sum(axis=1)
    flux = (flux - flux.mean()) / (flux.std() + 1e-9)
    peaks = [i for i in range(3, len(flux) - 3)
             if flux[i] > 1.0 and flux[i] == flux[i - 3:i + 4].max()]
    return (np.array(peaks) + 1) * hop / SR


def _lowpass(x, fc):
    if fc >= 19000:
        return x
    sos = butter(4, fc, btype="low", fs=SR, output="sos")
    return sosfilt(sos, x, axis=0).astype(np.float32)


def process(a, prog_t, prog_v, milestones, floor_db=-10.0):
    """Tillämpar förbättringen. prog_t/prog_v är kurvan p(t), milestones är tider för extra knuffar."""
    n = len(a)
    t = np.arange(n) / SR
    p = np.clip(np.interp(t, prog_t, prog_v), 0, 1).astype(np.float32)[:, None]

    # Bredd: mitt/sida. Börjar i mono, blir full stereo.
    mid, side = (a[:, :1] + a[:, 1:]) / 2, (a[:, :1] - a[:, 1:]) / 2
    x = np.hstack([mid + side * p ** 1.2, mid - side * p ** 1.2])

    # Klarhet: korsblandning mellan lågpassfiltrerade versioner (filtret "öppnas")
    versions = np.stack([_lowpass(x, fc) for fc in CUTOFFS])  # (M, n, 2)
    pos = np.clip(p[:, 0], 0, 1) ** 0.85 * (len(CUTOFFS) - 1)
    lo = np.minimum(np.floor(pos).astype(int), len(CUTOFFS) - 2)
    fr = (pos - lo)[:, None].astype(np.float32)
    rows = np.arange(n)
    y = versions[lo, rows] * (1 - fr) + versions[lo + 1, rows] * fr
    del versions

    # Punch och luft: tillför bas och höga toner i takt med framstegen
    bass = sosfilt(butter(2, 160, btype="low", fs=SR, output="sos"), x, axis=0).astype(np.float32)
    air = sosfilt(butter(2, 6000, btype="high", fs=SR, output="sos"), x, axis=0).astype(np.float32)
    y = y + bass * (0.40 * p) + air * (0.50 * p ** 1.3)

    # Volym: -22 dB upp till 0 dB, plus korta knuffar vid milstolpar
    gain_db = floor_db * (1 - p[:, 0] ** 0.75)
    for m in milestones:
        d = t - m
        gain_db = gain_db + np.where(d >= 0, 1.8 * np.exp(-np.maximum(d, 0) / 0.14), 0.0)
    y = y * (10 ** (gain_db / 20))[:, None].astype(np.float32)

    # Limning: mjuk begränsare som kramar ihop ljudet allt mer
    drive = 1.0 + 0.9 * p
    y = np.tanh(y * drive) / np.tanh(drive)

    # Nivå: slutet ska ligga på en fast, tydlig volym (RMS cirka -10 dBFS), sedan jämnar begränsaren ut topparna
    tail = y[int(n * 0.85):]
    rms_tail = float(np.sqrt((tail ** 2).mean())) if len(tail) else 1.0
    y = y * min(0.32 / max(rms_tail, 1e-6), 20.0)
    y = limiter(y)

    # Mjuk in- och uttoning
    fi, fo = int(0.12 * SR), int(0.45 * SR)
    y[:fi] *= np.linspace(0, 1, fi)[:, None]
    y[-fo:] *= np.linspace(1, 0, fo)[:, None]
    return y.astype(np.float32)


def limiter(y, ceiling=0.72, look_ms=4.0, release_ms=60.0):
    """Begränsare med framförhållning: sänker kort volymen precis före en topp och släpper långsamt, så det inte knastrar."""
    look = int(look_ms / 1000 * SR)
    rel = int(release_ms / 1000 * SR)
    env = maximum_filter1d(np.abs(y).max(axis=1), size=2 * look + 1)
    g = np.minimum(1.0, ceiling / np.maximum(env, 1e-9))
    g = uniform_filter1d(g, size=2 * look + 1)
    g = uniform_filter1d(minimum_filter1d(g, size=rel), size=rel)
    g = np.minimum(g, np.minimum(1.0, ceiling / np.maximum(env, 1e-9)) * 1.0 + 1e-9)
    return np.clip(y * g[:, None], -0.85, 0.85).astype(np.float32)


def decode_peak(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"],
                         check=True, capture_output=True).stdout
    return float(np.abs(np.frombuffer(raw, np.float32)).max())


def encode_aac_safe(a, path, ceiling=0.97, bitrate="192k"):
    """Kodar till AAC och kontrollerar den avkodade toppen. AAC kan överskrida 0 dB, så vid behov sänks nivån och det kodas om."""
    peak = 0.0
    for _ in range(4):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                        "-c:a", "aac", "-b:a", bitrate, str(path)],
                       input=np.ascontiguousarray(a, np.float32).tobytes(), check=True)
        peak = decode_peak(path)
        if peak <= ceiling:
            break
        a = a * (ceiling * 0.98 / peak)
    return peak


def report(a, label=""):
    """Mäter hur ljudet ändras sekund för sekund: volym (dB) och nivå på höga toner över 4 kHz (dB)."""
    rows = []
    for s in range(0, len(a) // SR):
        seg = a[s * SR:(s + 1) * SR].mean(axis=1)
        rms = 20 * np.log10(max(np.sqrt((seg ** 2).mean()), 1e-9))
        spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) ** 2
        f = np.fft.rfftfreq(len(seg), 1 / SR)
        hf = 10 * np.log10(max(spec[f > 4000].sum() / len(seg) ** 2, 1e-12))  # höga toner, absolut nivå i dB
        rows.append((s, rms, hf))
    return rows
