import json

import pytest

RULE = {
    "drugA": "Plavix", "drugB": "famotidine", "severity": "moderate", "source": "Invented for this test",
    "mechanism": "A made-up reason, long enough.", "recommendation": "Ask the doctor about another.",
}


def test_patients_cannot_open_the_staff_console(person):
    asha = person()
    for path in ("overview", "users", "rules", "audit", "tickets", "health"):
        assert asha.http.get(f"/api/admin/{path}").status_code == 403
    assert asha.http.post("/api/admin/rules", json=RULE).status_code == 403


def test_staff_cannot_open_patient_data(person, staff):
    asha = person()
    asha.add("Coumadin")
    asha.add("Aspirin")
    report = asha.check().json()["id"]
    meera = staff("Meera")
    assert meera.get("/api/state").status_code == 403
    assert meera.get(f"/api/reports/{report}").status_code == 403


def test_console_never_shows_medicines_or_full_emails(person, staff):
    asha = person()
    asha.add("Coumadin")
    asha.http.post("/api/tickets", json={"subject": "Hello", "message": "Please help"})
    meera = staff("Meera")
    pages = json.dumps([meera.get(f"/api/admin/{p}").json() for p in ("overview", "users", "audit", "tickets", "health")])
    assert asha.email not in pages
    assert "coumadin" not in pages.lower() and "warfarin" not in pages.lower()
    assert "a***@e******.com" in pages


def test_rule_needs_two_people_and_then_changes_the_check(person, staff):
    asha, meera, rahul = person(), staff("Meera"), staff("Rahul")
    asha.add("clopidogrel")
    asha.add("famotidine")
    before = asha.report(asha.check().json()["id"])
    assert before["findings"] == []

    rule = meera.post("/api/admin/rules", json=RULE).json()["id"]
    assert rahul.post(f"/api/admin/rules/{rule}/publish").status_code == 409  # not approved yet
    assert meera.post(f"/api/admin/rules/{rule}/approve").status_code == 403  # own work
    assert rahul.post(f"/api/admin/rules/{rule}/approve").status_code == 204
    assert asha.report(asha.check().json()["id"])["findings"] == []  # approved is not live
    assert rahul.post(f"/api/admin/rules/{rule}/publish").status_code == 204

    after = asha.report(asha.check().json()["id"])
    assert [f["severity"] for f in after["findings"]] == ["moderate"]
    assert after["findings"][0]["source"] == RULE["source"]
    assert after["rulesetVersion"] != before["rulesetVersion"]
    assert asha.report(before["id"])["findings"] == []  # old reports don't change


def test_rule_that_breaks_the_golden_set_cannot_be_published(staff):
    meera, rahul = staff("Meera"), staff("Rahul")
    body = {**RULE, "drugA": "warfarin", "drugB": "aspirin", "severity": "minor"}
    rule = meera.post("/api/admin/rules", json=body).json()["id"]
    rahul.post(f"/api/admin/rules/{rule}/approve")
    refused = rahul.post(f"/api/admin/rules/{rule}/publish")
    assert refused.status_code == 409 and "warfarin + aspirin" in refused.json()["message"]


@pytest.mark.parametrize("change", [{"drugB": "Xyzrol"}, {"drugB": "clopidogrel"}, {"mechanism": ""}])
def test_bad_rules_are_rejected(staff, change):
    assert staff("Meera").post("/api/admin/rules", json={**RULE, **change}).status_code == 422


def test_suspended_user_is_logged_out_and_cannot_log_in(person, staff, client):
    from tests.conftest import PASSWORD

    asha, meera = person(), staff("Meera")
    user = next(u for u in meera.get("/api/admin/users").json() if u["role"] == "user")
    url = f"/api/admin/users/{user['id']}/status"
    assert meera.put(url, json={"status": "suspended"}).status_code == 204
    assert asha.http.get("/api/state").status_code == 401
    body = {"email": asha.email, "password": PASSWORD}
    assert client.post("/api/auth/login", json=body).json()["code"] == "suspended"
    meera.put(url, json={"status": "active"})
    assert client.post("/api/auth/login", json=body).status_code == 200


def test_support_answer_reaches_the_user(person, staff):
    asha, meera = person(), staff("Meera")
    ticket = asha.http.post("/api/tickets", json={"subject": "Scan", "message": "It did not work"}).json()["id"]
    assert meera.post(f"/api/admin/tickets/{ticket}/resolve", json={"reply": "Try again"}).status_code == 204
    state = asha.state()
    assert state["tickets"][0]["reply"] == "Try again"
    assert "Support" in state["notifications"][0]["title"]


def test_seed_creates_working_demo_accounts(db_factory, client):
    from app.seed import DEMO_ACCOUNTS, DEMO_PASSWORD, seed

    assert client.get("/api/meta").json()["demoAccounts"] == []
    with db_factory() as db:
        assert seed(db) is True
        assert seed(db) is False
        assert seed(db, reset=True) is True
    assert len(client.get("/api/meta").json()["demoAccounts"]) == 4
    for account in DEMO_ACCOUNTS:
        body = {"email": account["email"], "password": DEMO_PASSWORD, "portal": account["portal"]}
        assert client.post("/api/auth/login", json=body).status_code == 200
    client.post("/api/auth/login", json={"email": "asha@example.com", "password": DEMO_PASSWORD})
    state = client.get("/api/state").json()
    assert [p["name"] for p in state["profiles"]] == ["Asha Kumar", "Lakshmi Kumar", "Ravi Kumar"]
    assert len(state["reports"]) == 4
