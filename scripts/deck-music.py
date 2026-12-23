"""
Cuts the music for the DJ game out of the full tracks, and works out how hard each beat hits.

    python3 scripts/deck-music.py FOLDER

FOLDER holds four WAV files from "Free Rhythm Game Music Pack 1" by Tricks & Traps, which is CC0:
https://opengameart.org/content/free-rhythm-game-music-pack-1
Needs numpy, and afconvert, which comes with a Mac.

Each pair is brought to the same speed, so that they can be mixed. Each file starts with a click, because
every browser adds a different amount of silence when it opens AAC, and the game finds the start from that.
"""
import json, subprocess, sys, tempfile, wave
from concurrent.futures import ProcessPoolExecutor
import numpy as np

CLICK_S, LEAD_S, FADE_BARS = 0.1, 0.25, 4
# file, name, its real speed (one is listed wrongly), where bar 0 is in seconds, first bar, bars, the speed we want, fade out
TRACKS = {
    'lost-utopia': ('7_lost_utopia', 'Lost Utopia', 127, 0, 24, 40, 127.5, False),
    'flying-temple': ('5_flying_temple', 'Flying Temple', 128, 0, 27, 44, 127.5, True),
    'starting-over': ('2_starting_over', 'Starting Over', 124, 79.142, -8, 40, 127, False),
    'ascend': ('1_ascend', 'Ascend', 130, 0, 64, 44, 127, True),
}

def cut(job):
    folder, key = job
    file, name, bpm, zero, first, bars, want, fade = TRACKS[key]
    with wave.open(f'{folder}/{file}.wav') as w:
        assert w.getsampwidth() == 2
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, w.getnchannels()).astype(np.float64) / 32768
    a = round((zero + first * 240 / bpm) * sr)
    x = x[a:a + round(bars * 240 / bpm * sr)]
    n = round(bars * 240 / want * sr)
    X = np.fft.rfft(x, axis=0)
    X = X[:n // 2 + 1] if len(X) > n // 2 + 1 else np.pad(X, ((0, n // 2 + 1 - len(X)), (0, 0)))
    y = np.fft.irfft(X, n, axis=0) * n / len(x)
    ramp = round(0.004 * sr)
    y[:ramp] *= np.linspace(0, 1, ramp)[:, None]
    y[-ramp:] *= np.linspace(1, 0, ramp)[:, None]
    if fade:
        f = round(FADE_BARS * 240 / want * sr)
        y[-f:] *= (np.linspace(1, 0, f) ** 1.5)[:, None]
    y *= 0.8 / abs(y).max()

    # How suddenly it gets louder on each 16th, low down for the kick and high up for the snare and hats
    m = y.mean(1)
    F, fr = np.fft.rfft(m), np.fft.rfftfreq(len(m), 1 / sr)
    hits = []
    for lo, hi in ((30, 150), (1800, 9000)):
        band = np.fft.irfft(F * ((fr > lo) & (fr < hi)), len(m))
        win = round(0.012 * sr)
        env = np.sqrt(np.maximum(0, np.convolve(band ** 2, np.ones(win) / win, 'same')))
        rise = np.maximum(0, env - np.concatenate([np.zeros(win), env[:-win]]))
        step = 15 / want * sr
        s = np.array([rise[max(0, round(i * step - 0.01 * sr)):round(i * step + 0.045 * sr)].max() for i in range(bars * 16)])
        hits.append(''.join(str(min(9, int(v))) for v in s / np.percentile(s, 97) * 9))

    lead = np.zeros((round(LEAD_S * sr), y.shape[1]))
    lead[round(CLICK_S * sr):round(CLICK_S * sr) + 24] = 0.95
    out = (np.clip(np.concatenate([lead, y]), -1, 1) * 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        with wave.open(t.name, 'wb') as w:
            w.setnchannels(y.shape[1]); w.setsampwidth(2); w.setframerate(sr); w.writeframes(out.tobytes())
        subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '128000', '-q', '127', '-s', '0', t.name, f'assets/deck/{key}.m4a'], check=True)
    return key, {'name': name, 'bpm': want, 'bars': bars, 'low': hits[0], 'high': hits[1]}

if __name__ == '__main__':
    with ProcessPoolExecutor(4) as pool:
        songs = dict(pool.map(cut, [(sys.argv[1], k) for k in TRACKS]))
    with open('src/deck/songs.json', 'w') as f:
        json.dump({'clickS': CLICK_S, 'leadS': LEAD_S, 'songs': songs}, f, indent=1)
        f.write('\n')
