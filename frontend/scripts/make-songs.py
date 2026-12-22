"""Bunyikan lagu-lagu domain publik untuk isi awal koleksi.

Aransemen dan rekamannya dibuat sendiri oleh skrip ini (gitar Karplus-Strong),
jadi tidak ada rekaman orang lain yang dipakai. Keluaran per lagu:
<out>/<slug>.wav dan <out>/<slug>.json (judul, asal, lirik bertanda waktu).

Pakai: python scripts/make-songs.py <folder_keluaran>
"""

from __future__ import annotations

import json
import re
import sys
import wave
from pathlib import Path

import numpy as np

SR = 44100
PITCH = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
SHAPES = {
    "C": "x32010", "D": "xx0232", "E": "022100", "F": "133211", "G": "320003", "A": "x02220",
    "Am": "x02210", "Dm": "xx0231", "Em": "022000", "Bm": "x24432", "D7": "xx0212", "E7": "020100",
    "G7": "320001", "A7": "x02020", "C7": "x32310", "Bb": "x13331", "F#m": "244222",
}
TUNING = [40, 45, 50, 55, 59, 64]

# Baris = (chord per bar, "kata:nada/ketukan,nada/ketukan kata:..."). "-" adalah jeda.
SONGS = {
    "amazing-grace": {
        "title": "Amazing Grace", "artist": "Lagu tradisional", "credit": "Lirik John Newton, 1779. Lagu New Britain, 1829.",
        "bpm": 92, "meter": 3, "pickup": 1, "strum": "waltz", "intro": ["G", "D7", "G", "G"],
        "lines": [
            ("G G C G", "Amazing:D4/1,G4/2,B4/.5,G4/.5 grace,:B4/2 how:A4/1 sweet:G4/2 the:E4/1 sound:D4/2"),
            ("G G D D7", "That:D4/1 saved:G4/2 a:B4/.5,G4/.5 wretch:B4/2 like:A4/1 me:D5/5"),
            ("G G7 C G", "I:B4/1 once:D5/2 was:B4/.5,G4/.5 lost:B4/2 but:A4/1 now:G4/2 am:E4/1 found:D4/2"),
            ("G D7 G G", "Was:D4/1 blind,:G4/2 but:B4/.5,G4/.5 now:B4/2 I:A4/1 see:G4/5"),
            ("G G C G", "'Twas:D4/1 grace:G4/2 that:B4/.5,G4/.5 taught:B4/2 my:A4/1 heart:G4/2 to:E4/1 fear:D4/2"),
            ("G G D D7", "And:D4/1 grace:G4/2 my:B4/.5,G4/.5 fears:B4/2 relieved:A4/1,D5/5"),
            ("G G7 C G", "How:B4/1 precious:D5/2,B4/.5,G4/.5 did:B4/2 that:A4/1 grace:G4/2 appear:E4/1,D4/2"),
            ("G D7 G G", "The:D4/1 hour:G4/2 I:B4/.5,G4/.5 first:B4/2 believed:A4/1,G4/5"),
        ],
    },
    "auld-lang-syne": {
        "title": "Auld Lang Syne", "artist": "Lagu tradisional Skotlandia", "credit": "Lirik Robert Burns, 1788.",
        "bpm": 96, "meter": 4, "pickup": 1, "strum": "folk", "intro": ["F", "C", "F", "F"],
        "lines": [
            ("F C F Bb", "Should:C4/1 auld:F4/1.5 acquaintance:F4/.5,F4/1,A4/1 be:G4/1.5 forgot,:F4/.5,G4/1 and:A4/1 never:F4/1.5,F4/.5 brought:A4/1 to:C5/1 mind?:D5/3"),
            ("F C Bb F", "Should:D5/1 auld:C5/1.5 acquaintance:A4/.5,A4/1,F4/1 be:G4/1.5 forgot,:F4/.5,G4/1 and:A4/1 auld:F4/1.5 lang:D4/.5,D4/1,C4/1 syne?:F4/3"),
            ("F C F Bb", "For:D5/1 auld:C5/1.5 lang:A4/.5,A4/1 syne,:F4/1,G4/1.5 my:F4/.5 dear,:G4/1 for:D5/1 auld:C5/1.5 lang:A4/.5,A4/1 syne,:C5/1,D5/3"),
            ("F C Bb F", "We'll:D5/1 take:C5/1.5 a:A4/.5 cup:A4/1 of:F4/1 kindness:G4/1.5,F4/.5 yet,:G4/1 for:A4/1 auld:F4/1.5 lang:D4/.5,D4/1,C4/1 syne:F4/3"),
        ],
    },
    "sakura-sakura": {
        "title": "さくらさくら (Sakura Sakura)", "artist": "Lagu rakyat Jepang", "credit": "Lagu rakyat zaman Edo, lirik versi 1888.",
        "bpm": 84, "meter": 4, "pickup": 0, "strum": "arp", "intro": ["Am", "Am"],
        "lines": [
            ("Am Am", "さくら:A4/1,A4/1,B4/2 さくら:A4/1,A4/1,B4/2"),
            ("Am Dm Am E", "弥生の:A4/1,B4/1,C5/1,B4/1 空は:A4/1,B4/.5,A4/.5,F4/2 見渡す:E4/1,C4/1,E4/1,F4/1 限り:E4/1,E4/.5,C4/.5,B3/2"),
            ("Am Dm Am E", "霞か:A4/1,B4/1,C5/1,B4/1 雲か:A4/1,B4/.5,A4/.5,F4/2 匂いぞ:E4/1,C4/1,E4/1,F4/1 出ずる:E4/1,E4/.5,C4/.5,B3/2"),
            ("Am Am", "いざや:A4/1,A4/1,B4/2 いざや:A4/1,A4/1,B4/2"),
            ("Dm E", "見に:E4/1,F4/1 行かん:B4/.5,A4/.5,F4/1,E4/4"),
        ],
    },
    "house-of-the-rising-sun": {
        "title": "House of the Rising Sun", "artist": "Lagu tradisional Amerika", "credit": "Lagu rakyat, lirik versi tradisional.",
        "bpm": 116, "meter": 3, "pickup": 1, "strum": "arp3", "intro": ["Am", "C", "D", "F", "Am", "E", "Am", "E"],
        "lines": [
            ("Am C D F", "There:E4/1 is:A4/2 a:B4/1 house:C5/2 in:E5/1 New:D5/2 Orleans:A4/1,A4/2"),
            ("Am C E E7", "They:A4/1 call:A5/2 the:A5/1 Rising:G5/2,E5/1 Sun:E5/5"),
            ("Am C D F", "It's:A4/1 been:A5/2 the:A5/1 ruin:G5/2,E5/1 of:D5/1 many:D5/1,A4/1 poor:A4/2"),
            ("Am E Am E7", "girl,:A4/1 and:A4/2 me,:C5/1 oh:B4/2 Lord,:G4/1 I'm:A4/2 one:A4/3"),
        ],
    },
    "silent-night": {
        "title": "Silent Night", "artist": "Lagu Natal tradisional", "credit": "Lagu Franz Gruber, 1818. Lirik Inggris John Freeman Young, 1859.",
        "bpm": 100, "meter": 3, "pickup": 0, "strum": "waltz", "intro": ["C", "G7", "C", "C"],
        "lines": [
            ("C C C C", "Silent:G4/1.5,A4/.5,G4/1 night,:E4/3 holy:G4/1.5,A4/.5,G4/1 night,:E4/3"),
            ("G G7 C C", "All:D5/2 is:D5/1 calm,:B4/3 all:C5/2 is:C5/1 bright:G4/3"),
            ("F F C C", "Round:A4/2 yon:A4/1 Virgin:C5/1.5,B4/.5,A4/1 Mother:G4/1.5,A4/.5 and:G4/1 Child,:E4/3"),
            ("F F C C", "Holy:A4/2,A4/1 Infant:C5/1.5,B4/.5 so:A4/1 tender:G4/1.5,A4/.5 and:G4/1 mild,:E4/3"),
            ("G G7 C C", "Sleep:D5/2 in:D5/1 heavenly:F5/1.5,D5/.5,B4/1 peace,:C5/3,E5/3"),
            ("C G7 C C", "Sleep:C5/1,G4/1 in:E4/1 heavenly:G4/1.5,F4/.5,D4/1 peace:C4/6"),
        ],
    },
}


def midi(name: str) -> int:
    m = re.fullmatch(r"([A-G])([#b]?)(\d)", name)
    return PITCH[m[1]] + {"#": 1, "b": -1, "": 0}[m[2]] + 12 * (int(m[3]) + 1)


def pluck(note: int, dur: float, rng: np.random.Generator, bright: float = 0.5) -> np.ndarray:
    """Senar petik Karplus-Strong, dihitung per periode supaya cepat."""
    f = 440 * 2 ** ((note - 69) / 12)
    n = int(dur * SR)
    # Periode dibulatkan pada laju 4x supaya nadanya tepat
    period = max(2, round(SR * 4 / f))
    buf = np.interp(np.linspace(0, 1, period, endpoint=False), np.linspace(0, 1, max(8, period // 4)), rng.uniform(-1, 1, max(8, period // 4)))
    k = np.fft.rfftfreq(period, 1 / (SR * 4))
    spec = np.fft.rfft(buf - buf.mean()) * np.exp(-k / (1500 + 4000 * bright))
    decay = np.exp(-(1.1 + (k / 900) ** 1.1) / f * 0.9)
    reps = int(np.ceil(n * 4 / period)) + 1
    powers = decay[None, :] ** np.arange(reps)[:, None]
    wave_ = np.fft.irfft(spec[None, :] * powers, n=period, axis=1).ravel()[: n * 4 : 4]
    wave_ = wave_[:n] / (np.abs(wave_).max() + 1e-9)
    fade = min(n, int(0.03 * SR))
    wave_[-fade:] *= np.linspace(1, 0, fade)
    return wave_


def lead(note: int, dur: float) -> np.ndarray:
    """Suara melodi halus seperti seruling."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 440 * 2 ** ((note - 69) / 12)
    vib = 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t * 3 - 0.6, 0, 1)
    ph = 2 * np.pi * f * (t + np.cumsum(vib) / SR)
    s = np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph)
    env = np.minimum(1, t / 0.04) * np.minimum(1, (dur - t) / 0.06).clip(0, 1)
    return s * env


def render(song: dict, out: Path, slug: str) -> None:
    rng = np.random.default_rng(7)
    beat = 60 / song["bpm"]
    meter, pickup = song["meter"], song["pickup"]
    verses = song.get("repeat", 2 if len(song["lines"]) <= 5 else 1)
    bars = list(song["intro"])
    for _ in range(verses):
        for chords, _text in song["lines"]:
            bars += chords.split()
    bars.append("Am" if slug in ("sakura-sakura", "house-of-the-rising-sun") else song["intro"][0])
    total = len(bars) * meter * beat + 2.5
    y = np.zeros(int(total * SR) + SR)

    def add(sig: np.ndarray, t: float, gain: float) -> None:
        i = int(t * SR)
        y[i : i + len(sig)] += sig[: max(0, len(y) - i)] * gain

    def strum(name: str, t: float, gain: float, dur: float, up: bool = False, only: slice = slice(None)) -> None:
        notes = [TUNING[i] + int(f) for i, f in enumerate(SHAPES[name]) if f != "x"][only]
        for k, n in enumerate(reversed(notes) if up else notes):
            add(pluck(n, dur, rng, 0.35), t + k * 0.011, gain)

    for b, name in enumerate(bars):
        t0 = b * meter * beat
        style = song["strum"] if b < len(bars) - 1 else "end"
        notes = [TUNING[i] + int(f) for i, f in enumerate(SHAPES[name]) if f != "x"]
        if style == "waltz":
            add(pluck(notes[0], beat * 3, rng, 0.4), t0, 0.5)
            strum(name, t0 + beat, 0.17, beat * 1.4, only=slice(1, None))
            strum(name, t0 + 2 * beat, 0.15, beat * 1.2, only=slice(1, None))
        elif style == "folk":
            add(pluck(notes[0], beat * 2, rng, 0.4), t0, 0.5)
            strum(name, t0 + beat, 0.18, beat, only=slice(1, None))
            strum(name, t0 + 1.5 * beat, 0.09, beat * 0.6, True, slice(-3, None))
            add(pluck(notes[1], beat * 2, rng, 0.4), t0 + 2 * beat, 0.42)
            strum(name, t0 + 3 * beat, 0.18, beat, only=slice(1, None))
            strum(name, t0 + 3.5 * beat, 0.09, beat * 0.6, True, slice(-3, None))
        elif style in ("arp", "arp3"):
            order = [0, 1, 2, 3, 2, 1] if meter == 3 else [0, 1, 2, 3, 2, 3, 2, 1]
            for k, o in enumerate(order):
                add(pluck(notes[min(o, len(notes) - 1)], beat * 2.2, rng, 0.4), t0 + k * beat / 2, 0.42 if k == 0 else 0.26)
            if meter == 4:
                strum(name, t0, 0.1, beat * 3, only=slice(1, None))
        else:
            strum(name, t0, 0.3, 2.4)

    lyrics = []
    melody = []
    bar = len(song["intro"])
    for _ in range(verses):
        for chords, text in song["lines"]:
            t = (bar * meter - pickup) * beat
            words = []
            for token in text.split():
                w, notes_ = token.rsplit(":", 1)
                words.append({"w": w, "t": round(t, 3)})
                for spec in notes_.split(","):
                    n, d = spec.split("/")
                    dur = float(d) * beat
                    if n != "-":
                        melody.append([round(t, 2), round(dur * 0.94, 2), midi(n)])
                        add(lead(midi(n), dur * 0.96), t, 0.2)
                    t += dur
            lyrics.append({"t": words[0]["t"], "end": round(t, 3), "words": words})
            bar += len(chords.split())
            want = (bar * meter - pickup) * beat
            if abs(want - t) > 0.01:
                print(f"  {slug}: baris '{words[0]['w']}' selisih {(t - want) / beat:+.2f} ketuk")

    # Gema pendek supaya tidak kering
    for d, g in ((0.031, 0.16), (0.047, 0.12), (0.071, 0.08)):
        k = int(d * SR)
        y[k:] += y[:-k] * g
    y = y[: int(total * SR)]
    y[-int(0.5 * SR):] *= np.linspace(1, 0, int(0.5 * SR))
    y = np.tanh(y / np.abs(y).max() * 1.2) * 0.8
    with wave.open(str(out / f"{slug}.wav"), "wb") as f:
        f.setnchannels(1), f.setsampwidth(2), f.setframerate(SR)
        f.writeframes((y * 32767).astype("<i2").tobytes())
    info = {"slug": slug, "title": song["title"], "artist": song["artist"], "credit": song["credit"], "truth": bars, "melody": melody, "lyrics": lyrics}
    (out / f"{slug}.json").write_text(json.dumps(info, ensure_ascii=False, indent=1))
    print(slug, f"{total:.0f} detik")


if __name__ == "__main__":
    target = Path(sys.argv[1])
    target.mkdir(parents=True, exist_ok=True)
    for key, value in SONGS.items():
        render(value, target, key)
