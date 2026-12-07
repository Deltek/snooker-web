"""Tests du jeu de snooker avec Playwright (Chromium sans fenêtre)."""
import json
import sys
from playwright.sync_api import sync_playwright

from common import OUT, launch, serve

URL = serve()
W, H, RAIL = 3569, 1778, 120
results = []


def check(name, ok, detail=""):
    results.append((name, ok, detail))
    print(("OK   " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))


def table_px(page, x, y):
    box = page.locator("#table").bounding_box()
    s = box["width"] / (W + 2 * RAIL)
    return box["x"] + (x + RAIL) * s, box["y"] + (y + RAIL) * s


with sync_playwright() as p:
    browser = launch(p)
    page = browser.new_page(viewport={"width": 1400, "height": 850}, locale="fr-FR")
    errors = []
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: m.type == "error" and errors.append(f"console: {m.text}"))
    page.add_init_script("try { localStorage.clear() } catch {}")
    page.goto(URL)
    page.wait_for_timeout(800)
    page.screenshot(path=f"{OUT}/01_depart.png")
    check("Chargement sans erreur", not errors, "; ".join(errors))
    check("Message de départ", "casse" in page.inner_text("#message"), page.inner_text("#message"))

    # ---------------------------------------------------------- règles (unitaires)
    rules = page.evaluate("""async () => {
      const { evaluateShot, remainingPoints } = await import('./js/rules.js');
      const B = (kind) => ({ kind });
      const S = (first, potted = [], cuePotted = false) => ({
        firstHit: first ? B(first) : null, potted: potted.map(B), cuePotted });
      const r = (on, shot, reds) => evaluateShot(on, shot, reds);
      return {
        redPot: r('red', S('red', ['red']), 14),
        twoReds: r('red', S('red', ['red', 'red']), 13),
        miss: r('red', S(null), 15),
        wrongFirst: r('red', S('black'), 15),
        redAndColour: r('red', S('red', ['red', 'pink']), 14),
        colourPot: r('colour', S('blue', ['blue']), 10),
        colourWrong: r('colour', S('red'), 10),
        lastColour: r('colour', S('black', ['black']), 0),
        clearYellow: r('yellow', S('yellow', ['yellow']), 0),
        clearSkip: r('yellow', S('green', ['green']), 0),
        black: r('black', S('black', ['black']), 0),
        cueIn: r('red', S('red', [], true), 15),
        rem147: remainingPoints(15, 'red'),
        remColour: remainingPoints(0, 'colour'),
        remPink: remainingPoints(0, 'pink'),
      };
    }""")
    check("Rouge empochée : +1, puis couleur", rules["redPot"]["points"] == 1 and rules["redPot"]["nextBallOn"] == "colour")
    check("Deux rouges : +2", rules["twoReds"]["points"] == 2)
    check("Aucune bille touchée : faute 4", rules["miss"]["foul"] and rules["miss"]["foulValue"] == 4)
    check("Noire touchée sur rouge : faute 7", rules["wrongFirst"]["foulValue"] == 7)
    check("Rouge + rose empochées : faute 6, rose replacée",
          rules["redAndColour"]["foul"] and rules["redAndColour"]["foulValue"] == 6 and rules["redAndColour"]["respot"] == ["pink"])
    check("Bleue sur couleur : +5, replacée, puis rouge",
          rules["colourPot"]["points"] == 5 and rules["colourPot"]["respot"] == ["blue"] and rules["colourPot"]["nextBallOn"] == "red")
    check("Rouge touchée sur couleur : faute", rules["colourWrong"]["foul"])
    check("Couleur après la dernière rouge : puis jaune", rules["lastColour"]["nextBallOn"] == "yellow")
    check("Phase finale : jaune puis verte", rules["clearYellow"]["nextBallOn"] == "green" and not rules["clearYellow"]["respot"])
    check("Phase finale : verte avant la jaune = faute", rules["clearSkip"]["foul"])
    check("Noire finale : fin de manche", rules["black"]["frameOver"])
    check("Blanche empochée : faute", rules["cueIn"]["foul"] and {"code": "cuePotted"} in rules["cueIn"]["reasons"])
    check("Points restants 147 / 34 / 13",
          (rules["rem147"], rules["remColour"], rules["remPink"]) == (147, 34, 13),
          str((rules["rem147"], rules["remColour"], rules["remPink"])))

    # ---------------------------------------------------------- physique : casse
    phys = page.evaluate("""async () => {
      const C = await import('./js/constants.js');
      const { step, strike } = await import('./js/physics.js');
      const balls = [{ kind: 'cue', x: C.BAULK_X - 100, y: C.H / 2 + 150 }];
      for (const k of C.COLOUR_ORDER) balls.push({ kind: k, ...C.SPOTS[k] });
      const ax = C.SPOTS.pink.x + 2 * C.R + 3, gap = 2 * C.R + 0.4;
      for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++)
        balls.push({ kind: 'red', x: ax + r * gap * Math.sqrt(3) / 2, y: C.H / 2 + (i - r / 2) * gap });
      balls.forEach((b) => Object.assign(b, { vx: 0, vy: 0, potted: false, spinV: 0, spinS: 0, spinUsed: true }));
      const cue = balls[0];
      const target = balls[balls.length - 1]; // rouge du bas, dernière rangée : trajet libre de la bleue et de la rose
      strike(cue, Math.atan2(target.y - cue.y, target.x - cue.x), 1, 0, 0);
      const shot = { firstHit: null, potted: [], cuePotted: false };
      let t = 0;
      while (step(balls, 1 / 60, shot) && t < 60) t += 1 / 60;
      const bad = balls.filter((b) => !b.potted && (!isFinite(b.x) || b.x < -1 || b.x > C.W + 1 || b.y < -1 || b.y > C.H + 1));
      let overlap = 0;
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        if (!a.potted && !b.potted && Math.hypot(a.x - b.x, a.y - b.y) < 2 * C.R - 1) overlap++;
      }
      return { t, first: shot.firstHit && shot.firstHit.kind, potted: shot.potted.length, bad: bad.length, overlap };
    }""")
    check("Casse : les billes s'arrêtent", phys["t"] < 30, f"{phys['t']:.1f} s")
    check("Casse : rouge touchée en premier", phys["first"] == "red")
    check("Casse : aucune bille hors table ni superposée", phys["bad"] == 0 and phys["overlap"] == 0, json.dumps(phys))

    # ---------------------------------------------------------- partie réelle (souris)
    x, y = table_px(page, 737 - 100, H / 2 + 150)
    page.mouse.move(x, y)
    page.mouse.click(x, y)
    page.wait_for_timeout(200)
    tx, ty = table_px(page, 2914, H / 2 + 105)  # rouge du bas du paquet, trajet libre
    page.mouse.move(tx, ty)
    page.wait_for_timeout(200)
    page.screenshot(path=f"{OUT}/02_visee.png")
    page.mouse.move(tx, ty)
    page.mouse.down()
    page.mouse.move(tx - 250, ty, steps=10)
    page.screenshot(path=f"{OUT}/03_puissance.png")
    page.mouse.up()
    page.wait_for_timeout(500)
    page.wait_for_function("() => !document.querySelector('#message').textContent.includes('casse')", timeout=30000)
    page.wait_for_timeout(300)
    msg = page.inner_text("#message")
    page.screenshot(path=f"{OUT}/04_apres_casse.png")
    check("Casse à la souris jouée et arbitrée", bool(msg), msg)

    # ---------------------------------------------------------- barre de puissance glissable
    page.wait_for_timeout(500)
    # le joueur courant vise toujours quelque part ; on tire avec la barre
    bar = page.locator("#power").bounding_box()
    before = page.inner_text("#message")
    page.mouse.move(bar["x"] + 2, bar["y"] + bar["height"] / 2)
    page.mouse.down()
    page.mouse.move(bar["x"] + bar["width"] * 0.4, bar["y"] + bar["height"] / 2, steps=5)
    page.mouse.up()
    try:
        page.wait_for_function("(b) => document.querySelector('#message').textContent !== b", arg=before, timeout=30000)
        check("Tir avec la barre de puissance", True, page.inner_text("#message"))
    except Exception:
        check("Tir avec la barre de puissance", False, "aucun coup joué")

    check("Aucune erreur pendant la partie", not errors, "; ".join(errors))
    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} tests réussis")
sys.exit(1 if failed else 0)
