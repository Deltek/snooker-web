"""Tests de l'ordinateur : partie complète IA contre IA, puis tour de l'IA dans l'interface."""
import json, sys
from playwright.sync_api import sync_playwright

from common import OUT, launch, serve

URL = serve()
results = []
def check(name, ok, detail=""):
    results.append(ok); print(("OK   " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))

FRAME_JS = """async (level) => {
  const C = await import('./js/constants.js');
  const { step } = await import('./js/physics.js');
  const { strike } = await import('./js/physics.js');
  const { evaluateShot, value } = await import('./js/rules.js');
  const { planShot, chooseCuePlacement } = await import('./js/ai.js');
  const mk = (kind, x, y) => ({ kind, x, y, vx: 0, vy: 0, potted: false, spinV: 0, spinS: 0, spinUsed: true });
  const balls = [mk('cue', 0, 0)];
  for (const k of C.COLOUR_ORDER) balls.push(mk(k, C.SPOTS[k].x, C.SPOTS[k].y));
  const ax = C.SPOTS.pink.x + 2 * C.R + 3, gap = 2 * C.R + 0.4;
  for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) balls.push(mk('red', ax + r * gap * Math.sqrt(3) / 2, C.H / 2 + (i - r / 2) * gap));
  const cue = balls[0];
  const free = (x, y, self) => balls.every((b) => b === self || b.potted || Math.hypot(b.x - x, b.y - y) >= 2 * C.R + 0.5);
  const respot = (k) => { const b = balls.find((x) => x.kind === k); if (!b.potted) return;
    const s = C.SPOTS[k]; for (let x = s.x; x < C.W - C.R; x += 2) if (free(x, s.y, b)) { Object.assign(b, { x, y: s.y, potted: false }); return; } };
  const score = [0, 0]; let cur = 0, on = 'red', inHand = true;
  const st = { shots: 0, pots: 0, fouls: 0, maxBreak: 0, planMs: 0, maxPlanMs: 0, reasons: {} };
  let brk = 0, over = false;
  while (!over && st.shots < 400) {
    if (inHand) { cue.potted = false; const p = chooseCuePlacement(balls, cue, on); cue.x = p.x; cue.y = p.y; inHand = false; }
    const t0 = performance.now();
    const plan = planShot(balls, cue, on, level, score[cur] - score[1 - cur]);
    const dt = performance.now() - t0; st.planMs += dt; st.maxPlanMs = Math.max(st.maxPlanMs, dt);
    strike(cue, plan.aim, plan.power, plan.spinV, plan.spinS);
    const shot = { firstHit: null, potted: [], cuePotted: false };
    for (let i = 0; i < 6000 && step(balls, 1 / 60, shot); i++);
    st.shots++;
    const reds = balls.filter((b) => b.kind === 'red' && !b.potted).length;
    const res = evaluateShot(on, shot, reds);
    if (res.foul) { st.fouls++; score[1 - cur] += res.foulValue; res.reasons.forEach((r) => st.reasons[r] = (st.reasons[r] || 0) + 1); brk = 0; cur = 1 - cur; }
    else if (res.points > 0) { st.pots++; score[cur] += res.points; brk += res.points; st.maxBreak = Math.max(st.maxBreak, brk); }
    else { brk = 0; cur = 1 - cur; }
    [...res.respot].sort((a, b) => value(b) - value(a)).forEach(respot);
    on = res.nextBallOn;
    if (shot.cuePotted) inHand = true;
    if (res.frameOver || on === null) {
      if (score[0] === score[1]) { respot('black'); on = 'black'; inHand = true; } else over = true;
    }
  }
  st.avgPlanMs = Math.round(st.planMs / st.shots); st.maxPlanMs = Math.round(st.maxPlanMs); delete st.planMs;
  return { over, score, ...st, redsLeft: balls.filter((b) => b.kind === 'red' && !b.potted).length, on };
}"""

with sync_playwright() as p:
    browser = launch(p)
    page = browser.new_page(viewport={"width": 1400, "height": 850}, locale="fr-FR")
    errors = []
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: m.type == "error" and errors.append(f"console: {m.text}"))
    page.add_init_script("try { localStorage.clear() } catch {}")
    page.goto(URL); page.wait_for_timeout(500)

    for level in ["easy", "medium", "hard"]:
        r = page.evaluate(FRAME_JS, level)
        print(f"  {level}: {json.dumps(r, ensure_ascii=False)}")
        check(f"IA {level} contre elle-même : manche terminée", r["over"], f"{r['shots']} coups, score {r['score']}")
        check(f"IA {level} : temps de réflexion raisonnable", r["maxPlanMs"] < 2500, f"moy. {r['avgPlanMs']} ms, max {r['maxPlanMs']} ms")

    # Tour de l'IA dans l'interface
    page.select_option("#opponent", "hard")
    check("Joueur 2 renommé Ordinateur", page.inner_text('.player[data-i="1"] .name') == "Ordinateur")
    # le joueur 1 rate volontairement : coup très doux loin des billes -> l'IA doit jouer
    box = page.locator("#table").bounding_box()
    s = box["width"] / (3569 + 240)
    px = lambda x, y: (box["x"] + (x + 120) * s, box["y"] + (y + 120) * s)
    x, y = px(637, 889 + 150); page.mouse.click(x, y); page.wait_for_timeout(200)
    tx, ty = px(637, 1500); page.mouse.move(tx, ty); page.mouse.down(); page.mouse.move(tx, ty + 40, steps=4); page.mouse.up()
    page.wait_for_function("() => !document.querySelector('#aiStatus').hidden", timeout=20000)
    check("L'ordinateur prend la main", True)
    page.wait_for_timeout(1500); page.screenshot(path=f"{OUT}/05_ia_vise.png")
    before = page.inner_text("#message")
    page.wait_for_function("(b) => document.querySelector('#message').textContent !== b", arg=before, timeout=60000)
    page.wait_for_timeout(500)
    check("L'ordinateur a joué", True, page.inner_text("#message"))
    page.screenshot(path=f"{OUT}/06_ia_apres.png")
    check("Aucune erreur dans la page", not errors, "; ".join(errors))
    browser.close()

print(f"\n{sum(results)}/{len(results)} tests réussis")
sys.exit(0 if all(results) else 1)
