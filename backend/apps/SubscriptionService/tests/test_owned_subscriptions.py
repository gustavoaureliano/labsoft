from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, inspect
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from app import db as database
from app import main
from app.main import Subscription


def test_enrollment_counts_distinguish_active_and_new_and_require_owner(api, monkeypatch):
    path = f"/api/subscriptions/courses/{api.course_id}/enrollment-counts"
    cutoff = datetime(2026, 12, 1)
    monkeypatch.setattr(main, "utcnow", lambda: cutoff + timedelta(days=1))
    params = {"since": cutoff.replace(tzinfo=timezone.utc).isoformat()}
    assert api.client.get(path, params=params).status_code == 403

    teacher = {"Authorization": "Bearer teacher"}
    api.state["teacher_id"] = str(api.users["student-b"])
    assert api.client.get(path, params=params, headers=teacher).status_code == 403
    api.state["teacher_id"] = str(api.users["teacher"])
    assert api.client.get(path, params=params, headers=teacher).json() == {
        "active": 0, "new": 0, "first_recorded_at": None,
    }

    before = cutoff - timedelta(seconds=1)
    with Session(api.engine) as db:
        db.add_all([
            Subscription(user_id=api.users["student-a"], item_id=api.course_id, status="active"),
            Subscription(user_id=api.users["student-b"], item_id=api.course_id, status="cancelled", enrolled_at=cutoff),
            Subscription(user_id=uuid4(), item_id=api.course_id, status="active", enrolled_at=before),
        ])
        db.commit()
    result = api.client.get(path, params=params, headers=teacher).json()
    assert (result["active"], result["new"]) == (2, 1)
    assert datetime.fromisoformat(result["first_recorded_at"]) == before.replace(tzinfo=timezone.utc)


def test_owned_listing_and_cancellation(api):
    with Session(api.engine) as db:
        db.add_all([Subscription(user_id=uid, item_id=api.course_id) for uid in [api.users['student-a'],api.users['student-b']]])
        db.commit()
    response = api.client.get('/api/subscriptions/me')
    assert response.headers['cache-control'] == 'private, no-store'
    assert response.headers['vary'] == 'Cookie, Authorization'
    result = response.json()
    assert result == {'user_id': str(api.users['student-a']),
                      'items':[{'course_id':str(api.course_id),'status':'active','price':0}],
                      'complete_plan':None}
    assert api.client.delete(f'/api/subscriptions/me/{api.course_id}').status_code == 204
    assert api.client.delete(f'/api/subscriptions/me/{api.course_id}').status_code == 204
    with Session(api.engine) as db:
        assert db.get(Subscription,(api.users['student-a'],api.course_id)).status == 'cancelled'
        assert db.get(Subscription,(api.users['student-b'],api.course_id)).status == 'active'
    assert api.client.get(f"/api/subscriptions/{api.users['student-b']}").status_code == 404


def test_payment_events_require_service_credential_and_billing_is_not_public(api):
    event={'payment_id':1,'user_id':str(api.users['student-a']),'course_id':str(api.course_id),
           'amount':1250,'method':'pix','kind':'initial','plan':'one_time','status':'paid'}
    assert api.client.post('/api/subscriptions/events/payment',json=event).status_code == 403
    assert api.client.post('/api/billing/run').status_code == 403


def test_runtime_does_not_create_tables(tmp_path, monkeypatch):
    engine = create_engine(f'sqlite:///{tmp_path}/empty.sqlite')
    monkeypatch.setattr(database, 'engine', engine)
    with pytest.raises(OperationalError): database.init_db()
    assert inspect(engine).get_table_names() == []
    engine.dispose()
