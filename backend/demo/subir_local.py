"""Sobe os serviços de Pagamentos e de Acesso e os mocks sem containers, com SQLite descartável.

Dentro de backend/:  uv run python demo/subir_local.py     (Ctrl+C encerra tudo)
Alternativa com Postgres: podman compose -f container-compose.yml up --build
"""
import os
import signal
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

APPS = Path(__file__).resolve().parent.parent / "apps"
SERVICES = [  # name, folder, port, color
    ("access", "AccessService", 8001, "32"),
    ("payment", "PaymentService", 8004, "33"),
    ("content", "ContentMockService", 8006, "37"),
    ("psp", "MockPSPService", 8007, "36"),
]


def forward_logs(name: str, color: str, stream) -> None:
    for line in stream:
        if "/api/health" not in line:
            print(f"\033[{color}m{name:<12}|\033[0m {line}", end="", flush=True)


def main() -> None:
    processes: list[subprocess.Popen] = []
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    with tempfile.TemporaryDirectory(prefix="aprovaai-") as data:
        try:
            for name, folder, port, color in SERVICES:
                env = {**os.environ, "DATABASE_URL": f"sqlite:///{data}/{name}.db", "PYTHONUNBUFFERED": "1"}
                p = subprocess.Popen(
                    [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)],
                    cwd=APPS / folder, env=env, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
                processes.append(p)
                threading.Thread(target=forward_logs, args=(name, color, p.stdout), daemon=True).start()
            while all(p.poll() is None for p in processes):
                try:
                    processes[0].wait(timeout=1)
                except subprocess.TimeoutExpired:
                    pass
            sys.exit("um serviço encerrou (porta já em uso?); veja o log acima")
        except KeyboardInterrupt:
            pass
        finally:
            for p in processes:
                p.terminate()
            for p in processes:
                try:
                    p.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    p.kill()


if __name__ == "__main__":
    main()
