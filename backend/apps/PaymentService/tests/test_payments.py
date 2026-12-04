import os
from datetime import datetime
from decimal import Decimal
from uuid import uuid4

os.environ.setdefault("DATABASE_URL", "sqlite://")

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from app import db as database, main


@pytest.fixture
def api(tmp_path, monkeypatch):
    engine=create_engine(f"sqlite:///{tmp_path/'payment.db'}",connect_args={"check_same_thread":False})
    engine=engine.execution_options(schema_translate_map={"payment":None})
    database.Base.metadata.create_all(engine)
    monkeypatch.setattr(database,"engine",engine)
    monkeypatch.setattr(main,"engine",engine)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "shared-internal-test-secret")
    monkeypatch.setattr(main,"PSP_URL","http://psp")
    monkeypatch.setattr(main,"SUBSCRIPTION_URL","http://subscription")
    notifications=[]

    def post(url,**kwargs):
        if url.startswith('http://psp'):
            assert kwargs['headers']['Idempotency-Key'].startswith('payment-')
            return httpx.Response(201,json={'id':'ch_test'},request=httpx.Request('POST',url))
        assert kwargs['headers']['X-Service-Token']==os.environ['INTERNAL_SERVICE_TOKEN']
        notifications.append(kwargs['json'])
        return httpx.Response(200,json={'status':'applied'},request=httpx.Request('POST',url))

    monkeypatch.setattr(main.httpx,'post',post)
    def session():
        with Session(engine) as db:yield db
    main.app.dependency_overrides[database.get_session]=session
    try:
        with TestClient(main.app) as client:
            yield client, engine, notifications
    finally:
        main.app.dependency_overrides.clear()
        engine.dispose()


def payload(plan='one_time',kind='initial',amount=1250):
    return {'user_id':str(uuid4()),'course_id':str(uuid4()) if plan=='one_time' else None,
            'amount':amount,'method':'pix','kind':kind,'plan':plan}


def token():
    return {'X-Service-Token':os.environ['INTERNAL_SERVICE_TOKEN'],'Idempotency-Key':'checkout-test-123'}


def test_payment_requires_internal_service_credential(api):
    client, engine, _=api
    body=payload()
    for headers in ({'Idempotency-Key':'checkout-test-123'},
                    {'X-Service-Token':'wrong','Idempotency-Key':'checkout-test-123'}):
        assert client.post('/api/payments',json=body,headers=headers).status_code==403
    with Session(engine) as db:assert list(db.scalars(select(main.Payment)))==[]
    assert client.get('/api/payments/1').status_code==403
    for path in ['/api/payments/reconcile','/api/payouts/run']:
        assert client.post(path).status_code in (404,405)


def test_idempotent_payment_and_authenticated_webhook(api):
    client, engine, notifications=api
    body=payload()
    first=client.post('/api/payments',json=body,headers=token())
    assert first.status_code==201,first.text
    payment_id=first.json()['id']
    assert first.json()['user_id']==body['user_id'] and first.json()['course_id']==body['course_id']
    replay=client.post('/api/payments',json=body,headers=token())
    assert replay.status_code==200 and replay.json()['id']==payment_id
    assert client.get(f'/api/payments/{payment_id}',headers=token()).json()['status']=='pending'
    webhook={'event_id':'evt_test','type':'charge.succeeded','charge_id':'ch_test'}
    assert client.post('/api/payments/webhooks/psp',json=webhook).status_code==403
    received=client.post('/api/payments/webhooks/psp',json=webhook,headers={'X-Webhook-Token':os.environ['INTERNAL_SERVICE_TOKEN']})
    assert received.status_code==200
    assert client.post('/api/payments/webhooks/psp',json=webhook,headers={'X-Webhook-Token':os.environ['INTERNAL_SERVICE_TOKEN']}).status_code==200
    assert len(notifications)==1 and notifications[0]['user_id']==body['user_id'] and notifications[0]['course_id']==body['course_id']
    assert client.get(f'/api/payments/{payment_id}',headers=token()).json()['status']=='paid'
    with Session(engine) as db:assert len(list(db.scalars(select(main.Payment))))==1


def test_different_request_same_key_is_rejected(api):
    client, _, _=api
    body=payload()
    client.post('/api/payments',json=body,headers=token()).raise_for_status()
    assert client.post('/api/payments',json={**body,'amount':1337},headers=token()).status_code==409


def test_subscription_renewal_checks_plan_and_course_scope(api):
    client, _, _=api
    body=payload(plan='monthly',kind='renewal',amount=4990)
    assert client.post('/api/payments',json=body,headers=token()).status_code==201
    assert client.post('/api/payments',json={**body,'course_id':str(uuid4())},headers=token()).status_code==422


def _payment(db, amount, settled_at, status="paid", *, plan="one_time", kind="initial"):
    key = str(uuid4())
    db.add(main.Payment(
        idempotency_key=key, request_hash=key, user_id=uuid4(), item_id=uuid4() if plan == "one_time" else None,
        amount=amount, method="pix", kind=kind, plan=plan,
        status=status, settled_at=settled_at, notified=True,
    ))


def test_closure_freezes_rate_and_paid_revenue_without_sending_transfers(api, monkeypatch):
    client, engine, notifications = api
    monkeypatch.setenv("TEACHER_SHARE", "0.70")
    with Session(engine) as db:
        _payment(db, 1001, datetime(2025, 1, 1))
        _payment(db, 74, datetime(2025, 1, 31, 23, 59))
        _payment(db, 9999, datetime(2025, 1, 14), status="failed")
        _payment(db, 10000, datetime(2025, 2, 1))
        db.commit()

    path = "/api/internal/payout-closures/2025-01"
    assert client.post(path).status_code == 403
    january = client.post(path, headers=token())
    assert january.status_code == 200, january.text
    frozen = january.json()
    assert Decimal(frozen["teacher_share"]) == Decimal("0.70")
    assert frozen["revenue"] == 1075 and frozen["teacher_pool"] == 752

    monkeypatch.setenv("TEACHER_SHARE", "0.6255")
    with Session(engine) as db:
        _payment(db, 5000, datetime(2025, 1, 20))
        db.commit()
    assert client.post(path, headers=token()).json() == frozen
    february = client.post("/api/internal/payout-closures/2025-02", headers=token()).json()
    assert Decimal(february["teacher_share"]) == Decimal("0.6255")
    assert february["revenue"] == 10000 and february["teacher_pool"] == 6255
    assert not notifications
    with Session(engine) as db:
        assert list(db.scalars(select(main.Payout))) == []


def test_closure_rejects_open_invalid_and_legacy_periods(api, monkeypatch):
    client, engine, _ = api
    monkeypatch.setattr(main, "utcnow", lambda: datetime(2025, 3, 10))
    assert client.post("/api/internal/payout-closures/2025-3", headers=token()).status_code == 400
    assert client.post("/api/internal/payout-closures/2025-03", headers=token()).status_code == 409
    with Session(engine) as db:
        db.add(main.Payout(period="2025-02", item_id=1, teacher_id=2,
                           seconds=10, amount=70, status="paid"))
        db.commit()
    assert client.post("/api/internal/payout-closures/2025-02", headers=token()).status_code == 409
    with Session(engine) as db:
        assert list(db.scalars(select(main.PayoutClosure))) == []


@pytest.fixture
def identity_roles(monkeypatch):
    monkeypatch.setenv("IDENTITY_URL", "http://identity")
    class IdentityClient:
        def __init__(self, **kwargs):
            assert kwargs["follow_redirects"] is False

        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def get(self, url, *, headers):
            assert url == "http://identity/api/v1/auth/me"
            request = httpx.Request("GET", url)
            role = headers["Authorization"].removeprefix("Bearer ")
            status = 200 if role in {"teacher", "student", "admin"} else 401
            return httpx.Response(status, json={"role": role}, request=request)

    monkeypatch.setattr(main.httpx, "Client", IdentityClient)


def test_admin_sales_counts_only_confirmed_payments_in_the_selected_period(api, identity_roles, monkeypatch):
    client, engine, _ = api
    monkeypatch.setattr(main, "utcnow", lambda: datetime(2026, 12, 4, 10))
    with Session(engine) as db:
        _payment(db, 2990, datetime(2026, 11, 6, 10))
        _payment(db, 2990, datetime(2026, 12, 3))
        _payment(db, 4990, datetime(2026, 12, 3), plan="monthly")
        _payment(db, 4990, datetime(2026, 12, 4), plan="monthly", kind="renewal")
        _payment(db, 2000, datetime(2026, 1, 1))
        _payment(db, 9000, datetime(2025, 12, 31, 23, 59))
        _payment(db, 9000, datetime(2026, 12, 5))
        _payment(db, 9000, datetime(2026, 12, 3), status="failed")
        _payment(db, 9000, None, status="pending")
        db.commit()

    path = "/api/admin/sales"
    assert client.get(path).status_code == 401
    for role in ("teacher", "student"):
        assert client.get(path, headers={"Authorization": f"Bearer {role}"}).status_code == 403

    client.cookies.set("aprovaai_access", "admin")
    monthly = client.get(path)
    assert monthly.headers["cache-control"] == "private, no-store"
    assert monthly.json() == {"revenue_cents": 15960, "course_purchases": 2, "new_subscriptions": 1}
    annual = client.get(path, params={"period": "annual"})
    assert annual.json() == {"revenue_cents": 17960, "course_purchases": 3, "new_subscriptions": 1}
    assert client.get(path, params={"period": "weekly"}).status_code == 422


def test_admin_sales_returns_zero_for_an_empty_period(api, identity_roles):
    client, _, _ = api
    response = client.get("/api/admin/sales", headers={"Authorization": "Bearer admin"})
    assert response.status_code == 200
    assert response.json() == {"revenue_cents": 0, "course_purchases": 0, "new_subscriptions": 0}


def test_only_authenticated_teachers_can_see_rate_history(api, identity_roles, monkeypatch):
    client, engine, _ = api
    monkeypatch.setenv("TEACHER_SHARE", "0.80")
    with Session(engine) as db:
        db.add(main.PayoutClosure(period="2025-01", teacher_share=Decimal("0.70"),
                                   revenue=10000, teacher_pool=7000))
        db.commit()

    path = "/api/teacher/payout-policy"
    assert client.get(path).status_code == 401
    assert client.get(path, headers={"Authorization": "Bearer expired"}).status_code == 401
    assert client.get(path, headers={"Authorization": "Bearer student"}).status_code == 403
    assert client.get(path, headers={"Authorization": "Bearer admin"}).status_code == 403

    client.cookies.set("aprovaai_access", "teacher")
    response = client.get(path)
    assert response.status_code == 200, response.text
    assert response.headers["Cache-Control"] == "private, no-store"
    result = response.json()
    assert set(result) == {"teacher_share", "history"}
    assert Decimal(result["teacher_share"]) == Decimal("0.80")
    assert result["history"] == [{"period": "2025-01", "teacher_share": "0.700000"}]


def test_payout_calculation_reuses_closed_rate_and_splits_by_time(api, monkeypatch):
    _, engine, _ = api
    monkeypatch.setenv("TEACHER_SHARE", "0.90")
    with Session(engine) as db:
        db.add(main.PayoutClosure(period="2025-01", teacher_share=Decimal("0.70"),
                                  revenue=10000, teacher_pool=7000))
        db.commit()

    def get(url, **kwargs):
        if url.endswith("/api/usage/summary"):
            data = {"items": [{"item_id": 2, "seconds": 100}, {"item_id": 4, "seconds": 300}]}
        else:
            assert url.endswith("/api/items/owners")
            data = {"2": 1, "4": 3}
        return httpx.Response(200, json=data, request=httpx.Request("GET", url))

    monkeypatch.setattr(main.httpx, "get", get)
    monkeypatch.setattr(main, "_settle_payouts", lambda *_: None)
    with Session(engine) as db:
        result = main.run_payouts("2025-01", db)
    assert result["teacher_share"] == Decimal("0.70")
    assert {row["teacher_id"]: row["amount"] for row in result["payouts"]} == {1: 1750, 3: 5250}
