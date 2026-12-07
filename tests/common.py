"""Outils partagés des tests : serveur local, lancement de Chromium, dossier des captures."""
import functools
import http.server
import os
import socketserver
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tests" / "output"
OUT.mkdir(exist_ok=True)


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    """Sert le projet sur un port libre, en arrière-plan. Renvoie l'URL de la page."""
    handler = functools.partial(_QuietHandler, directory=str(ROOT))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{httpd.server_address[1]}/"


def launch(p):
    """Chromium complet, rendu WebGL logiciel. Sous WSL, l'affichage Wayland empêche
    WebGL de démarrer : on le retire de l'environnement du navigateur."""
    env = {k: v for k, v in os.environ.items() if k not in ("WAYLAND_DISPLAY", "DISPLAY")}
    return p.chromium.launch(channel="chromium", args=["--enable-unsafe-swiftshader"], env=env)
