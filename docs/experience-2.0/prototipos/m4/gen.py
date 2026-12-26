"""Genera los prototipos comparables del paso 13 (M4) con datos sintéticos.

Base: marcado de los mockups aprobados (Main, Patrimonio-Resumen) y base.css (= cartera.css).
Cada opción agrega una capa de estilo (opt-a/b/c.css) y, donde hace falta, variantes de marcado.
Salida: index.html (comparador) con todas las pantallas; ?solo=<id> muestra una sola a tamaño real.
"""
from pathlib import Path

R = Path(__file__).resolve().parent
OUT = R
# La base es el CSS de los mockups aprobados; no se copia para que no se desfase.
BASE = R.parents[2] / "cartera-plus-redesign" / "mockups" / "cartera.css"

IC = {
    "eye": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>',
    "q": '<svg class="ic s" viewBox="0 0 24 24" role="img" aria-label="Qué significa"><circle cx="12" cy="12" r="9"></circle><path d="M9.5 9.3a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.4"></path></svg>',
    "ok": '<svg class="ic s" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"></path></svg>',
    "up": '<svg class="ic s" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"></path></svg>',
    "bolt": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z"></path></svg>',
    "chev": '<svg class="ic tm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>',
    "plus": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>',
    "hoy": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>',
    "flujo": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 20V4M7 4L3 8M7 4l4 4M17 4v16M17 20l-4-4M17 20l4-4"></path></svg>',
    "planes": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="5"></circle><circle cx="12" cy="12" r="1"></circle></svg>',
    "patri": '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5"></path></svg>',
}

def tabbar(activo):
    items = [("hoy", "Hoy"), ("flujo", "Flujo"), ("planes", "Planes"), ("patri", "Patrimonio")]
    h = '<nav class="tb" aria-label="Núcleos">'
    for k, t in items:
        h += f'<a class="{"on" if k == activo else ""}" href="#">{IC[k]}{t}</a>'
    h += '<a href="#"><span class="cp" aria-hidden="true">C<i>+</i></span>Asesor</a></nav>'
    h += f'<a class="fab" href="#" aria-label="Registrar movimiento">{IC["plus"]}</a>'
    return h

def cifra(v, opt):
    if opt == "act":
        return f'<div class="big"><span class="tm" style="font-size:26px;margin-right:2px">₡</span>{v}</div>'
    return f'<div class="big"><span class="cur">₡</span>{v}</div>'

RITMO_SVG = '''<div class="ch">
<svg viewBox="0 0 318 120" role="img" aria-label="Gasto acumulado real frente al ritmo ideal del mes">
<path class="gr" d="M0 20H318M0 65H318M0 110H318"></path>
<path class="ld" d="M6 76L312 14"></path>
<path class="lp" d="M179 45L312 21"></path>
</svg>
<div class="rv"><svg viewBox="0 0 318 120" aria-hidden="true">
<path class="ar" d="M6 78L16 77L26 74L37 73L47 70L57 68L67 66L77 62L88 61L98 58L108 57L118 54L128 53L139 50L149 49L159 47L169 46L179 45L179 110L6 110Z"></path>
<path class="ln" d="M6 78L16 77L26 74L37 73L47 70L57 68L67 66L77 62L88 61L98 58L108 57L118 54L128 53L139 50L149 49L159 47L169 46L179 45"></path>
<circle class="dot" cx="179" cy="45" r="5"></circle></svg></div>
</div>'''

def ritmo(opt):
    ley = '<div class="r" style="gap:12px"><span class="r note" style="gap:5px"><i class="dt" style="background:var(--accent)"></i>Real</span><span class="r note" style="gap:5px"><i class="dt" style="background:var(--dim)"></i>Ideal</span></div>'
    eje = '<div class="r sp mono eje"><span>1</span><span>10</span><span class="tp">18, hoy</span><span>25</span><span>31</span></div>'
    if opt == "act":
        eje = eje.replace("18, hoy", "18 · hoy")
    cls = "card ritmo" if opt != "c" else "plano lq ritmo"
    return f'<div class="{cls}"><div class="r sp"><h2 class="h2">Ritmo del mes</h2>{ley}</div>{RITMO_SVG}{eje}</div>'

KPIS = [("Ingreso", "₡1,85 M", "esperado"), ("Gastado", "₡920 mil", "a hoy"), ("Compromisos", "₡425 mil", "4 pendientes")]

def kpis(opt):
    if opt in ("act", "a"):
        return '<div class="g3">' + "".join(f'<div class="k"><span class="l">{l}</span><span class="v">{v}</span><span class="d tm">{d}</span></div>' for l, v, d in KPIS) + "</div>"
    if opt == "b":
        return '<div class="card kg">' + "".join(f'<div class="kc"><span class="l">{l}</span><span class="v">{v}</span><span class="d">{d}</span></div>' for l, v, d in KPIS) + "</div>"
    return '<div class="ledger lq">' + "".join(f'<div class="lr"><span class="l">{l} <span class="d">{d}</span></span><span class="v">{v}</span></div>' for l, v, d in KPIS) + "</div>"

def accion(opt):
    eti = '<span class="ey">Tu próxima mejor acción</span>' if opt == "act" else '<span class="lbl">Tu próxima mejor acción</span>'
    cls = "card acc" if opt != "c" else "vidrio acc"
    return (f'<a class="{cls}" href="#" style="flex-direction:row;align-items:center;padding:12px 14px">'
            f'<span class="bub warn">{IC["bolt"]}</span><span class="col gr1" style="gap:2px">{eti}'
            f'<b style="font-size:14.5px">Restaurantes pasó su sobre por ₡8.500</b></span>{IC["chev"]}</a>')

def cabecera(fecha_act, fecha, titulo, opt, extra=""):
    f = f'<div class="ey">{fecha_act}</div>' if opt == "act" else f'<div class="dte">{fecha}</div>'
    return f'<div class="hd"><div>{f}<h1 class="h1">{titulo}</h1></div><div class="r">{extra}<a class="ib av" href="#" aria-label="Cuenta y configuración">A</a></div></div>'

def seg(items, opt):
    # A, B y C: navegación «prioridad+». Lo que no cabe completo pasa a «Más»; nunca se ve una pestaña cortada.
    prio = opt != "act" and len(items) > 3
    cls = "seg prio" if prio else "seg"
    h = f'<nav class="{cls}" aria-label="Vistas">' + "".join(f'<a class="{"on" if i == 0 else ""}" href="#">{t}</a>' for i, t in enumerate(items))
    if prio:
        h += f'<a class="mas" href="#" aria-label="Más vistas: {", ".join(items[3:])}">Más {IC["chev"]}</a>'
    return h + "</nav>"

def hoy(opt):
    vd_txt = "₡38.000 por debajo del ritmo ideal"
    sub = "₡38.800 por día · quedan 13 días de diciembre" if opt == "act" else "₡38.800 por día. Quedan 13 días de diciembre."
    hero = (f'<div class="hero"><div class="lb">Libre para gastar {IC["q"]}</div>{cifra("505.000", opt)}'
            f'<div class="vd pos">{IC["ok"]}{vd_txt}</div><p class="sub">{sub}</p></div>')
    if opt == "c":
        hero = hero.replace('<div class="hero">', '<div class="hero vidrio">', 1)
    body = (cabecera("Jue 18 dic", "Jueves 18 de diciembre", "Hoy", opt, f'<button class="ib" aria-label="Ocultar montos">{IC["eye"]}</button>')
            + seg(["Panel", "Acciones", "Progreso"], opt) + hero + ritmo(opt) + kpis(opt) + accion(opt))
    return f'<div class="sc">{body}</div><div class="fd"></div>{tabbar("hoy")}'

def patrimonio(opt):
    vd = "+₡312.000 este mes · +1,7 %" if opt == "act" else "+₡312.000 este mes (+1,7 %)"
    eti = '<div class="ey">Lo que tenés menos lo que debés</div>'
    hd = cabecera("Lo que tenés menos lo que debés", "Lo que tenés menos lo que debés", "Patrimonio", opt)
    hero = f'<div class="hero{" vidrio" if opt == "c" else ""}"><div class="lb">Patrimonio neto {IC["q"]}</div>{cifra("19.145.000", opt)}<div class="vd pos">{IC["up"]}{vd}</div></div>'
    per = '<div class="r per3" style="gap:4px"><button class="pl" style="height:36px;padding:0 12px">6 M</button><button class="pl on" style="height:36px;padding:0 12px">1 A</button><button class="pl" style="height:36px;padding:0 12px">Todo</button></div>'
    graf = (f'<div class="{"card" if opt != "c" else "plano lq"}"><div class="r sp"><h2 class="h2">Cómo ha crecido</h2>{per}</div>'
            '<div class="ch"><svg viewBox="0 0 318 120" role="img" aria-label="Patrimonio neto de los últimos doce meses: sube de 17 a 19,1 millones"><path class="gr" d="M0 20H318M0 65H318M0 110H318"></path></svg>'
            '<div class="rv"><svg viewBox="0 0 318 120" aria-hidden="true"><path class="ar" d="M6 96L34 92L62 88L90 90L117 80L145 74L173 70L201 62L229 58L256 46L284 40L312 30L312 110L6 110Z"></path>'
            '<path class="ln" d="M6 96L34 92L62 88L90 90L117 80L145 74L173 70L201 62L229 58L256 46L284 40L312 30"></path><circle class="dot" cx="312" cy="30" r="5"></circle></svg></div></div>'
            '<div class="r sp mono eje"><span>Ene</span><span>Abr</span><span>Jul</span><span>Oct</span><span class="tp">Dic</span></div></div>')
    filas = [("var(--c1)", "Ahorro en metas y fondos", "₡8.475.000"), ("var(--c4)", "Vehículo", "₡7.500.000"), ("var(--c2)", "Inversiones", "₡6.420.000"), ("var(--c3)", "Efectivo y cuentas", "₡1.240.000")]
    col = "".join(f'<div class="r sp fila"><span class="r"><i class="dt" style="background:{c}"></i>{t}</span><span class="num">{v}</span></div>' for c, t, v in filas)
    col += '<div class="r sp fila deuda"><span class="r"><i class="dt" style="background:var(--c5)"></i>Deudas</span><span class="num tn">−₡4.490.000</span></div>'
    comp = (f'<div class="{"card" if opt != "c" else "plano lq"} comp" style="gap:10px"><div class="r sp"><h2 class="h2">De qué está hecho</h2><span class="note">Activos ₡23.635.000</span></div>'
            '<div class="stk" role="img" aria-label="Ahorro 36 %, vehículo 32 %, inversiones 27 %, efectivo 5 %"><i style="width:36%;background:var(--c1)"></i><i style="width:32%;background:var(--c4)"></i><i style="width:27%;background:var(--c2)"></i><i style="width:5%;background:var(--c3)"></i></div>'
            f'<div class="col">{col}</div></div>')
    body = hd + seg(["Resumen", "Inversiones", "Protección", "Libertad", "Indicadores"], opt) + hero + graf + comp
    return f'<div class="sc">{body}</div><div class="fd"></div>{tabbar("patri")}'

def escritorio(opt):
    nav = [("hoy", "Hoy"), ("flujo", "Flujo"), ("planes", "Planes"), ("patri", "Patrimonio")]
    side = '<aside class="dk-side"><div class="dk-marca">CARTERA<i>+</i></div><nav class="dk-nav">'
    side += "".join(f'<a class="{"on" if k == "hoy" else ""}" href="#">{IC[k]}<span>{t}</span></a>' for k, t in nav)
    side += '<a href="#"><span class="cp" aria-hidden="true">C<i>+</i></span><span>Asesor</span></a></nav>'
    side += f'<a class="dk-reg" href="#">{IC["plus"]}<span>Registrar</span></a></aside>'
    vd = "₡38.000 por debajo del ritmo ideal"
    sub = "₡38.800 por día · quedan 13 días de diciembre" if opt == "act" else "₡38.800 por día. Quedan 13 días de diciembre."
    hero = (f'<div class="hero{" vidrio" if opt == "c" else ""}"><div class="lb">Libre para gastar {IC["q"]}</div>{cifra("505.000", opt)}'
            f'<div class="vd pos">{IC["ok"]}{vd}</div><p class="sub">{sub}</p></div>')
    metas = [("85", "var(--accent)", "Laptop nueva", "llega en may 2027"), ("70", "var(--c2)", "Prima de la casa", "llega en jun 2029"), ("48", "var(--c4)", "Viaje a Europa", "llega en jun 2028")]
    mt = "".join(
        f'<div class="r mrow"><div style="position:relative;width:44px;height:44px;flex:none"><svg class="ring" width="44" height="44" viewBox="0 0 36 36" aria-hidden="true"><circle class="rg" cx="18" cy="18" r="15.915"></circle><circle class="rf" cx="18" cy="18" r="15.915" style="stroke-dasharray:{p} 100;stroke:{c}"></circle></svg><span class="num" style="position:absolute;inset:0;display:grid;place-items:center;font-size:11px">{p}%</span></div><div class="col gr1" style="gap:2px"><b>{t}</b><span class="note">{n}</span></div></div>'
        for p, c, t, n in metas)
    metas_card = f'<div class="{"card" if opt != "c" else "plano lq"} metas mh"><div class="r sp"><h2 class="h2">Tus metas</h2><a class="lk" href="#">Ver Planes</a></div><div class="mh-g">{mt}</div></div>'
    movs = [("Supermercado", "Comida · hoy", "−₡24.300", ""), ("Salario de diciembre", "Ingreso · 15 dic", "+₡925.000", " tp"), ("Restaurante", "Restaurantes · 14 dic", "−₡12.800", ""), ("Gasolina", "Transporte · 13 dic", "−₡30.000", "")]
    mv = "".join(f'<div class="r sp mrow"><div class="col" style="gap:2px"><b>{t}</b><span class="note">{n}</span></div><span class="num{c}">{v}</span></div>' for t, n, v, c in movs)
    movs_card = f'<div class="{"card" if opt != "c" else "plano lq"} metas"><div class="r sp"><h2 class="h2">Últimos movimientos</h2><a class="lk" href="#">Ver Flujo</a></div>{mv}</div>'
    hd = cabecera("Jue 18 dic", "Jueves 18 de diciembre", "Hoy", opt, f'<button class="ib" aria-label="Ocultar montos">{IC["eye"]}</button>')
    main = (f'<main class="dk-main">{hd}{seg(["Panel", "Acciones", "Progreso"], opt)}'
            f'<div class="dk-grid"><div class="dk-c1">{hero}{ritmo(opt)}{metas_card}</div><div class="dk-c2">{kpis(opt)}{accion(opt)}{movs_card}</div></div></main>')
    return f'<div class="dk">{side}{main}</div>'

OPCIONES = [("act", "Actual (mockup aprobado)"), ("a", "A · Refinamiento conservador"), ("b", "B · Evolución premium equilibrada"), ("c", "C · Elevación ambiciosa (dirección elegida, sin serif)")]
PANTALLAS = [("hoy", "Hoy · móvil", hoy, "m"), ("patrimonio", "Patrimonio · móvil", patrimonio, "m"), ("escritorio", "Hoy · escritorio", escritorio, "d")]

def frame(opt, tema, fn, tipo, pid):
    cls = f'ph opt-{opt}{" dark" if tema == "oscuro" else ""}{" desk" if tipo == "d" else ""}'
    return f'<div class="marco {tipo}" id="{pid}"><div class="{cls}">{fn(opt)}</div></div>'

def main():
    base = BASE.read_text()
    capas = "".join((R / f"opt-{o}.css").read_text() for o in ("a", "b", "c")) + (R / "escritorio.css").read_text()
    filas = []
    for pk, pt, fn, tipo in PANTALLAS:
        for tema in ("claro", "oscuro"):
            celdas = "".join(
                f'<figure class="celda"><figcaption>{ot}</figcaption>{frame(o, tema, fn, tipo, f"{pk}-{o}-{tema}")}</figure>'
                for o, ot in OPCIONES)
            filas.append(f'<section class="fila-cmp {tipo}" data-pantalla="{pk}" data-tema="{tema}"><h2>{pt} · {tema}</h2><div class="cmp-grid">{celdas}</div></section>')
    html = f'''<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CARTERA+ · M4 · Tres evoluciones visuales</title>
<meta name="claude:search" content="Comparador lado a lado de tres propuestas de evolución visual para una app de finanzas personales, frente al diseño actual. Muestra las pantallas Hoy y Patrimonio en teléfono y Hoy en escritorio, en modo claro y oscuro, con filtros por pantalla y tema. Datos sintéticos.">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700&family=Sora:wght@400;500;600;700&family=Space+Mono&display=swap" rel="stylesheet">
<style>{base}{capas}{(R / "comparador.css").read_text()}</style></head><body>
<header class="pg-hd"><h1>CARTERA+ · Experience 2.0 · M4</h1><p>Tres evoluciones visuales controladas, sobre el mockup aprobado. Datos sintéticos (Ana Rojas, diciembre). Prototipos aislados: no reemplazan pantallas de producción.</p>
<div class="filtros" role="group" aria-label="Filtros"><button data-f="todo" class="on">Todo</button><button data-f="hoy">Hoy</button><button data-f="patrimonio">Patrimonio</button><button data-f="escritorio">Escritorio</button><button data-t="claro">Claro</button><button data-t="oscuro">Oscuro</button></div></header>
{"".join(filas)}
<script>{(R / "comparador.js").read_text()}</script></body></html>'''
    (OUT / "index.html").write_text(html)

if __name__ == "__main__":
    main()
