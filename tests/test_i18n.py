"""Test des langues : détection du navigateur, changement de langue, mémorisation."""
import sys
from playwright.sync_api import sync_playwright
from common import OUT, launch, serve

URL = serve()
W, H, RAIL = 3569, 1778, 120
results = []
def check(name, ok, detail=""):
    results.append(ok); print(("OK   " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))

def table_px(page, x, y):
    box = page.locator("#table").bounding_box()
    s = box["width"] / (W + 2 * RAIL)
    return box["x"] + (x + RAIL) * s, box["y"] + (y + RAIL) * s

def foul_shot(page):
    """Place la blanche puis joue un coup doux vers la bande du bas : aucune bille touchée."""
    x, y = table_px(page, 637, H / 2 + 150); page.mouse.click(x, y); page.wait_for_timeout(200)
    tx, ty = table_px(page, 637, 1500); page.mouse.move(tx, ty); page.mouse.down()
    page.mouse.move(tx, ty + 40, steps=4); page.mouse.up()
    before = page.inner_text("#message")
    page.wait_for_function("(b) => document.querySelector('#message').textContent !== b", arg=before, timeout=30000)

with sync_playwright() as p:
    browser = launch(p)
    errors = []

    # 1. Navigateur en anglais -> page en anglais
    ctx = browser.new_context(locale="en-US", viewport={"width": 1400, "height": 850})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL); page.wait_for_timeout(500)
    check("Navigateur anglais : page en anglais", page.inner_text("#newMatchBtn") == "New match", page.inner_text("#newMatchBtn"))
    check("Langue de la page = en", page.evaluate("document.documentElement.lang") == "en")
    check("Message de départ en anglais", "to break" in page.inner_text("#message"), page.inner_text("#message"))
    check("Noms par défaut en anglais", page.inner_text('.player[data-i="0"] .name') == "Player 1")
    check("Bille à jouer en anglais", page.inner_text("#ballOn") == "Red")
    check("Aide en anglais", "Pot a red" in page.inner_html(".help ul"))
    foul_shot(page)
    check("Faute décrite en anglais", "Foul by" in page.inner_text("#message") and "no ball hit" in page.inner_text("#message"), page.inner_text("#message"))
    page.screenshot(path=f"{OUT}/i18n_en.png")

    # 2. Passage en français : le message affiché est retraduit
    page.select_option("#lang", "fr")
    page.wait_for_timeout(200)
    check("Bouton traduit en français", page.inner_text("#newMatchBtn") == "Nouveau match")
    check("Message retraduit en français, noms compris", "Faute de Joueur 1" in page.inner_text("#message") and "aucune bille touchée" in page.inner_text("#message") and "pour Joueur 2" in page.inner_text("#message"), page.inner_text("#message"))
    check("Noms par défaut traduits", page.inner_text('.player[data-i="1"] .name') == "Joueur 2")

    # 3. Un nom saisi n'est pas écrasé ; l'ordinateur suit la langue
    page.evaluate("""() => { document.querySelector('.player[data-i="0"] .name').textContent = 'Ronnie'; }""")
    page.select_option("#opponent", "easy")
    check("Ordinateur en français", page.inner_text('.player[data-i="1"] .name') == "Ordinateur")
    page.select_option("#lang", "en")
    page.wait_for_timeout(200)
    check("Ordinateur en anglais", page.inner_text('.player[data-i="1"] .name') == "Computer")
    check("Nom saisi conservé", page.inner_text('.player[data-i="0"] .name') == "Ronnie")
    page.select_option("#opponent", "")
    check("Retour à deux joueurs : nom par défaut", page.inner_text('.player[data-i="1"] .name') == "Player 2", page.inner_text('.player[data-i="1"] .name'))

    # 4. Le choix est mémorisé, même si le navigateur est dans une autre langue
    page.select_option("#lang", "fr"); page.reload(); page.wait_for_timeout(500)
    check("Choix mémorisé après rechargement", page.inner_text("#newMatchBtn") == "Nouveau match")
    ctx.close()

    # 5. Navigateur dans une langue non prise en charge -> anglais ; français régional -> français
    for loc, expected in [("de-DE", "New match"), ("fr-CA", "Nouveau match")]:
        ctx = browser.new_context(locale=loc); page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL); page.wait_for_timeout(400)
        check(f"Navigateur {loc} : {expected}", page.inner_text("#newMatchBtn") == expected, page.inner_text("#newMatchBtn"))
        ctx.close()

    check("Aucune erreur dans la page", not errors, "; ".join(errors[:5]))
    browser.close()

print(f"\n{sum(results)}/{len(results)} tests réussis")
sys.exit(0 if all(results) else 1)
