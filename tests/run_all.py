"""Lance tous les tests du jeu : python3 tests/run_all.py"""
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
failed = []
for name in ["test_game.py", "test_i18n.py", "test_ai.py", "test_3d.py"]:
    print(f"\n=== {name} ===", flush=True)
    if subprocess.run([sys.executable, str(HERE / name)], cwd=HERE).returncode != 0:
        failed.append(name)

print("\n" + ("Tous les tests sont réussis." if not failed else f"Échecs : {', '.join(failed)}"))
sys.exit(1 if failed else 0)
