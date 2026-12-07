"""Synthesises every sound in the game, so there are no licences to track.

    python art/audio/make_sounds.py

Writes mono 16-bit WAV files to public/audio/. Replace any file with a recorded
one of the same name and the game will use it.
"""
import math
import random
import shutil
import struct
import subprocess
import wave
from pathlib import Path

RATE = 22050
OUT = Path(__file__).resolve().parents[2] / "public" / "audio"
rng = random.Random(7)


def silence(seconds):
    return [0.0] * int(seconds * RATE)


def mix(target, source, at=0.0, gain=1.0, loop=False):
    """Add `source` into `target`. With loop=True tails wrap round, so music loops cleanly."""
    start = int(at * RATE)
    n = len(target)
    for i, v in enumerate(source):
        j = start + i
        if loop:
            j %= n
        elif j >= n:
            break
        target[j] += v * gain


def tone(freq, seconds, decay=6.0, attack=0.005, shape="sine", slide=0.0):
    out, phase = [], 0.0
    n = int(seconds * RATE)
    for i in range(n):
        t = i / RATE
        f = freq * (1 + slide * t / seconds)
        phase += f / RATE
        x = phase % 1.0
        if shape == "sine":
            v = math.sin(2 * math.pi * x)
        elif shape == "triangle":
            v = 4 * abs(x - 0.5) - 1
        else:  # soft sawtooth, for horns
            v = sum(math.sin(2 * math.pi * x * k) / k for k in (1, 2, 3, 4, 5)) * 0.6
        env = min(1.0, t / attack) * math.exp(-decay * t) * min(1.0, (n - i) / (0.01 * RATE))
        out.append(v * env)
    return out


def noise(seconds, decay=30.0, low=0.5, high=0.0, attack=0.001):
    """Filtered noise. `low` closer to 0 is duller; `high` removes rumble."""
    out, lp, slow = [], 0.0, 0.0
    n = int(seconds * RATE)
    for i in range(n):
        t = i / RATE
        lp += low * (rng.uniform(-1, 1) - lp)
        slow += high * (lp - slow)
        env = min(1.0, t / attack) * math.exp(-decay * t) * min(1.0, (n - i) / (0.01 * RATE))
        out.append((lp - slow) * env)
    return out


def save(name, samples, peak=0.8):
    top = max(abs(v) for v in samples) or 1.0
    data = b"".join(struct.pack("<h", int(v / top * peak * 32767)) for v in samples)
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(data)
    print(f"{name:14s} {len(samples) / RATE:5.1f}s {len(data) / 1024:7.0f} KB")


# ---------- effects ----------

def effects():
    s = silence(0.08)
    mix(s, tone(900, 0.07, 55))
    save("click", s, 0.4)

    s = silence(0.4)  # a heavy block set down
    mix(s, tone(110, 0.3, 14, slide=-0.4))
    mix(s, noise(0.18, 28, 0.25), gain=0.8)
    save("place", s)

    s = silence(0.2)
    mix(s, noise(0.05, 90, 0.9, 0.2))
    mix(s, tone(420, 0.14, 35, shape="triangle"), gain=0.7)
    save("hammer", s, 0.6)

    s = silence(1.0)  # rising chime
    for i, f in enumerate((523.25, 659.25, 783.99, 1046.5)):
        mix(s, tone(f, 0.6, 5, shape="triangle"), i * 0.09)
    save("complete", s, 0.6)

    s = silence(0.3)  # axe into wood
    mix(s, noise(0.09, 45, 0.45, 0.05))
    mix(s, tone(170, 0.2, 22, slide=-0.3), gain=0.9)
    save("chop", s, 0.65)

    s = silence(0.35)  # pick on stone
    mix(s, noise(0.05, 80, 0.95, 0.4))
    for f, g in ((1870, 0.5), (2630, 0.3), (3910, 0.2)):
        mix(s, tone(f, 0.25, 18), gain=g)
    save("mine", s, 0.5)

    s = silence(0.4)  # blade on blade
    mix(s, noise(0.07, 40, 0.9, 0.35), gain=0.8)
    for f, g in ((1240, 0.6), (1985, 0.45), (3120, 0.3)):
        mix(s, tone(f, 0.35, 12, shape="triangle"), 0.015, g)
    save("sword", s, 0.6)

    s = silence(0.4)  # bowstring then flight
    mix(s, tone(190, 0.2, 20, shape="triangle", slide=-0.5))
    mix(s, noise(0.28, 9, 0.35, 0.15, attack=0.08), 0.05, 0.9)
    save("bow", s, 0.55)

    s = silence(2.2)  # howl: up, hold, fall
    phase = 0.0
    for i in range(len(s)):
        t = i / RATE
        if t < 0.45:
            f = 300 + 300 * (t / 0.45)
        elif t < 1.4:
            f = 600 + 12 * math.sin(2 * math.pi * 5 * t)
        else:
            f = 600 - 260 * ((t - 1.4) / 0.8)
        phase += f / RATE
        env = min(1.0, t / 0.25) * min(1.0, max(0.0, (2.15 - t) / 0.6))
        s[i] = (math.sin(2 * math.pi * phase) + 0.25 * math.sin(4 * math.pi * phase)) * env
    save("wolf_howl", s, 0.5)

    s = silence(2.4)  # war horn, two blasts
    for at, length, f in ((0.0, 0.7, 146.8), (0.8, 1.5, 196.0)):
        for detune in (1.0, 1.006):
            mix(s, tone(f * detune, length, 0.8, attack=0.12, shape="saw"), at)
    save("raid_horn", s, 0.7)

    # Phase 8.1 new SFX
    s = silence(0.45)  # wild boar grunt / charge
    mix(s, tone(125, 0.32, 9.0, attack=0.015, shape="saw", slide=-0.35), 0.0, 0.85)
    mix(s, tone(92, 0.28, 11.0, attack=0.02, shape="triangle", slide=-0.25), 0.04, 0.7)
    mix(s, noise(0.22, 18.0, 0.3, 0.05), 0.02, 0.5)
    save("boar_grunt", s, 0.65)

    s = silence(1.8)  # river trader boat bell (two warm brass rings)
    for at in (0.0, 0.42):
        for f, g in ((587.3, 0.7), (1174.6, 0.35), (1618.0, 0.22)):
            mix(s, tone(f, 1.2, 3.2, attack=0.008), at, g)
    save("boat_bell", s, 0.55)

    s = silence(0.55)  # barter / trade chime
    for i, f in enumerate((880.0, 1174.6, 1568.0)):
        mix(s, tone(f, 0.32, 10.0, shape="triangle"), i * 0.075, 0.55)
    save("trade_coin", s, 0.55)

    s = silence(0.85)  # warm herbal heal chime
    for i, f in enumerate((523.25, 659.25, 783.99, 987.77)):
        mix(s, tone(f, 0.55, 5.5, attack=0.02), i * 0.08, 0.45)
    save("heal_chime", s, 0.5)

    s = silence(0.32)  # wooden gate latch/creak
    mix(s, tone(210, 0.24, 14.0, shape="saw", slide=0.22), 0.0, 0.5)
    mix(s, noise(0.14, 24.0, 0.35, 0.08), 0.02, 0.45)
    save("gate_creak", s, 0.45)


def seamless_noise(seconds, low=0.07, high=0.015, fade_sec=2.5):
    """Click-free, gapless looping filtered noise via equal-power tail-to-head crossfade."""
    n = int(seconds * RATE)
    fade_n = int(fade_sec * RATE)
    total = n + fade_n
    raw, lp, slow = [], 0.0, 0.0
    # Warm up filter for 1s so initial transient is gone
    for _ in range(RATE):
        lp += low * (rng.uniform(-1, 1) - lp)
        slow += high * (lp - slow)
    for _ in range(total):
        lp += low * (rng.uniform(-1, 1) - lp)
        slow += high * (lp - slow)
        raw.append(lp - slow)

    out = raw[:n]
    tail = raw[n:]
    for i in range(fade_n):
        p = i / fade_n
        out[i] = out[i] * math.sin(p * math.pi * 0.5) + tail[i] * math.cos(p * math.pi * 0.5)
    return out


def ambient():
    """Seamless, slow, gentle ambient soundscapes (zero loop stutter/click)."""
    dur = 12.0
    s = silence(dur)
    # Slow, soft babbling river water (1 gentle swell per 12s, seamless crossfaded noise)
    water = seamless_noise(dur, low=0.065, high=0.012, fade_sec=2.5)
    for i, v in enumerate(water):
        lfo = 0.85 + 0.15 * math.sin(2 * math.pi * 1.0 * i / len(water))
        s[i] += v * 0.45 * lfo
    # Very soft distant birdsong chirps
    for at, f0 in ((2.4, 2050), (2.72, 2380), (7.8, 1950), (8.12, 2260)):
        mix(s, tone(f0, 0.18, 14.0, attack=0.02, slide=0.15), at, 0.10, loop=True)
    save("ambient_river", s, 0.22)

    w = silence(dur)
    wind = seamless_noise(dur, low=0.045, high=0.008, fade_sec=2.5)
    for i, v in enumerate(wind):
        gust = 0.72 + 0.28 * math.sin(2 * math.pi * 1.0 * i / len(wind))
        w[i] += v * 0.48 * gust
    save("ambient_winter", w, 0.24)


# ---------- music (seamless loops) ----------

def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def pad(notes, seconds):
    out = silence(seconds)
    for n in notes:
        for detune in (0.997, 1.003):
            mix(out, tone(midi(n) * detune, seconds, 0.25, attack=seconds * 0.35))
    return out


def music_village():
    beat = 60 / 84
    chords = [(48, 55, 64), (45, 52, 60), (41, 48, 57), (43, 50, 59)] * 2
    s = silence(beat * 4 * len(chords))
    scale = [72, 74, 76, 79, 81, 84]
    step = 2
    for bar, chord in enumerate(chords):
        at = bar * beat * 4
        mix(s, pad(chord, beat * 4.4), at, 0.18, loop=True)
        mix(s, tone(midi(chord[0] - 12), beat * 2, 2.0, attack=0.02), at, 0.5, loop=True)
        for eighth in range(8):
            if eighth in (1, 5) or rng.random() < 0.25:
                continue
            step = max(0, min(len(scale) - 1, step + rng.choice((-2, -1, 1, 1, 2))))
            mix(s, tone(midi(scale[step]), 0.8, 5.0, shape="triangle"), at + eighth * beat / 2, 0.32, loop=True)
    save("music_village", s, 0.55)


def music_winter():
    beat = 60 / 60
    chords = [(45, 52, 60), (41, 48, 57), (38, 45, 53), (40, 47, 55)] * 2
    s = silence(beat * 3 * len(chords))
    bells = [81, 84, 76, 79, 72, 76, 71, 74]
    for bar, chord in enumerate(chords):
        at = bar * beat * 3
        mix(s, pad(chord, beat * 3.5), at, 0.3, loop=True)
        for k, offset in enumerate((0.0, 1.5)):
            f = midi(bells[(bar * 2 + k) % len(bells)])
            mix(s, tone(f, 2.2, 2.2), at + offset * beat, 0.3, loop=True)
            mix(s, tone(f * 2.76, 0.8, 7.0), at + offset * beat, 0.06, loop=True)
    wind = noise(len(s) / RATE, 0.0, 0.06, 0.01, attack=1.5)
    for i, v in enumerate(wind):
        s[i] += v * (0.35 + 0.25 * math.sin(2 * math.pi * 3 * i / len(wind)))
    save("music_winter", s, 0.5)


def music_raid():
    beat = 60 / 132
    bars = 8
    s = silence(beat * 4 * bars)
    drum = tone(72, 0.3, 14, slide=-0.45)
    skin = noise(0.12, 35, 0.35)
    for bar in range(bars):
        at = bar * beat * 4
        root = (38, 38, 41, 36)[bar % 4]
        for eighth in range(8):
            t = at + eighth * beat / 2
            mix(s, tone(midi(root + (12 if eighth % 4 == 3 else 0)), 0.2, 9, shape="saw"), t, 0.28, loop=True)
            if eighth in (0, 3, 4, 6):
                mix(s, drum, t, 1.0, loop=True)
            if eighth in (2, 6, 7):
                mix(s, skin, t, 0.6, loop=True)
        if bar % 2 == 1:
            for detune in (1.0, 1.005):
                mix(s, tone(midi(root + 19) * detune, beat * 3, 0.9, attack=0.08, shape="saw"), at, 0.2, loop=True)
    save("music_raid", s, 0.6)


def compress_music():
    """Long loops go to Ogg Vorbis (gapless, unlike MP3); short effects stay WAV."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        print("ffmpeg not found: keeping WAV files as-is")
        return
    for pattern in ("music_*.wav", "ambient_*.wav"):
        for wav in OUT.glob(pattern):
            ogg = wav.with_suffix(".ogg")
            subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", str(wav),
                            "-c:a", "libvorbis", "-q:a", "3", str(ogg)], check=True)
            wav.unlink()
            print(f"{ogg.name:18s} {ogg.stat().st_size / 1024:7.0f} KB")


if __name__ == "__main__":
    import sys
    if "--phase8" in sys.argv:
        effects()
        ambient()
        compress_music()
    else:
        effects()
        ambient()
        music_village()
        music_winter()
        music_raid()
        compress_music()
