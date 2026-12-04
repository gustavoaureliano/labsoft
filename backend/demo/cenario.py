"""Cenário de negócio: testa os serviços de Pagamentos e de Acesso direto pela API, sem o frontend.

Com os serviços no ar (ver backend/apps/README.md), dentro de backend/:

    uv run python demo/cenario.py            # pausa entre as cenas (para gravar)
    uv run python demo/cenario.py --auto     # roda tudo direto (teste de regressão)

Cada execução usa um aluno novo, então pode ser repetida sem limpar o banco.
Sai com código 1 na primeira verificação que falhar.
"""
import argparse
import json
import os
import sys
import time
from datetime import datetime, timedelta

import httpx

ACCESS = os.getenv("ACCESS_URL", "http://localhost:8001")
PAYMENT = os.getenv("PAYMENT_URL", "http://localhost:8004")
CONTENT = os.getenv("CONTENT_URL", "http://localhost:8006")
PSP = os.getenv("PSP_URL", "http://localhost:8007")
SERVICES = {"payment": PAYMENT, "access": ACCESS, "content": CONTENT, "psp": PSP}

# item_id = posição do curso no catálogo; 0 = plano completo. Valores em centavos.
PLANO, QUANTICA, MECANICA, BIOLOGIA, REDACAO, QUIMICA = 0, 1, 2, 3, 5, 6
PRECO = {PLANO: 4990, QUANTICA: 2990, BIOLOGIA: 2490, REDACAO: 3490, QUIMICA: 2790}

COLOR = sys.stdout.isatty() and "NO_COLOR" not in os.environ
http = httpx.Client(timeout=10)
pause_between_scenes = True
current_user: int | None = None


def paint(code: str, text: str) -> str:
    return f"\033[{code}m{text}\033[0m" if COLOR else text


def scene(title: str, goal: str) -> None:
    if pause_between_scenes:
        input(paint("2", "\n[Enter] próxima cena "))
        if COLOR:
            print("\033[2J\033[H", end="")
    print("\n" + paint("1;36", f"━━━ {title} ━━━"))
    print(paint("36", goal) + "\n")


def note(text: str) -> None:
    print(paint("33", f"  • {text}"))


def short(data) -> str:
    text = json.dumps(data, ensure_ascii=False)
    return text if len(text) <= 230 else text[:227] + "..."


def call(method: str, base: str, path: str, *, expect: int | tuple = (200, 201), show: bool = True,
         key: str | None = None, **kwargs):
    """HTTP call that prints request and response, and fails the scenario on an unexpected status."""
    name = next(n for n, url in SERVICES.items() if url == base)
    headers = {"Idempotency-Key": key} if key else {}
    if show:
        query = "?" + str(httpx.QueryParams(kwargs["params"])) if kwargs.get("params") else ""
        print(paint("1", f"→ {name:<12} {method} {path}{query}"))
        if key:
            print(paint("2", f"    Idempotency-Key: {key}"))
        if "json" in kwargs:
            print(paint("2", f"    {short(kwargs['json'])}"))
    r = http.request(method, base + path, headers=headers, **kwargs)
    data = r.json() if r.content else None
    allowed = (expect,) if isinstance(expect, int) else expect
    if show:
        print(paint("32" if r.status_code < 300 else "31", f"← {r.status_code}") + (f" {short(data)}" if data is not None else ""))
    if r.status_code not in allowed:
        fail(f"{name} {method} {path} respondeu {r.status_code}, esperado {allowed}: {data}")
    return data


def check(condition: bool, text: str) -> None:
    if not condition:
        fail(text)
    print(paint("32", f"  ✔ {text}"))


def fail(text: str) -> None:
    print(paint("1;31", f"  ✘ FALHOU: {text}"))
    sys.exit(1)


def wait_for(what: str, probe, timeout: float = 30):
    """Poll `probe` until it returns something truthy (the system is eventually consistent)."""
    print(paint("2", f"    aguardando {what}..."), end="", flush=True)
    start = time.time()
    while time.time() - start < timeout:
        result = probe()
        if result:
            print(paint("2", f" ok em {time.time() - start:.1f} s"))
            return result
        time.sleep(0.5)
    print()
    fail(f"tempo esgotado aguardando {what}")


def wake(name: str, url: str, timeout: float = 120) -> None:
    """Wait for the health check: a sleeping hosted service (Render free plan) takes about a minute."""
    start = time.time()
    while True:
        try:
            if http.get(f"{url}/api/health").status_code == 200:
                return
        except httpx.HTTPError:
            pass
        if time.time() - start > timeout:
            fail(f"serviço '{name}' não responde em {url}. Suba os serviços antes (backend/apps/README.md).")
        time.sleep(2)


def buy(user: int, item: int, method: str, key: str, plan: str = "one_time", **kwargs) -> dict:
    body = {"user_id": user, "item_id": item, "amount": PRECO[item], "method": method, "plan": plan}
    return call("POST", PAYMENT, "/api/checkout", key=key, json=body, **kwargs)


def final_status(checkout_id: str) -> str:
    def probe():
        view = call("GET", PAYMENT, f"/api/checkout/{checkout_id}", show=False)
        return view if view["status"] != "processing" else None

    view = wait_for("o resultado do checkout", probe)
    call("GET", PAYMENT, f"/api/checkout/{checkout_id}")
    return view["status"]


def charge_of(payment_id: int) -> list[dict]:
    """Charges the PSP holds for one payment (what actually would have hit the customer)."""
    charges = call("GET", PSP, "/admin/charges", show=False)
    return [c for c in charges if c["idempotency_key"] == f"payment-{payment_id}" and c["reference"] == str(payment_id)]


def access(user: int, item: int, content_type: str = "video") -> str:
    params = {"user_id": user, "item_id": item, "content_type": content_type}
    return call("GET", ACCESS, "/api/access", params=params)["access"]


def subscription(user: int, item: int) -> dict:
    items = call("GET", ACCESS, f"/api/subscriptions/{user}", show=False)["items"]
    return next(i for i in items if i["item_id"] == item)


def watch(user: int, lesson: str, expect: int) -> None:
    call("GET", CONTENT, f"/api/learning/lessons/{lesson}/playback", params={"user_id": user}, expect=expect)


def read_summary(user: int, expect: int) -> None:
    call("GET", CONTENT, "/api/documents/resumo-celula", params={"user_id": user}, expect=expect)


def run_billing(user: int, as_of: datetime) -> list[dict]:
    result = call("POST", ACCESS, "/api/billing/run", params={"as_of": as_of.isoformat()})
    return [c for c in result["charged"] if c["user_id"] == user]


def cleanup() -> None:
    """Even if interrupted, leave no broken PSP and no plan that the next run's billing would charge."""
    try:
        http.post(f"{PSP}/admin/reset-controls")
        if current_user is not None:
            http.delete(f"{ACCESS}/api/subscriptions/{current_user}/{PLANO}")
    except httpx.HTTPError:
        pass


def main() -> None:
    global current_user
    user = current_user = int(time.time()) % 10_000_000
    key = f"ana-{user}"

    print(paint("1;36", "\nAprovaAí — serviços de Pagamentos e de Acesso"))
    print(f"Personagem: Ana, aluna nova (user_id = {user}). Nenhum pagamento real: o PSP é um mock.\n")
    for name, url in SERVICES.items():
        wake(name, url)
        print(paint("32", f"  ✔ {name:<12} no ar em {url}"))
    call("POST", PSP, "/admin/reset-controls", show=False)

    scene("Cena 1 · Sem direito, sem conteúdo (F15)",
          "Ana ainda não comprou nada. O serviço de conteúdo pergunta ao de acesso antes de entregar a aula.")
    check(access(user, QUANTICA) == "denied", "o serviço de Acesso nega Física Quântica")
    watch(user, "demo-quantica-introducao", expect=403)
    check(True, "a aula não é entregue (403)")

    scene("Cena 2 · Curso gratuito (F11)", "Matrícula gratuita não passa por pagamento. O plano completo não pode ser obtido por aqui.")
    for _ in range(2):
        call("POST", ACCESS, "/api/subscriptions", json={"user_id": user, "item_id": MECANICA})
    check(len(call("GET", ACCESS, f"/api/subscriptions/{user}", show=False)["items"]) == 1,
          "matricular duas vezes gera uma única matrícula")
    watch(user, "demo-mecanica-leis-newton", expect=200)
    call("POST", ACCESS, "/api/subscriptions", json={"user_id": user, "item_id": PLANO}, expect=400)
    check(True, "o plano pago não é liberado pela rota gratuita")

    scene("Cena 3 · Compra de curso com PIX (F12)",
          "Checkout cria o pagamento, o PSP responde 'pending' e confirma depois por webhook. Só então o acesso é liberado.")
    k_quantica = f"{key}-quantica"
    first = buy(user, QUANTICA, "pix", k_quantica)
    check(first["status"] == "processing", "o checkout responde na hora, ainda 'processing'")
    payment = call("GET", PAYMENT, f"/api/payments/{first['payment_id']}")
    check(payment["status"] == "pending" and payment["psp_charge_id"], "pagamento 'pending', já com cobrança no PSP")
    check(access(user, QUANTICA) == "denied", "sem confirmação, sem acesso")
    check(final_status(first["checkout_id"]) == "ok", "checkout concluído")
    check(access(user, QUANTICA) == "allowed", "acesso liberado")
    watch(user, "demo-quantica-introducao", expect=200)
    wait_for("o webhook duplicado", lambda: len(charge_of(first["payment_id"])[0]["webhooks"]) >= 2, 10)
    note(f"webhooks enviados pelo PSP: {short(charge_of(first['payment_id'])[0]['webhooks'])}")
    check(True, "o webhook chegou duas vezes e o acesso foi concedido uma só")

    scene("Cena 4 · Duplo clique e recompra: ninguém paga duas vezes (F12)",
          "A mesma Idempotency-Key devolve o mesmo checkout. Chave reaproveitada com outros dados é recusada.")
    again = buy(user, QUANTICA, "pix", k_quantica)
    check(again["checkout_id"] == first["checkout_id"] and again["payment_id"] == first["payment_id"],
          "retentativa devolve o mesmo checkout e o mesmo pagamento")
    check(len(charge_of(first["payment_id"])) == 1, "o PSP tem exatamente 1 cobrança para essa compra")
    buy(user, QUANTICA, "credito", k_quantica, expect=409)
    check(True, "mesma chave com corpo diferente: 409")
    buy(user, QUANTICA, "pix", f"{key}-quantica-2", expect=409)
    check(True, "curso já adquirido não pode ser comprado de novo: 409")

    scene("Cena 5 · Cartão recusado (F12)", "O PSP vai recusar a próxima cobrança. Ana tenta comprar Biologia Celular.")
    call("POST", PSP, "/admin/fail-next", json={"count": 1})
    refused = buy(user, BIOLOGIA, "credito", f"{key}-biologia")
    check(final_status(refused["checkout_id"]) == "payment_failed", "checkout termina em 'payment_failed'")
    check(access(user, BIOLOGIA, "resumo") == "denied", "pagamento recusado não libera acesso")
    read_summary(user, expect=403)

    scene("Cena 6 · O webhook se perde", "O PSP aprova, mas o aviso nunca chega. A reconciliação consulta o PSP e conclui a compra.")
    call("POST", PSP, "/admin/drop-webhooks", json={"count": 1})
    lost = buy(user, QUIMICA, "boleto", f"{key}-quimica")
    check(final_status(lost["checkout_id"]) == "ok", "compra concluída mesmo sem webhook")
    hooks = charge_of(lost["payment_id"])[0]["webhooks"]
    note(f"registro do PSP: {short(hooks)}")
    check(all("HTTP" not in h["result"] for h in hooks), "nenhum webhook foi entregue: quem resolveu foi a reconciliação")

    scene("Cena 7 · O PSP sai do ar", "A compra fica registrada como pendente e é enviada quando o PSP volta, sem cobrar em dobro.")
    call("POST", PSP, "/admin/outage", json={"on": True})
    down = buy(user, REDACAO, "pix", f"{key}-redacao")
    payment = call("GET", PAYMENT, f"/api/payments/{down['payment_id']}")
    check(down["status"] == "processing" and payment["psp_charge_id"] is None,
          "pedido salvo, ainda sem cobrança no PSP")
    note("o PSP volta ao ar")
    call("POST", PSP, "/admin/outage", json={"on": False})
    check(final_status(down["checkout_id"]) == "ok", "a reconciliação reenviou e a compra foi concluída")
    check(len(charge_of(down["payment_id"])) == 1, "uma única cobrança no PSP")

    scene("Cena 8 · Assinatura do plano completo (F13)", "R$ 49,90 por mês liberam todo o catálogo, inclusive o resumo de Biologia.")
    plan = buy(user, PLANO, "credito", f"{key}-plano", plan="monthly")
    check(final_status(plan["checkout_id"]) == "ok", "assinatura ativa")
    read_summary(user, expect=200)
    mine = call("GET", ACCESS, f"/api/subscriptions/{user}")
    check(PLANO in mine["item_ids"], "o plano aparece nos acessos da aluna (F15)")
    first_due = datetime.fromisoformat(subscription(user, PLANO)["next_billing_at"])
    note(f"próxima cobrança: {first_due:%d/%m/%Y}")

    scene("Cena 9 · Renovação mensal (F13)",
          "Simulamos a data do vencimento. Rodar a cobrança duas vezes não cria duas cobranças.")
    tomorrow_of = lambda due: due + timedelta(days=1)
    a = run_billing(user, tomorrow_of(first_due))
    b = run_billing(user, tomorrow_of(first_due))
    check(len(a) == 1 and len(b) == 1 and a[0]["payment_id"] == b[0]["payment_id"],
          "as duas execuções apontam para o mesmo pagamento")
    second_due = wait_for("a renovação ser aplicada", lambda: (
        d := datetime.fromisoformat(subscription(user, PLANO)["next_billing_at"])) > first_due and d)
    check(second_due - first_due == timedelta(days=30), f"vencimento avançou 30 dias: {second_due:%d/%m/%Y}")

    scene("Cena 10 · Renovação recusada e nova tentativa (F13, F15)",
          "A assinatura fica 'past_due' e o plano para de liberar conteúdo. As compras individuais continuam.")
    call("POST", PSP, "/admin/fail-next", json={"count": 1})
    refused_renewal = run_billing(user, tomorrow_of(second_due))
    wait_for("a recusa ser aplicada", lambda: subscription(user, PLANO)["status"] == "past_due")
    check(access(user, BIOLOGIA, "resumo") == "denied", "plano em atraso não libera conteúdo")
    check(access(user, QUANTICA) == "allowed", "curso comprado à parte continua liberado")
    note("nova execução da cobrança: nova tentativa para o mesmo ciclo")
    retry = run_billing(user, tomorrow_of(second_due))
    check(retry[0]["payment_id"] != refused_renewal[0]["payment_id"], "a retentativa é uma cobrança nova")
    wait_for("a assinatura reativar", lambda: subscription(user, PLANO)["status"] == "active")
    check(access(user, BIOLOGIA, "resumo") == "allowed", "acesso restaurado")

    scene("Cena 11 · Cancelamento (F14)", "Cancelar encerra o acesso do plano e as cobranças futuras, sem afetar compras individuais.")
    third_due = datetime.fromisoformat(subscription(user, PLANO)["next_billing_at"])
    call("DELETE", ACCESS, f"/api/subscriptions/{user}/{PLANO}", expect=204)
    check(access(user, BIOLOGIA, "resumo") == "denied", "o plano não libera mais conteúdo")
    check(access(user, QUANTICA) == "allowed", "a compra individual permanece")
    check(run_billing(user, tomorrow_of(third_due)) == [], "nenhuma nova cobrança após o cancelamento")
    call("GET", ACCESS, f"/api/subscriptions/{user}")

    print(paint("1;32", "\n✔ Cenário completo: todas as verificações passaram."))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--auto", action="store_true", help="não pausar entre as cenas")
    pause_between_scenes = not parser.parse_args().auto
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    finally:
        cleanup()
