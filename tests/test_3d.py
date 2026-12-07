"""Test de la vue 3D (Three.js, rendu WebGL logiciel)."""
import base64
import sys
from playwright.sync_api import sync_playwright

from common import OUT, launch, serve

URL = serve()
results = []
def check(name, ok, detail=""):
    results.append(ok); print(("OK   " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))

def nonblank(page):
    """Nombre de teintes distinctes dans une capture du canvas 3D (la scène est-elle dessinée ?).
    On passe par une capture d'écran : les pixels d'un canvas WebGL ne se relisent pas après affichage."""
    png = base64.b64encode(page.locator("#table3d").screenshot()).decode()
    return page.evaluate("""async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const t = document.createElement('canvas'); t.width = 200; t.height = 120;
      const x = t.getContext('2d'); x.drawImage(img, 0, 0, 200, 120);
      const d = x.getImageData(0, 0, 200, 120).data; const colors = new Set();
      for (let i = 0; i < d.length; i += 16) colors.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4));
      return colors.size;
    }""", png)


with sync_playwright() as p:
    browser = launch(p)
    page = browser.new_page(viewport={"width": 1400, "height": 850}, locale="fr-FR")
    errors = []
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: m.type == "error" and errors.append(f"console: {m.text}"))
    page.add_init_script("try { localStorage.clear() } catch {}")
    page.goto(URL); page.wait_for_timeout(500)

    page.click("#viewBtn")
    page.wait_for_function("() => !document.getElementById('table3d').hidden", timeout=30000)
    page.wait_for_timeout(2500)
    page.screenshot(path=f"{OUT}/3d_01_placement.png")
    check("Passage en vue 3D", page.inner_text("#viewBtn") == "Vue du dessus", page.inner_text("#viewBtn"))
    check("La scène 3D est dessinée", nonblank(page) > 40, f"{nonblank(page)} teintes distinctes")

    # Placement de la blanche : clic au centre du canvas (projeté sur la table puis ramené dans le D).
    box = page.locator("#table3d").bounding_box()
    cx, cy = box["x"] + box["width"] * 0.45, box["y"] + box["height"] * 0.6
    page.mouse.move(cx, cy); page.mouse.click(cx, cy)
    page.wait_for_timeout(2000)
    page.screenshot(path=f"{OUT}/3d_02_derriere_blanche.png")
    check("Blanche placée, mode visée", page.is_visible("#moveCueBtn"))

    # Rotation : glisser horizontalement de 300 px vers la droite.
    mx, my = box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5
    page.mouse.move(mx, my); page.mouse.down()
    page.mouse.move(mx + 300, my, steps=15); page.mouse.up()
    page.wait_for_timeout(1500)
    page.screenshot(path=f"{OUT}/3d_03_rotation.png")

    # Monter la caméra : glisser vers le haut, puis zoom arrière à la molette.
    page.mouse.move(mx, my); page.mouse.down()
    page.mouse.move(mx, my - 200, steps=10); page.mouse.up()
    page.mouse.wheel(0, 600)
    page.wait_for_timeout(1500)
    page.screenshot(path=f"{OUT}/3d_04_haut_zoom.png")

    # Revenir derrière la blanche vers le paquet de rouges, puis tirer avec la barre.
    page.mouse.move(mx, my); page.mouse.down()
    page.mouse.move(mx - 300, my + 200, steps=15); page.mouse.up()
    page.mouse.wheel(0, -600)
    page.wait_for_timeout(1500)
    page.screenshot(path=f"{OUT}/3d_05_avant_tir.png")
    before = page.inner_text("#message")
    bar = page.locator("#power").bounding_box()
    page.mouse.move(bar["x"] + 2, bar["y"] + bar["height"] / 2); page.mouse.down()
    page.mouse.move(bar["x"] + bar["width"] * 0.8, bar["y"] + bar["height"] / 2, steps=8)
    page.mouse.up()
    page.wait_for_timeout(700)
    page.screenshot(path=f"{OUT}/3d_06_en_mouvement.png")
    page.wait_for_function("(b) => document.querySelector('#message').textContent !== b", arg=before, timeout=60000)
    page.wait_for_timeout(1500)
    page.screenshot(path=f"{OUT}/3d_07_apres_tir.png")
    check("Tir joué en 3D et arbitré", True, page.inner_text("#message"))

    # Images par seconde pendant 2 s (rendu logiciel : indicatif seulement).
    fps = page.evaluate("""() => new Promise((res) => { let n = 0; const t0 = performance.now();
      const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); };
      requestAnimationFrame(f); })""")
    print(f"     images/s (rendu logiciel) : {fps:.0f}")

    # Retour à la vue du dessus.
    page.click("#viewBtn"); page.wait_for_timeout(500)
    check("Retour à la vue du dessus", page.is_visible("#table") and not page.is_visible("#table3d"))
    check("Aucune erreur dans la page", not errors, "; ".join(errors[:5]))
    browser.close()

print(f"\n{sum(results)}/{len(results)} tests réussis")
sys.exit(0 if all(results) else 1)
