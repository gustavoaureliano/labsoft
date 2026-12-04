"""Populate the demonstration deployment from the PostgreSQL host."""

import argparse
import json
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import NamedTemporaryFile

import httpx

from local import ROOT, SERVICES, read_env, seed_content
from showcase import CANDIDATE_NAME, SEED_PASSWORD, TEACHERS
from showcase_videos import animated_video_sources


def check_services(urls):
    def check(entry):
        name, url = entry
        with httpx.Client(timeout=45, trust_env=False) as client:
            response = client.get(url + "/api/health")
            response.raise_for_status()
            if response.json().get("status") != "ok":
                raise RuntimeError(f"{name}: serviço indisponível para o seed")
            if name == "psp":
                schema = client.get(url + "/openapi.json")
                schema.raise_for_status()
                if schema.json().get("info", {}).get("title") != "Mock PSP":
                    raise RuntimeError("Seed de pagamentos exige o PSP simulado")

    with ThreadPoolExecutor() as executor:
        list(executor.map(check, urls.items()))


def provision_accounts(settings):
    env = {
        **os.environ,
        "DATABASE_URL": settings["DATABASE_URL"],
        "APROVAAI_LOCAL_SEED_PASSWORD": SEED_PASSWORD,
        "APROVAAI_LOCAL_TEACHERS": json.dumps(TEACHERS),
        "APROVAAI_LOCAL_STUDENTS": json.dumps({"candidato": CANDIDATE_NAME}),
    }
    for name in ("PREVIOUS_DEMO_PASSWORD", "PREVIOUS_ADMIN_PASSWORD"):
        env[name] = settings.get(name, "")
    subprocess.run(
        ["uv", "run", "--locked", "python", "-m", "app.seed_local", "--ensure-password"],
        cwd=ROOT / SERVICES["identity"][0], env=env, check=True,
    )


def save_sessions(path, cache):
    with NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as output:
        temporary = Path(output.name)
        json.dump(cache, output)
    temporary.replace(path)


def sign_in(identity, origin, path):
    cache = json.loads(path.read_text()) if path.is_file() else {}
    if cache.get("identity") != identity or cache.get("origin") != origin:
        cache = {"identity": identity, "origin": origin, "accounts": {}}
    accounts = cache["accounts"]
    with httpx.Client(timeout=30, trust_env=False, headers={"Origin": origin}) as client:
        for name in ("aluno", "aluno-plano", "candidato", *TEACHERS):
            session = accounts.get(name)
            if session and session["expires_at"] > time.time() + 60:
                continue

            response = None
            if session and session.get("refresh_token"):
                response = client.post(
                    identity + "/api/v1/auth/refresh",
                    headers={"Cookie": f"aprovaai_refresh={session['refresh_token']}"},
                )
            if response is None or response.status_code == 401:
                response = client.post(identity + "/api/v1/auth/login", json={
                    "email": f"{name}.local@exemplo.com", "password": SEED_PASSWORD,
                })
            response.raise_for_status()
            body = response.json()
            accounts[name] = {
                "access_token": body["access_token"],
                "refresh_token": response.cookies.get("aprovaai_refresh"),
                "expires_at": time.time() + body["expires_in_seconds"],
            }
            save_sessions(path, cache)

    return {name: account["access_token"] for name, account in accounts.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("seed",))
    parser.add_argument("--env-file", type=Path, required=True)
    parser.add_argument("--state-dir", type=Path, default=Path.home() / ".cache/aprovaai/deploy-seed")
    parser.add_argument("--video-dir", type=Path, help="Pasta dos MP4 animados usados pelo seed")
    args = parser.parse_args()
    videos = animated_video_sources(args.video_dir)
    settings = read_env(args.env_file)
    urls = {name: settings[f"{name.upper()}_URL"].rstrip("/") for name in SERVICES}
    origin = settings["FRONTEND_ORIGIN"].rstrip("/")
    if any(not value.startswith("https://") for value in (*urls.values(), origin)):
        raise RuntimeError("As URLs publicadas do seed precisam usar HTTPS")

    check_services(urls)
    provision_accounts(settings)
    args.state_dir.mkdir(parents=True, mode=0o700, exist_ok=True)
    tokens = sign_in(urls["identity"], origin, args.state_dir / "sessions.json")
    seed_content(urls, tokens, origin, args.state_dir, videos)


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, httpx.HTTPError, subprocess.CalledProcessError, OSError, KeyError) as error:
        print(f"Seed do deploy interrompido: {error}", file=sys.stderr)
        sys.exit(1)
