"""Regenerate only the original game cues. Requires NumPy and FFmpeg with libmp3lame."""
import os
import subprocess
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parents[1] / "assets" / "audio"
FF = os.getenv("FFMPEG", "ffmpeg")
SR = 48000
rng = np.random.default_rng(1616)
TAU = 2 * np.pi

def render(name, samples, peak):
    dest = OUT / (name + ".mp3")
    dest.parent.mkdir(exist_ok=True, parents=True)
    signal = samples * peak / np.max(np.abs(samples))
    channels = 1 if signal.ndim == 1 else signal.shape[1]
    subprocess.run([FF, "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR),
                    "-ac", str(channels), "-i", "pipe:0", "-codec:a", "libmp3lame",
                    "-b:a", "160k" if channels == 1 else "192k", str(dest)],
                   input=signal.astype("<f4").tobytes(), check=True)
    print(dest.name, len(samples) / SR)

def cue(duration):
    return np.arange(round(SR * duration)) / SR

def strike(t, start, hz, decay, attack=.003, bend=0, parts=(1,.15,.035)):
    x = np.maximum(t - start, 0)
    phase = TAU * hz * (x + bend * .018 * (1 - np.exp(-x/.018)))
    tone = sum(w*np.sin(phase*(i+1))*np.exp(-x*i/decay) for i,w in enumerate(parts))
    return tone * (1-np.exp(-x/attack)) * np.exp(-x/decay) * np.clip((t[-1]-t)/.018,0,1)

t = cue(.14)
noise = np.convolve(rng.normal(size=len(t)), np.hanning(11)/11, mode="same")
snap = noise * np.exp(-t/.006) * np.minimum(t/.001,1)
render("sfx/ui_click", strike(t,.001,712,.016,.001,.85)+.35*strike(t,.016,395,.018)+.72*snap,.44)

t = cue(.48)
render("sfx/ui_confirm", strike(t,.003,659.26,.074)+.82*strike(t,.132,987.77,.089),.43)

t = cue(.41)
buzz = np.zeros_like(t)
for start,hz in [(.002,188),(.19,159)]:
    x = t-start
    env = np.clip(x/.008,0,1)*np.clip((.146-x)/.055,0,1)
    buzz += np.tanh(1.35*np.sin(TAU*hz*x)+.22*np.sin(TAU*hz*2*x))*env*(.82+.18*np.sin(TAU*30*x))
render("sfx/ui_error", buzz,.33)

t = cue(1.44)
win = sum(strike(t,start,hz,tail)*vol for start,hz,tail,vol in [
    (.004,523.25,.13,.88),(.12,659.25,.14,.80),(.235,783.99,.15,.78),
    (.38,1046.5,.195,.82),(.54,1318.51,.21,.74),(.71,2093,.09,.25),(.813,2637,.09,.14)])
render("sfx/achievement_unlock",win,.43)

t = cue(.61)
render("phone/phone_msg_soft",strike(t,.003,580,.063,.002,-.48)+.67*strike(t,.081,880,.106,.006,.012),.42)

# Periodic, band-limited noise with tiny scattered drops. No gameplay RNG is used.
def rainfall():
    n = SR*12
    hz = np.fft.rfftfreq(n,1/SR)
    spectrum = np.fft.rfft(rng.normal(size=n))
    bed = np.fft.irfft(spectrum * (hz/(hz+230)) / (1+(hz/3550)**2))
    bed *= .81 + .12*np.sin(TAU*np.arange(n)/n) + .07*np.sin(3*TAU*np.arange(n)/n)
    t = cue(.07)
    for _ in range(670):
        i = rng.integers(n-len(t))
        bed[i:i+len(t)] += rng.uniform(.05,.31)*strike(t,.001,rng.uniform(600,4900),.009,.001,-.19)
    return bed

render("ambient/rain",np.column_stack([rainfall(),rainfall()]),.36)
