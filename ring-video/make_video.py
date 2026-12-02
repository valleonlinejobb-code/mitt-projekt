#!/usr/bin/env python3
"""Neonringar där en rad bollar tar sig igenom ring efter ring. Ljudet blir högre och klarare för varje ring.

Exempel:
    python make_video.py --audio vem_ar_som_oss.mp3 --start 45 --duration 30 --out ringar.mp4
    python make_video.py                      # utan --audio används ett eget stand-in-spår
"""
import argparse
import math
import os
import subprocess
import sys
import tempfile

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

import audio_fx

FONTS = [
    "/usr/share/fonts/opentype/inter/Inter-Bold.otf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
]


def find_font(user_font=None):
    for p in ([user_font] if user_font else []) + FONTS:
        if p and os.path.exists(p):
            return p
    return None


def schedule(n, t0, t1, k=2.2):
    """Tider då ledarbollen tar sig igenom ring 0..n-1. Tempot ökar: få ringar per sekund först, många på slutet."""
    i = (np.arange(n) + 0.5) / n
    return t0 + (t1 - t0) * np.log1p(i * (math.exp(k) - 1)) / k


def snap_milestones(T, onsets, every=10, window=0.1):
    """Flyttar varje tionde passage till närmaste slag i musiken (max +-0,1 s). Tiderna mellan dem sträcks om."""
    if len(onsets) == 0:
        return T
    xs, ys = [0], [T[0]]
    for m in range(every - 1, len(T) - 1, every):
        j = int(np.argmin(np.abs(onsets - T[m])))
        cand = onsets[j] if abs(onsets[j] - T[m]) <= window else T[m]
        if cand > ys[-1] + 0.05:
            xs.append(m)
            ys.append(float(cand))
    xs.append(len(T) - 1)
    ys.append(max(float(T[-1]), ys[-1] + 0.05))
    return np.interp(np.arange(len(T)), xs, ys)


def theta_lead(tau):
    """Ledarbollens vinkel: svänger i en båge uppåt i bild, så att bollen hela tiden syns."""
    tau = np.maximum(tau, 0.0)
    return -math.pi / 2 + 0.62 * np.sin(1.9 * tau) + 0.22 * np.sin(4.3 * tau + 1.0)


class Scene:
    def __init__(self, W, H, balls, delay, T, seed):
        self.W, self.H, self.B, self.delay = W, H, balls, delay
        sc = W / 1080.0
        self.sc = sc
        self.cx, self.cy = W / 2, H * 0.52
        self.R0, self.sp = 170 * sc, 8 * sc
        self.T = T
        self.N = len(T)
        self.R = self.R0 + self.sp * np.arange(self.N)
        rng = np.random.default_rng(seed)
        # Vinkelfart för varje rings glipa: nära bollens egen fart, så att glipan följer bollen vid passagen
        grid = np.linspace(0, T[-1] + 3, 4000)
        th = theta_lead(grid)
        dth = np.gradient(th, grid)
        ball_w = np.interp(T, grid, dth)
        self.omega = ball_w + rng.choice([-1, 1], self.N) * rng.uniform(0.35, 0.9, self.N)
        self.c = theta_lead(T)  # glipans vinkel vid passagen
        self.w_open = rng.uniform(0.5, 1.0, self.N)  # halv bredd efter att ringen brutits upp
        self.w0 = 0.42
        self.rng = rng

    def lead_state(self, tau):
        """Position (x, y) för en boll som är tau sekunder efter ledarbollens start."""
        T, R = self.T, self.R
        th = float(theta_lead(tau))
        k = int(np.searchsorted(T, tau, side="right"))  # antal ringar som är passerade
        if k >= self.N:
            r = R[-1] + (tau - T[-1]) * 1400 * self.sc
        else:
            ts, ps = (T[k - 1], R[k - 1]) if k > 0 else (0.0, self.R0 - 130 * self.sc)
            u = np.clip((tau - ts) / max(T[k] - ts, 1e-3), 0, 1)
            r = ps + (R[k] - ps) * u ** 2.2
        return self.cx + r * math.cos(th), self.cy + r * math.sin(th)


def hsv_colors(n, base_hue, spread=0.13):
    h = ((base_hue + spread * np.arange(n) / max(n - 1, 1)) % 1.0) * 179
    hsv = np.stack([h, np.full(n, 255.0), np.full(n, 255.0)], axis=1).astype(np.uint8)[:, None, :]
    return cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)[:, 0, :].astype(np.float32)


class Text:
    def __init__(self, font_path, scale):
        self.fp, self.sc, self.cache = font_path, scale, {}

    def patch(self, text, size, color):
        key = (text, size, color)
        if key not in self.cache:
            size_px = max(8, int(size * self.sc))
            try:
                font = ImageFont.truetype(self.fp, size_px) if self.fp else ImageFont.load_default()
            except OSError:
                font = ImageFont.load_default()
            l, t, r, b = font.getbbox(text)
            img = Image.new("L", (r - l + 8, b - t + 8), 0)
            ImageDraw.Draw(img).text((4 - l, 4 - t), text, fill=255, font=font)
            self.cache[key] = (np.asarray(img, np.float32) / 255.0, np.array(color[::-1], np.float32))
        return self.cache[key]

    def draw(self, frame, text, size, color, cx, cy, alpha=1.0):
        a, col = self.patch(text, size, color)
        h, w = a.shape
        x0, y0 = int(cx - w / 2), int(cy - h / 2)
        xa, ya = max(x0, 0), max(y0, 0)
        xb, yb = min(x0 + w, frame.shape[1]), min(y0 + h, frame.shape[0])
        if xb <= xa or yb <= ya:
            return
        aa = a[ya - y0:yb - y0, xa - x0:xb - x0, None] * alpha
        roi = frame[ya:yb, xa:xb].astype(np.float32)
        frame[ya:yb, xa:xb] = (roi * (1 - aa) + col * aa).astype(np.uint8)


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def render_frame(S, t, dur, text, particles):
    W, H, sc = S.W, S.H, S.sc
    ring_layer = np.zeros((H, W, 3), np.uint8)
    T = S.T
    passed = int(np.searchsorted(T, t, side="right"))
    base_hue = 0.93 + 0.78 * min(t / dur, 1.0)
    cols = hsv_colors(S.N, base_hue)
    thick = max(1, int(round(2.6 * sc)))
    since = t - T
    for i in range(S.N):
        s = since[i]
        if s >= 0:
            hw = S.w0 + (S.w_open[i] - S.w0) * ease(s / 0.22)
            g = S.c[i]
        else:
            hw, g = S.w0, S.c[i] + S.omega[i] * s
        col = cols[i]
        th = thick
        if 0 <= s < 0.18:  # ringen blixtrar till när bollen gått igenom
            k = 0.65 * (1 - s / 0.18)
            col = col * (1 - k) + 255 * k
            th = thick + max(1, int(2 * sc))
        a0 = math.degrees(g + hw)
        a1 = math.degrees(g - hw) + 360.0
        cv2.ellipse(ring_layer, (int(S.cx), int(S.cy)), (int(S.R[i]), int(S.R[i])), 0, a0, a1,
                    tuple(float(c) for c in col), th, cv2.LINE_AA)
    fin = None
    if particles is not None and t >= particles["t0"]:
        fin = t - particles["t0"]
        ring_layer = (ring_layer * (1 - ease(fin / 1.1))).astype(np.uint8)  # ringarna tonar bort efter sista passagen
    glow = cv2.GaussianBlur(ring_layer, (0, 0), 7 * sc)
    frame = cv2.addWeighted(ring_layer, 1.0, glow, 0.85, 0)

    # Bollar med svans
    ball_layer = np.zeros_like(frame)
    br = max(3, int(11 * sc))
    for k in range(S.B):
        tau = t - k * S.delay
        for j in range(6, -1, -1):
            x, y = S.lead_state(max(tau - j * 0.014, 0.0))
            f = 1.0 - j / 7.0
            c = int(255 * f)
            cv2.circle(ball_layer, (int(x), int(y)), max(1, int(br * (0.45 + 0.55 * f))), (c, c, c), -1, cv2.LINE_AA)
    bglow = cv2.GaussianBlur(ball_layer, (0, 0), 6 * sc)
    frame = cv2.add(cv2.add(frame, ball_layer), (bglow * 0.9).astype(np.uint8))

    # Slutexplosion
    if fin is not None:
        d = fin
        if d < 0.3:
            frame = cv2.add(frame, np.full_like(frame, int(95 * (1 - d / 0.3))))  # kort ljusglimt
        pos = particles["p0"] + particles["v"] * (1 - np.exp(-d * 2.2)) / 2.2
        fade = max(0.0, 1 - d / 1.4)
        for (x, y), cc in zip(pos, particles["c"]):
            cv2.circle(frame, (int(x), int(y)), max(1, int(4 * sc)),
                       tuple(int(v * fade) for v in cc), -1, cv2.LINE_AA)

    # Texter
    remaining = S.N - passed
    text.draw(frame, f"{remaining:,}".replace(",", " "), 118, (150, 150, 150), S.cx, S.cy - 8 * sc, 0.55)
    if passed >= 10:
        last_ms = T[(passed // 10) * 10 - 1]
        age = t - last_ms
        if 0 <= age < 0.9:
            text.draw(frame, f"STREAK x{(passed // 10) * 10}", 34, (232, 70, 150), S.cx, S.cy + 92 * sc,
                      1.0 - ease((age - 0.5) / 0.4))
    return frame


def main():
    ap = argparse.ArgumentParser(description="Ringvideo med ljud som växer för varje ring")
    ap.add_argument("--audio", help="ljudfil (mp3/wav/m4a). Utan den används ett eget stand-in-spår")
    ap.add_argument("--start", type=float, default=0.0, help="sekund i låten där klippet börjar")
    ap.add_argument("--duration", type=float, default=30.0, help="videons längd i sekunder")
    ap.add_argument("--drop", type=float, help="sekund i låten där refrängen/droppen börjar. Då landar videons final (sista bollen genom, full klarhet) exakt där, och --start räknas ut automatiskt")
    ap.add_argument("--width", type=int, default=1080, help="bredd i pixlar (höjd blir 16:9 stående)")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--balls", type=int, default=5)
    ap.add_argument("--seed", type=int, default=3)
    ap.add_argument("--curve", type=float, default=0.7, help="lägre = ljudet växer tidigare")
    ap.add_argument("--font", help="sökväg till egen typsnittsfil")
    ap.add_argument("--no-snap", action="store_true", help="passa inte in milstolpar på musikens slag")
    ap.add_argument("--silent", action="store_true", help="gör en video helt utan ljud, så att du lägger på låten själv i TikTok eller CapCut")
    ap.add_argument("--audio-only", action="store_true", help="gör bara det bearbetade ljudet (.m4a), utan bilder")
    ap.add_argument("--out", default="ringar.mp4")
    a = ap.parse_args()

    W = a.width - a.width % 2
    H = int(round(W * 16 / 9 / 2)) * 2
    D, fps = a.duration, a.fps
    delay = 0.22

    # Ljud in
    if a.silent:
        src = np.zeros((int(D * audio_fx.SR), 2), np.float32)
    elif a.audio:
        if a.drop is not None:
            a.start = max(0.0, a.drop - (D - 1.7))  # sista bollen går igenom 1,7 s före slutet
            print(f"--drop {a.drop:.1f} s: klippet börjar vid {a.start:.1f} s i låten")
        src = audio_fx.load_audio(a.audio, a.start, D)
        if np.abs(src).max() < 1e-4:
            sys.exit("Ljudklippet är tomt. Kontrollera --start och att filen innehåller ljud.")
    else:
        import make_placeholder_track
        src = make_placeholder_track.make(duration=D)
        print("Ingen --audio angiven: använder eget stand-in-spår.")

    # Schema för passagerna. Sista bollen ska vara igenom senast 1,7 s före slutet.
    sc = W / 1080.0
    cy = H * 0.52
    n_rings = int((cy - 30 * sc - 170 * sc) / (8 * sc)) + 1
    t0, t1 = 1.4, D - 1.7 - (a.balls - 1) * delay
    T = schedule(n_rings, t0, t1)
    if not a.no_snap and not a.silent:
        T = snap_milestones(T, audio_fx.onset_times(src))
    print(f"{n_rings} ringar, {a.balls} bollar, {W}x{H}, {D:.0f} s, första passage {T[0]:.2f} s, sista {T[-1]:.2f} s")

    # Framstegskurva för ljudet: andel av alla passager (alla bollar) som skett
    grid = np.arange(0, D + 0.01, 0.01)
    done = sum(np.searchsorted(T + k * delay, grid, side="right") for k in range(a.balls))
    prog = (done / (a.balls * n_rings)) ** a.curve
    milestones = T[9::10]
    out_audio = None if a.silent else audio_fx.process(src, grid, prog, milestones)

    if a.audio_only:
        peak = audio_fx.encode_aac_safe(out_audio, a.out)
        print(f"Klart: {a.out} (topp {20 * math.log10(max(peak, 1e-9)):.1f} dBFS)")
        return

    # Bild
    S = Scene(W, H, a.balls, delay, T, a.seed)
    text = Text(find_font(a.font), sc)
    rng = np.random.default_rng(a.seed + 1)
    t_end = T[-1] + (a.balls - 1) * delay
    ex, ey = S.lead_state(T[-1] + (a.balls - 1) * 0.0 + 0.06)
    ang = rng.uniform(0, 2 * math.pi, 90)
    spd = rng.uniform(250, 900, 90) * sc
    particles = {"t0": t_end, "p0": np.tile([ex, ey], (90, 1)).astype(np.float32),
                 "v": np.stack([np.cos(ang), np.sin(ang)], 1) * spd[:, None],
                 "c": [tuple(int(v) for v in hsv_colors(1, rng.uniform(0, 1))[0]) for _ in range(90)]}

    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, "audio.m4a")
        if a.silent:
            audio_in, audio_out = [], ["-an"]
            print("Tider att passa låten mot (sekunder):")
            print(f"  första ringen igenom: {T[0]:.1f} | tionde: {T[9]:.1f} | femtionde: {T[49]:.1f} | sista bollen igenom (final): {t_end:.1f}")
        else:
            peak = audio_fx.encode_aac_safe(out_audio, wav)
            print(f"Ljudets högsta topp efter kodning: {20 * math.log10(max(peak, 1e-9)):.1f} dBFS")
            audio_in, audio_out = ["-i", wav], ["-c:a", "copy", "-shortest"]
        cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}",
               "-r", str(fps), "-i", "-", *audio_in, "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-maxrate", "12M", "-bufsize", "24M",
               "-pix_fmt", "yuv420p", *audio_out, "-movflags", "+faststart", a.out]
        ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        total = int(D * fps)
        for f in range(total):
            frame = render_frame(S, f / fps, D, text, particles)
            ff.stdin.write(frame.tobytes())
            if f % (fps * 3) == 0:
                print(f"  bild {f}/{total}", flush=True)
        ff.stdin.close()
        if ff.wait() != 0:
            sys.exit("ffmpeg misslyckades")
    print("Klart:", a.out)


if __name__ == "__main__":
    main()
