import re

import pytest
from tests.conftest import PASSWORD

GOOD = {
    "name": "Asha", "email": "Asha@Example.com", "password": PASSWORD,
    "acceptTerms": True, "healthConsent": True,
}


def _login(client, email="asha@example.com", password=PASSWORD, portal="patient"):
    return client.post("/api/auth/login", json={"email": email, "password": password, "portal": portal})


def test_health_is_public(client):
    assert client.get("/health").json()["status"] == "ok"


@pytest.mark.parametrize(
    "path", ["/api/state", "/api/auth/me", "/api/medicines/search?q=as", "/api/admin/users", "/api/account/export"]
)
def test_everything_else_needs_a_login(client, path):
    response = client.get(path)
    assert response.status_code == 401
    assert response.json()["code"] == "not_logged_in"
    assert response.json()["request_id"] == response.headers["x-request-id"]


def test_register_logs_in_and_creates_a_profile(client):
    response = client.post("/api/auth/register", json={**GOOD, "dob": "1988-04-12", "allergies": ["Penicillin"]})
    assert response.status_code == 201
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    state = client.get("/api/state").json()
    assert state["user"]["email"] == "asha@example.com"
    assert state["profiles"][0]["allergies"] == ["Penicillin"]
    assert state["consents"]["aiExplanation"]["granted"] is False


@pytest.mark.parametrize(
    ("change", "words"),
    [
        ({"password": "short1"}, "10 characters"),
        ({"password": "onlyletterslong"}, "number"),
        ({"email": "nope"}, "valid email"),
        ({"name": "   "}, "name"),
        ({"healthConsent": False}, "consent"),
        ({"dob": "2999-01-01"}, "date of birth"),
    ],
)
def test_register_rejects_bad_input_with_a_readable_message(client, change, words):
    response = client.post("/api/auth/register", json={**GOOD, **change})
    assert response.status_code == 422
    assert words in response.json()["message"]


def test_same_email_twice_is_refused(client):
    client.post("/api/auth/register", json=GOOD)
    assert client.post("/api/auth/register", json={**GOOD, "email": "ASHA@example.com"}).status_code == 409


def test_wrong_password_and_unknown_email_look_the_same(client, person):
    person("Asha")
    wrong = _login(client, password="wrong-password-1")
    missing = _login(client, email="nobody@example.com")
    assert wrong.status_code == missing.status_code == 401
    assert wrong.json()["message"] == missing.json()["message"]


def test_login_is_blocked_after_five_wrong_passwords(client, person):
    person("Asha")
    for _ in range(5):
        assert _login(client, password="wrong-password-1").status_code == 401
    assert _login(client).status_code == 429  # even with the right password
    person("Ravi")
    assert _login(client, "ravi@example.com").status_code == 200  # others are not affected


def test_logout_ends_the_session_on_the_server(client):
    client.post("/api/auth/register", json=GOOD)
    token = client.cookies["medisense_session"]
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set("medisense_session", token)  # a stolen copy must not work either
    assert client.get("/api/state").status_code == 401


def test_patient_cannot_use_the_staff_portal(client, person):
    person("Asha")
    assert _login(client, portal="admin").status_code == 403
    assert client.get("/api/auth/me").status_code == 401


def test_password_change_logs_out_other_devices(new_client, person):
    asha = person("Asha")
    phone = new_client()
    assert _login(phone).status_code == 200
    change = {"currentPassword": PASSWORD, "newPassword": "another-pass-2"}
    assert asha.http.post("/api/auth/password", json={**change, "currentPassword": "x"}).status_code == 403
    assert asha.http.post("/api/auth/password", json=change).status_code == 204
    assert asha.http.get("/api/state").status_code == 200
    assert phone.get("/api/state").status_code == 401


def test_password_reset_works_once(client, person, caplog):
    asha = person("Asha")
    assert client.post("/api/auth/forgot", json={"email": "nobody@example.com"}).status_code == 202
    assert "token=" not in caplog.text
    assert client.post("/api/auth/forgot", json={"email": asha.email}).status_code == 202
    token = re.search(r"token=(\S+)", caplog.text).group(1)
    body = {"token": token, "password": "brand-new-pass-3"}
    assert client.post("/api/auth/reset", json=body).status_code == 204
    assert client.post("/api/auth/reset", json=body).status_code == 400
    assert asha.http.get("/api/state").status_code == 401
    assert _login(client, password="brand-new-pass-3").status_code == 200


def test_writes_from_another_website_are_refused(person):
    asha = person("Asha")
    body = {"plan": "free"}
    assert asha.http.put("/api/plan", json=body, headers={"Origin": "https://evil.example"}).status_code == 403
    assert asha.http.put("/api/plan", json=body, headers={"Origin": "null"}).status_code == 403
    assert asha.http.put("/api/plan", json=body, headers={"Origin": "http://localhost:3000"}).status_code == 204
