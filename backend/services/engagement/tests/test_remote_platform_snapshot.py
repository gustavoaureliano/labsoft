"""Admin dashboard snapshot read from identity and catalog (F43, integrated mode)."""

import httpx

from app import remote
from app.remote import RemoteIntegrations


def test_platform_snapshot_combines_identity_stats_and_catalog_total(monkeypatch):
    monkeypatch.setenv("IDENTITY_URL", "http://identity")
    monkeypatch.setenv("CATALOG_URL", "http://catalog")
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((str(request.url), request.headers["authorization"]))
        if request.url.host == "identity":
            return httpx.Response(200, json={
                "total_users": 4, "total_students": 2, "total_teachers": 1, "total_admins": 1,
                "access_series": [{"label": "Semana 1", "count": 3}],
            })
        return httpx.Response(200, json={"items": [], "pagination": {"page": 1, "size": 1, "total": 7, "pages": 7}})

    real_client = httpx.Client
    monkeypatch.setattr(remote.httpx, "Client",
                        lambda **kwargs: real_client(transport=httpx.MockTransport(handler)))
    integrations = RemoteIntegrations.__new__(RemoteIntegrations)
    integrations.access = "token"

    snapshot = integrations.platform_snapshot("monthly")

    assert snapshot["total_users"] == 4 and snapshot["total_teachers"] == 1
    assert snapshot["total_courses"] == 7
    assert snapshot["access_series"] == [{"label": "Semana 1", "count": 3}]
    assert seen[0] == ("http://identity/api/v1/admin/platform-stats?period=monthly", "Bearer token")
    assert seen[1][0] == "http://catalog/api/courses?size=1"
