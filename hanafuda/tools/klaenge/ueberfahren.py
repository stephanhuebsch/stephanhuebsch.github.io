"""Der Klang, wenn die Maus auf der Startseite über einen Knopf fährt (js/sound.js, „ueber“). Sechs Fassungen, alle kurz und viel
leiser als der Klang beim Drücken; eine davon liegt als vendor/sounds/ueber.wav in der App.

    python tools/klaenge/ueberfahren.py karte          schreibt vendor/sounds/ueber.wav; danach VENDOR in sw.js hochzählen
    python tools/klaenge/ueberfahren.py alle ordner    schreibt alle zum Anhören in einen Ordner

karte ist aus greifen.wav geschnitten (Kenney, CC0), die übrigen sind gerechnet. Braucht numpy und scipy.
"""
import pathlib, sys, wave
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

KLAENGE = pathlib.Path(__file__).resolve().parents[2] / "vendor" / "sounds"
R = 44100
zufall = np.random.default_rng(12)
zeit = lambda ms: np.arange(int(R * ms / 1000)) / R


def lies(name):
    with wave.open(str(KLAENGE / name)) as w:
        return np.frombuffer(w.readframes(-1), np.int16) / 32768


def band(a, tief, hoch, ordnung=2):
    return sosfilt(butter(ordnung, [tief, hoch], "band", fs=R, output="sos"), a)


def huelle(n, an, aus):
    """Weicher Anfang (ms), dann Ausklang (ms bis auf ein Drittel)"""
    t = np.arange(n) / R * 1000
    return np.minimum(1, t / an) ** 1.5 * np.exp(-np.maximum(0, t - an) / aus)


def karte():
    """Ein Finger streift die Kante einer Karte"""
    a = lies("greifen.wav")
    laut = np.convolve(np.abs(a), np.ones(400) / 400, "same").argmax()
    a = a[max(0, laut - 700):][:int(R * .085)]
    return band(a, 700, 5200) * huelle(len(a), 8, 20)


def papier():
    """Weiches Papier, über das die Hand streicht"""
    t = zeit(120)
    a = band(zufall.normal(size=len(t)), 1500, 4200) * (.7 + .3 * band(zufall.normal(size=len(t)), 20, 90) * 8)
    return a * np.sin(np.pi * np.minimum(1, t / .12)) ** 2


def holz():
    """Zwei Hölzchen, kaum angetippt"""
    t = zeit(110)
    a = sum(g * np.sin(2 * np.pi * f * t + p) * np.exp(-t * 1000 / d) for f, g, d, p in [(780, 1, 15, 0), (1510, .45, 9, 1), (2630, .2, 5, 2)])
    return a * np.minimum(1, t / .0012)


def koto():
    """Eine gedämpfte Saite; in der App bekäme jeder Knopf seinen eigenen Ton"""
    n, f = int(R * .34), 440.0
    p = int(R / f)
    s = sosfiltfilt(butter(2, 2600, fs=R, output="sos"), np.tile(zufall.uniform(-1, 1, p), 3))[p:2 * p]
    a = np.zeros(n)
    a[:p] = s - s.mean()
    for i in range(p, n):
        a[i] = .985 * (.5 * a[i - p] + .5 * a[i - p - 1 if i > p else 0])
    return a * huelle(n, 2, 75)


def tropfen():
    """Ein Wassertropfen im Tongefäß (suikinkutsu)"""
    t = zeit(230)
    f = 820 + 520 * (1 - np.exp(-t * 60))
    a = np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-t * 1000 / 22)
    hall = np.zeros_like(a)
    for ms, g in [(31, .28), (53, .2), (79, .13), (113, .08)]:
        k = int(R * ms / 1000)
        hall[k:] += g * a[:-k]
    return (a + hall) * np.minimum(1, t / .003)


def gloeckchen():
    """Windglocke aus Glas (fūrin), weit weg"""
    t = zeit(420)
    a = sum(g * np.sin(2 * np.pi * f * t) * np.exp(-t * 1000 / d) for f, g, d in [(2093, 1, 80), (2099, .5, 90), (4730, .28, 40), (7350, .08, 20)])
    return a * np.minimum(1, t / .004)


ALLE = {f.__name__: f for f in (karte, papier, holz, koto, tropfen, gloeckchen)}


def lautheit(a):
    """Lautstärke der lautesten 30 ms, grob so gewichtet, wie das Ohr hört"""
    a = sosfilt(butter(1, 500, "high", fs=R, output="sos"), a)
    return np.sqrt(np.convolve(np.pad(a, 1400) ** 2, np.ones(1323) / 1323, "same").max())


def fertig(name, leiser=15):
    """leiser: so viele dB unter dem Klang eines Drucks auf einen Knopf"""
    a = ALLE[name]()
    a = a * lautheit(lies("knopf.wav")) / lautheit(a) * 10 ** (-leiser / 20)
    ende = min(len(a), 500)
    a[-ende:] *= np.linspace(1, 0, ende)
    return a


def schreibe(ziel, a):
    with wave.open(str(ziel), "wb") as w:
        w.setparams((1, 2, R, 0, "NONE", ""))
        w.writeframes((np.clip(a, -1, 1) * 32767).round().astype("<i2").tobytes())


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "alle":
        for n in ALLE:
            schreibe(pathlib.Path(sys.argv[2]) / f"{n}.wav", fertig(n))
    elif len(sys.argv) == 2 and sys.argv[1] in ALLE:
        schreibe(KLAENGE / "ueber.wav", fertig(sys.argv[1]))
    else:
        sys.exit(__doc__)
