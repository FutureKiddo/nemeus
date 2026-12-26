"""Los sonidos de Nemeus, hechos desde cero (nada de bancos de sonidos): «hierro y brasa».

Discos de acero que chocan, una barra que suena como una campana grave, el fuego que prende y
unas chispas que se apagan. Cortos, sin chasquidos (rampa de entrada y de salida).

Uso: python -I scripts/sonidos_nemeus.py            -> escribe assets/sounds/n_*.wav
     python -I scripts/sonidos_nemeus.py --muestra  -> además, scripts/muestra_sonidos.wav con todos seguidos

44,1 kHz, mono, 16 bits.
"""
import math
import pathlib
import random
import struct
import sys
import wave

TASA = 44100
RAIZ = pathlib.Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "assets" / "sounds"
azar = random.Random(11)


def vacio(segundos: float) -> list[float]:
    return [0.0] * int(TASA * segundos)


def mezclar(base: list[float], otro: list[float], desde: float = 0.0, volumen: float = 1.0) -> list[float]:
    i0 = int(TASA * desde)
    if len(base) < i0 + len(otro):
        base = base + [0.0] * (i0 + len(otro) - len(base))
    for i, v in enumerate(otro):
        base[i0 + i] += v * volumen
    return base


# Una barra de acero golpeada: parciales inarmónicos (1 · 2,76 · 5,40 · 8,93), los altos caen antes.
ACERO = ((1.0, 1.0), (2.76, 0.42), (5.40, 0.16), (8.93, 0.05))
# Un disco de hierro: más grave y más «sucio» (parciales que no casan).
DISCO = ((1.0, 1.0), (1.59, 0.55), (2.14, 0.35), (2.92, 0.18), (3.6, 0.08))


def metal(f: float, dur: float, caida: float, parciales=ACERO, ataque: float = 0.002) -> list[float]:
    n = int(TASA * dur)
    out = []
    fases = [azar.random() * math.tau for _ in parciales]
    for i in range(n):
        t = i / TASA
        env = min(1.0, t / ataque) * math.exp(-t / caida)
        v = 0.0
        for k, (mult, amp) in enumerate(parciales):
            fases[k] += math.tau * f * mult / TASA
            v += amp * math.sin(fases[k]) * math.exp(-t * (mult - 1) * 3.0)
        out.append(v * env)
    return out


def golpe(f0: float, f1: float, dur: float, caida: float) -> list[float]:
    """Un golpe grave (el disco que cae en el soporte): un seno que baja de tono muy rápido."""
    n = int(TASA * dur)
    out, fase = [], 0.0
    for i in range(n):
        t = i / TASA
        f = f1 + (f0 - f1) * math.exp(-t / 0.03)
        fase += math.tau * f / TASA
        out.append(math.sin(fase) * min(1.0, t / 0.0015) * math.exp(-t / caida))
    return out


def ruido(dur: float, desde_corte: float, hasta_corte: float, forma=lambda x: math.sin(math.pi * x)) -> list[float]:
    """Ruido por un paso bajo que se abre o se cierra: un soplo, el fuego que prende."""
    n = int(TASA * dur)
    out, y = [], 0.0
    for i in range(n):
        x = i / max(1, n - 1)
        corte = desde_corte * (hasta_corte / desde_corte) ** x
        a = 1 - math.exp(-math.tau * corte / TASA)
        y += a * ((azar.random() * 2 - 1) - y)
        out.append(y * forma(x))
    return out


def chispas(dur: float, cuantas: int, desde: float = 0.0) -> list[float]:
    """Chispas de brasa: chasquidos muy cortos y agudos, cada vez más flojos."""
    s = vacio(dur)
    for k in range(cuantas):
        t = desde + (dur - desde - 0.03) * (azar.random() ** 1.6)
        f = 2600 + azar.random() * 3200
        chispa = metal(f, 0.03, 0.004, ((1.0, 1.0), (1.7, 0.4)), ataque=0.0004)
        s = mezclar(s, chispa, t, (1 - t / dur) * (0.4 + 0.6 * azar.random()))
    return s


def rampa_final(s: list[float], ms: float = 14) -> list[float]:
    n = int(TASA * ms / 1000)
    for i in range(min(n, len(s))):
        s[-1 - i] *= i / n
    return s


def normalizar(s: list[float], pico: float) -> list[float]:
    m = max(1e-9, max(abs(v) for v in s))
    return [v / m * pico for v in s]


TODOS: list[tuple[str, list[float]]] = []


def guardar(nombre: str, s: list[float], pico: float) -> None:
    s = normalizar(rampa_final(s), pico)
    SALIDA.mkdir(parents=True, exist_ok=True)
    with wave.open(str(SALIDA / f"{nombre}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(TASA)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, v)) * 32767)) for v in s))
    TODOS.append((nombre, s))
    print(f"{nombre:14} {len(s) / TASA * 1000:5.0f} ms")


# toque: la punta de una llave contra una barra (botones, chips, pestañas)
guardar("n_toque", metal(2093.0, 0.07, 0.012), 0.28)

# abrir una pantalla: dos golpes de acero que suben y un soplo
abrir = mezclar(metal(523.25, 0.3, 0.07), metal(783.99, 0.36, 0.09), 0.05)
guardar("n_abrir", mezclar(abrir, ruido(0.18, 700, 2800), 0, 0.05), 0.34)

# cerrar: al revés
guardar("n_cerrar", mezclar(metal(783.99, 0.26, 0.06), metal(523.25, 0.3, 0.08), 0.05), 0.3)

# serie hecha: el disco que choca con el otro (golpe grave + anillo de hierro + chasquido)
serie = golpe(150.0, 62.0, 0.32, 0.07)
serie = mezclar(serie, metal(311.13, 0.5, 0.12, DISCO), 0.004, 0.55)
serie = mezclar(serie, metal(1244.5, 0.2, 0.05), 0.006, 0.18)
serie = mezclar(serie, ruido(0.012, 3000, 6000), 0, 0.25)
guardar("n_serie", serie, 0.7)

# desmarcar una serie: un golpe sordo, sin anillo
guardar("n_desmarcar", mezclar(golpe(110.0, 55.0, 0.2, 0.05), metal(233.08, 0.18, 0.04, DISCO), 0, 0.3), 0.5)

# empezar el entreno: prende la brasa (soplo que se abre), un golpe y tres notas que suben
emp = ruido(0.55, 120, 2400, lambda x: math.sin(math.pi * min(1.0, x * 1.25)) ** 2)
emp = mezclar(emp, golpe(120.0, 48.0, 0.45, 0.12), 0.22, 2.2)
for k, f in enumerate((392.0, 523.25, 783.99)):
    emp = mezclar(emp, metal(f, 0.7 if k == 2 else 0.4, 0.26 if k == 2 else 0.1), 0.26 + 0.075 * k, 0.9)
emp = mezclar(emp, chispas(1.1, 7, 0.35), 0, 0.5)
guardar("n_empezar", emp, 0.7)

# fin del descanso dentro de la app: dos campanadas de barra
guardar("n_descanso", mezclar(metal(659.25, 0.5, 0.14), metal(987.77, 0.7, 0.2), 0.14, 0.85), 0.55)

# terminar el entreno: la barra como campana grave, el disco que cae y las brasas que se apagan
fin = vacio(2.2)
fin = mezclar(fin, golpe(140.0, 50.0, 0.6, 0.16), 0.0, 1.0)
fin = mezclar(fin, metal(196.0, 2.0, 0.6, ACERO), 0.01, 0.9)
fin = mezclar(fin, metal(293.66, 1.7, 0.5, ACERO), 0.18, 0.55)
fin = mezclar(fin, metal(587.33, 1.4, 0.4, ACERO), 0.36, 0.35)
fin = mezclar(fin, chispas(2.0, 14, 0.25), 0, 0.45)
fin = mezclar(fin, ruido(1.2, 1800, 160, lambda x: (1 - x) ** 2), 0.1, 0.05)
guardar("n_terminar", fin, 0.7)

# récord personal: un arpegio brillante de acero que sube, con chispas
rec = vacio(1.3)
for k, f in enumerate((523.25, 659.25, 783.99, 1046.5, 1318.5)):
    rec = mezclar(rec, metal(f, 0.9 if k == 4 else 0.35, 0.3 if k == 4 else 0.08), 0.06 * k, 0.8)
rec = mezclar(rec, chispas(1.3, 12, 0.2), 0, 0.55)
guardar("n_record", rec, 0.62)

# deslizar (cambiar de semana o de mes): un soplo corto
guardar("n_deslizar", ruido(0.14, 600, 2400), 0.18)

# error: dos golpes sordos en el suelo
guardar("n_error", mezclar(golpe(90.0, 50.0, 0.2, 0.05), golpe(80.0, 45.0, 0.26, 0.06), 0.12), 0.55)

if "--muestra" in sys.argv:
    muestra: list[float] = []
    for _, s in TODOS:
        muestra = muestra + s + vacio(0.35)
    with wave.open(str(RAIZ / "scripts" / "muestra_sonidos.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(TASA)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, v)) * 32767)) for v in muestra))
    print("muestra:", RAIZ / "scripts" / "muestra_sonidos.wav")
