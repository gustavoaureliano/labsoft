import os
from uuid import uuid4

os.environ.setdefault("DATABASE_URL", "sqlite://")

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app import auth, db as database, main


@pytest.fixture
def api(monkeypatch, tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path/'checkout.db'}", connect_args={"check_same_thread": False})
    engine = engine.execution_options(schema_translate_map={"checkout": None})
    database.Base.metadata.create_all(engine)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setenv("IDENTITY_URL", "http://identity")
    monkeypatch.setenv("CATALOG_URL", "http://catalog")
    monkeypatch.setenv("LEARNING_URL", "http://learning")
    monkeypatch.setenv("CHECKOUT_INFRASTRUCTURE_BRL_PER_HOUR", str(main.DEFAULT_HOURLY_RATE))
    monkeypatch.setenv("FRONTEND_ORIGIN", "http://testserver")
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "checkout-to-payment")
    monkeypatch.setattr(main, "PAYMENT_URL", "http://payment")
    monkeypatch.setattr(main, "SUBSCRIPTION_URL", "http://subscription")
    users = {"alice": str(uuid4()), "bob": str(uuid4())}
    course_id = str(uuid4())
    state = {"price": "12.50", "status": "published", "access_type": "paid", "calls": [],
             "durations": [5400, 5400, None], "payment_status": "paid",
             "subscriptions":{"user_id":users["alice"],"items":[],"complete_plan":None}}
    original = httpx.Client

    def handler(req):
        assert "cookie" not in req.headers
        who = req.headers.get("authorization", "").removeprefix("Bearer ")
        if req.url.host == "identity":
            if who not in users: return httpx.Response(401)
            return httpx.Response(200, json={"id": users[who], "role": "student"})
        if req.url.host == "catalog" and str(course_id) in req.url.path:
            if state.get("unavailable"): return httpx.Response(503)
            return httpx.Response(200, json={"id": course_id, "title": "Curso de teste", "status": state["status"],
                                              "access_type": state["access_type"], "price": state["price"]})
        if req.url.host == "learning" and course_id in req.url.path:
            return httpx.Response(200, json={
                "course_id": course_id,
                "items": [{"duration_seconds": value} for value in state["durations"]],
            })
        return httpx.Response(404)

    monkeypatch.setattr(auth.httpx, "Client", lambda **kw: original(transport=httpx.MockTransport(handler), **kw))

    def payment(method, url, **kwargs):
        state["calls"].append((method, kwargs))
        assert kwargs["headers"]["X-Service-Token"] == "checkout-to-payment"
        if method == "POST":
            state["payment"] = kwargs["json"]
            return httpx.Response(201, json={"id": 42}, request=httpx.Request("POST", url))
        return httpx.Response(200, json={"id": 42, "status": state["payment_status"], **state["payment"]},
                              request=httpx.Request("GET", url))

    def get(url, **kwargs):
        if url.startswith("http://subscription"):
            assert kwargs["headers"]["Authorization"] == "Bearer alice"
            return httpx.Response(200, json=state["subscriptions"],request=httpx.Request('GET',url))
        return payment("GET", url, **kwargs)

    monkeypatch.setattr(main.httpx, "post", lambda url, **kwargs: payment("POST", url, **kwargs))
    monkeypatch.setattr(main.httpx, "get", get)

    def session():
        with Session(engine) as db: yield db
    main.app.dependency_overrides[database.get_session] = session
    try:
        with TestClient(main.app) as client:
            client.headers["Authorization"] = "Bearer alice"
            yield client, engine, course_id, state, users
    finally:
        main.app.dependency_overrides.clear()
        engine.dispose()


def test_quote_is_trusted_and_plan_price_is_authoritative(api):
    client, _, course_id, _, _ = api
    individual = client.get("/api/checkout/quote", params={"course_id": course_id})
    assert individual.json()["amount_cents"] == 1250
    assert individual.headers["cache-control"] == "private, no-store"
    assert client.get("/api/checkout/quote", params={"plan":"monthly"}).json()["amount_cents"] == 4990
    assert client.get("/api/checkout/quote", params={"plan":"monthly","course_id":course_id}).status_code == 422
    del client.headers['Authorization']
    assert client.get('/api/checkout/quote',params={'plan':'monthly'}).json()['amount_cents']==4990
    assert client.get('/api/checkout/quote',params={'course_id':course_id}).json()['amount_cents']==1250
    assert client.post("/api/checkout",headers={"Idempotency-Key":"attempt-123"},json={"course_id":course_id,"amount":1}).status_code == 422


@pytest.mark.parametrize("field,value,status", [("status","draft",409),("access_type","free",409),
    ("price","NaN",503),("price","12.345",503),("price","0.00",503)])
def test_invalid_catalog_state_never_creates_checkout(api, field, value, status):
    client, engine, course_id, state, _ = api
    state[field] = value
    r = client.post("/api/checkout",headers={"Idempotency-Key":"attempt-123"},json={"course_id":course_id})
    assert r.status_code == status
    with Session(engine) as db: assert list(db.scalars(select(main.Checkout))) == []


def test_idempotent_request_does_not_charge_twice_and_is_private(api):
    client, engine, course_id, state, users = api
    headers={"Idempotency-Key":"attempt-123456"}
    body={"course_id":course_id,"method":"pix"}
    first=client.post("/api/checkout",headers=headers,json=body)
    assert first.status_code==200, first.text
    first_id=first.json()["checkout_id"]
    second=client.post("/api/checkout",headers=headers,json=body)
    assert second.json()["checkout_id"]==first_id
    assert len([call for call in state["calls"] if call[0]=="POST"])==1
    assert client.get(f"/api/checkout/{first_id}").status_code==200
    client.headers["Authorization"]="Bearer bob"
    assert client.get(f"/api/checkout/{first_id}").status_code==404
    assert client.post("/api/checkout",headers=headers,json=body).status_code==409


def test_price_snapshot_is_persisted_without_user_supplied_amount(api):
    client, engine, course_id, state, users=api
    client.post("/api/checkout", headers={"Idempotency-Key":"attempt-123"},json={"course_id":course_id})
    with Session(engine) as db:
        record=db.scalar(select(main.Checkout))
        assert record.amount==1250 and str(record.user_id)==users["alice"] and str(record.item_id)==course_id
    assert state['calls'][0][1]['json']['amount']==1250


def test_new_attempt_cannot_buy_existing_course_but_original_key_can_retry(api):
    client, engine, course_id, state, users=api
    body={'course_id':course_id}
    original=client.post('/api/checkout',headers={'Idempotency-Key':'original-123'},json=body)
    assert original.status_code==200
    state['subscriptions']['items']=[{'course_id':course_id,'status':'active','price':1250}]
    duplicate = client.post('/api/checkout', headers={'Idempotency-Key':'new-attempt-123'}, json=body)
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "Você já possui acesso por esta compra ou matrícula"
    assert client.post('/api/checkout',headers={'Idempotency-Key':'original-123'},json=body).json()['status']=='ok'
    with Session(engine) as db:assert len(list(db.scalars(select(main.Checkout))))==1


def test_expired_plan_does_not_start_another_initial_payment(api):
    client, _, _, state, _ = api
    state["subscriptions"]["complete_plan"] = {"status": "expired", "price": 4990}

    response = client.post("/api/checkout", headers={"Idempotency-Key": "expired-plan"}, json={"plan": "monthly"})

    assert response.status_code == 409
    assert state["calls"] == []


def test_cookie_write_requires_allowed_origin(api):
    client, engine, course_id, state, users=api
    del client.headers['Authorization']
    client.cookies.set('aprovaai_access','alice',path='/api')
    assert client.post('/api/checkout',headers={'Idempotency-Key':'attempt-123'},json={'course_id':course_id}).status_code==403
    assert client.post('/api/checkout',headers={'Idempotency-Key':'attempt-123','Origin':'http://testserver'},json={'course_id':course_id}).status_code==200


def test_dependency_outage_fails_before_persisting(api):
    client, engine, course_id, state, _=api
    state['unavailable']=True
    assert client.post('/api/checkout',headers={'Idempotency-Key':'attempt-123'},json={'course_id':course_id}).status_code==503
    with Session(engine) as db: assert list(db.scalars(select(main.Checkout)))==[]


def test_receipt_keeps_pricing_when_course_changes_and_access_is_inactive(api, monkeypatch):
    client, _, course_id, state, _ = api
    state["price"] = "29.90"
    quote = client.get("/api/checkout/quote", params={"course_id": course_id}).json()
    assert quote["duration_seconds"] == "10800"
    assert (quote["content_cents"], quote["infrastructure_cents"], quote["amount_cents"]) == (2644, 346, 2990)

    body = {"course_id": course_id, "quote_version": quote["quote_version"]}
    headers = {"Idempotency-Key": "priced-attempt"}
    first = client.post("/api/checkout", headers=headers, json=body)
    assert first.status_code == 200
    # Payment is confirmed independently of the active enrollment used for playback.
    assert first.json()["status"] == "processing"
    state["price"] = "40.00"
    state["durations"] = [3600]
    monkeypatch.setenv("CHECKOUT_INFRASTRUCTURE_BRL_PER_HOUR", "2.00")
    state["unavailable"] = True
    retry = client.post("/api/checkout", headers=headers, json=body)
    assert retry.json()["checkout_id"] == first.json()["checkout_id"]
    assert len([call for call in state["calls"] if call[0] == "POST"]) == 1

    receipt, = client.get("/api/checkout/receipts").json()
    assert receipt["checkout_id"] == first.json()["checkout_id"]
    detail_path = f"/api/checkout/receipts/{receipt['checkout_id']}"
    assert client.get(detail_path).json() == receipt
    for field in ("course_title", "duration_seconds", "hourly_rate_brl", "content_cents", "infrastructure_cents", "amount_cents"):
        assert receipt[field] == quote[field]
    client.headers["Authorization"] = "Bearer bob"
    assert client.get("/api/checkout/receipts").json() == []
    assert client.get(detail_path).status_code == 404


def test_receipt_detail_does_not_check_unrelated_payments(api, monkeypatch):
    client, engine, course_id, _, _ = api
    first = client.post("/api/checkout", headers={"Idempotency-Key": "paid-attempt"},
                        json={"course_id": course_id}).json()
    with Session(engine) as db:
        purchase = db.get(main.Checkout, first["checkout_id"])
        db.add(main.Checkout(id="another-purchase", idempotency_key="another-attempt",
                             request_hash="hash", user_id=purchase.user_id, item_id=purchase.item_id,
                             amount=purchase.amount, method="pix", plan="one_time", payment_id=43))
        db.commit()
    monkeypatch.setattr(main.httpx, "get", lambda url, **kwargs: httpx.Response(503, request=httpx.Request("GET", url)))

    assert client.get("/api/checkout/receipts").status_code == 503
    receipt = client.get(f"/api/checkout/receipts/{first['checkout_id']}")
    assert receipt.status_code == 200
    assert receipt.json()["amount_cents"] == 1250


def test_monthly_receipt_remains_available_and_private_without_active_plan(api):
    client, _, _, state, _ = api
    response = client.post("/api/checkout", headers={"Idempotency-Key": "monthly-receipt"},
                           json={"plan": "monthly", "method": "pix"})
    assert response.status_code == 200
    receipt_path = f"/api/checkout/receipts/{response.json()['checkout_id']}"

    for status in ("expired", "cancelled"):
        state["subscriptions"]["complete_plan"] = {"status": status, "price": 4990}
        receipt, = client.get("/api/checkout/receipts").json()
        assert receipt["plan"] == "monthly"
        assert receipt["amount_cents"] == 4990
        assert receipt["method"] == "pix"
        assert "infrastructure_cents" not in receipt
        assert client.get(receipt_path).json() == receipt

    client.headers["Authorization"] = "Bearer bob"
    assert client.get("/api/checkout/receipts").json() == []
    assert client.get(receipt_path).status_code == 404


def test_stale_quote_does_not_create_purchase(api):
    client, engine, course_id, state, _ = api
    quote = client.get("/api/checkout/quote", params={"course_id": course_id}).json()
    state["durations"] = [1800]
    response = client.post("/api/checkout", headers={"Idempotency-Key": "stale-quote"},
                           json={"course_id": course_id, "quote_version": quote["quote_version"]})
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "quote_changed"
    assert state["calls"] == []
    with Session(engine) as db:
        assert db.scalar(select(main.Checkout)) is None


def test_infrastructure_cannot_exceed_course_price(api):
    client, _, course_id, state, _ = api
    state["price"] = "1.00"
    assert client.get("/api/checkout/quote", params={"course_id": course_id}).status_code == 409


@pytest.mark.parametrize("status", ["pending", "failed"])
@pytest.mark.parametrize("plan", ["one_time", "monthly"])
def test_receipts_exclude_payments_that_are_not_confirmed(api, status, plan):
    client, _, course_id, state, _ = api
    state["payment_status"] = status
    attempt = client.post("/api/checkout", headers={"Idempotency-Key": "not-confirmed"},
                          json={"plan": plan, "course_id": course_id if plan == "one_time" else None})
    assert attempt.status_code == 200
    assert client.get("/api/checkout/receipts").json() == []
    assert client.get(f"/api/checkout/receipts/{attempt.json()['checkout_id']}").status_code == 404


def test_receipts_keep_legacy_paid_purchase_without_inventing_breakdown(api):
    client, engine, course_id, state, _ = api
    client.post("/api/checkout", headers={"Idempotency-Key": "legacy-attempt"}, json={"course_id": course_id})
    with Session(engine) as db:
        checkout = db.scalar(select(main.Checkout))
        checkout.pricing = None
        checkout.payment_status = None
        db.commit()
    receipt, = client.get("/api/checkout/receipts").json()
    assert receipt["amount_cents"] == 1250
    assert "infrastructure_cents" not in receipt
