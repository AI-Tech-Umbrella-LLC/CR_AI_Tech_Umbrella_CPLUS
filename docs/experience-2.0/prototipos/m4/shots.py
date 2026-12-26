import asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright
R=Path(__file__).resolve().parent; OUT=R/"shots"; OUT.mkdir(exist_ok=True)
URL=(R/"index.html").as_uri()
OPTS=["act","a","b","c"]; PANT=[("hoy","m"),("patrimonio","m"),("escritorio","d")]
MED="""() => { const cortes=[]; for (const e of document.querySelectorAll('.marco:not(.oculto) *')) {
 if (!(e instanceof HTMLElement)) continue; if (e.closest('svg,[aria-hidden="true"]')) continue;
 const tp=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()); if(!tp) continue;
 const cs=getComputedStyle(e); if(cs.display==='inline'||cs.visibility==='hidden') continue; if(e.clientWidth<=1) continue;
 if(cs.textOverflow==='ellipsis') continue;
 const c=e.getBoundingClientRect(); const rg=document.createRange();
 // texto fuera de su caja o fuera del marco del teléfono
 const marco=e.closest('.ph').getBoundingClientRect();
 for (const n of e.childNodes){ if(n.nodeType!==3||!n.textContent.trim()) continue; rg.selectNodeContents(n);
  for (const r of rg.getClientRects()){ if(r.width>0&&(r.right>c.right+1||r.left<c.left-1||r.right>marco.right+0.5)) {cortes.push(e.className+': '+n.textContent.trim().slice(0,30)); break;} } }
 } return [...new Set(cortes)]; }"""
async def main():
  res={}
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for pk,tipo in PANT:
      vw,vh=(390,844) if tipo=="m" else (1280,800)
      for o in OPTS:
        for tema in ("claro","oscuro"):
          pid=f"{pk}-{o}-{tema}"
          pg=await b.new_page(viewport={"width":vw,"height":vh},device_scale_factor=2,reduced_motion="reduce")
          await pg.goto(URL+"?solo="+pid); await pg.evaluate("document.fonts.ready"); await pg.wait_for_timeout(500)
          el=await pg.query_selector("#"+pid+" > .ph")
          await el.screenshot(path=str(OUT/f"{pid}.png"))
          # medición: solo dentro del teléfono (ignora lo que la máscara de las pestañas desvanece a propósito)
          res[pid]=await pg.evaluate(MED)
          await pg.close()
    await b.close()
  (OUT/"cortes.json").write_text(json.dumps(res,ensure_ascii=False,indent=1))
  print({k:v for k,v in res.items() if v})
asyncio.run(main())
