"""Láminas de la decisión de M4: actual frente a la dirección C elegida (sin serif, vidrio líquido)."""
import sys
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
R = Path(__file__).resolve().parent; S = R / "shots"
B = Path(sys.argv[1]) if len(sys.argv) > 1 else R / "evidencia"; B.mkdir(parents=True, exist_ok=True)
def fuente(tam, negrita=False):
    for f in (("DejaVuSans-Bold.ttf" if negrita else "DejaVuSans.ttf"),):
        for d in ("/usr/share/fonts/truetype/dejavu/", "/Library/Fonts/", ""):
            try:
                return ImageFont.truetype(d + f, tam)
            except OSError:
                pass
    return ImageFont.load_default(size=tam)
fb = fuente(34, True)
fr = fuente(24)
gap, top, lab = 40, 110, 50
def lamina(celdas, cols, sc, size, titulo, nombre):
    w, h = int(size[0] * sc), int(size[1] * sc); filas = -(-len(celdas) // cols)
    can = Image.new('RGB', (cols * w + (cols + 1) * gap, top + filas * (h + lab + gap) + gap), (230, 227, 219))
    d = ImageDraw.Draw(can); d.text((gap, 30), titulo, fill=(30, 28, 22), font=fb)
    for i, (archivo, etiqueta) in enumerate(celdas):
        r, c = divmod(i, cols); x = gap + c * (w + gap); y = top + r * (h + lab + gap)
        d.text((x, y + 8), etiqueta, fill=(40, 37, 32), font=fr)
        can.paste(Image.open(S / archivo).resize((w, h), Image.LANCZOS), (x, y + lab))
    can.save(B / nombre, quality=88); print(nombre, can.size)
movil = [(f'{p}-{o}-{t}.png', f'{n} · {"actual" if o == "act" else "C elegida"} · {t}')
         for t in ("claro", "oscuro") for p, n in (("hoy", "Hoy"), ("patrimonio", "Patrimonio")) for o in ("act", "c")]
lamina(movil, 4, .6, (780, 1688), 'CARTERA+ · M4 · Dirección C sin serif, con vidrio líquido (1 px; 15 % en claro, 10 % en oscuro)', 'm4-direccion-c-movil.jpg')
esc = [(f'escritorio-{o}-{t}.png', f'{"Actual" if o == "act" else "C elegida"} · {t}') for t in ("claro", "oscuro") for o in ("act", "c")]
lamina(esc, 2, .45, (2560, 1600), 'CARTERA+ · M4 · Hoy en escritorio: actual frente a C elegida', 'm4-direccion-c-escritorio.jpg')
