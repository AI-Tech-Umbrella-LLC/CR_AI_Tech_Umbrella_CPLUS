"""Láminas lado a lado de las tres propuestas (Actual, A, B y C), en claro y oscuro."""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
def fuente(tam, negrita=False):
    for f in (("DejaVuSans-Bold.ttf" if negrita else "DejaVuSans.ttf"),):
        for d in ("/usr/share/fonts/truetype/dejavu/", "/Library/Fonts/", ""):
            try:
                return ImageFont.truetype(d + f, tam)
            except OSError:
                pass
    return ImageFont.load_default(size=tam)
R=Path(__file__).resolve().parent; S=R/'shots'; B=R/'evidencia'; B.mkdir(parents=True,exist_ok=True)
fb=fuente(34,True); fr=fuente(24)
N={'act':'Actual','a':'A · Conservadora','b':'B · Equilibrada','c':'C · Ambiciosa'}
def board(pk, temas, scale, cols, name, title):
    ims={(o,t):Image.open(S/f'{pk}-{o}-{t}.png') for o in N for t in temas}
    w,h=[int(x*scale) for x in ims[('act',temas[0])].size]
    gap=40; top=110; lab=50
    rows=len(temas)*(4//cols)
    W=cols*w+(cols+1)*gap; H=top+rows*(h+lab+gap)+gap
    can=Image.new('RGB',(W,H),(230,227,219)); d=ImageDraw.Draw(can)
    d.text((gap,30),title,fill=(30,28,22),font=fb)
    y=top
    for t in temas:
        for i,o in enumerate(N):
            r,c=divmod(i,cols)
            x=gap+c*(w+gap); yy=y+r*(h+lab+gap)
            d.text((x,yy+8),f'{N[o]} · {t}',fill=(40,37,32),font=fr)
            can.paste(ims[(o,t)].resize((w,h),Image.LANCZOS),(x,yy+lab))
        y+=(4//cols)*(h+lab+gap)
    can.save(B/name, quality=88); print(name, can.size)
board('hoy',['claro','oscuro'],0.6,4,'m4-hoy-movil.jpg','CARTERA+ · M4 · Hoy en el teléfono')
board('patrimonio',['claro','oscuro'],0.6,4,'m4-patrimonio-movil.jpg','CARTERA+ · M4 · Patrimonio en el teléfono')
board('escritorio',['claro','oscuro'],0.45,2,'m4-hoy-escritorio.jpg','CARTERA+ · M4 · Hoy en escritorio')
