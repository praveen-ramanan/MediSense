import pytest


def test_generic_typed_directly_finds_the_interaction(person):
    """The bug from the mockup, end to end."""
    asha = person()
    assert asha.add("clarithromycin").json()["confidence"] == "exact"
    asha.add("simvastatin")
    report = asha.report(asha.check().json()["id"])
    assert report["overall"] == "high"
    assert report["findings"][0]["severity"] == "contraindicated"
    assert report["findings"][0]["source"]


def test_check_is_refused_until_a_guess_is_confirmed(person):
    asha = person()
    asha.add("Aspirin")
    guess = asha.add("Coumadn").json()
    assert guess["confidence"] == "fuzzy"

    refused = asha.check()
    assert refused.status_code == 409
    assert refused.json()["code"] == "confirm_first"
    assert "Coumadn" in refused.json()["message"]
    assert asha.state()["reports"] == []

    url = f"/api/medications/{guess['id']}/confirm"
    assert asha.http.post(url, json={"generic": "aspirin"}).status_code == 409  # not what was shown
    assert asha.http.post(url, json={"generic": "warfarin"}).status_code == 204
    assert asha.check().status_code == 201


def test_unknown_medicine_is_in_the_report_and_cannot_be_confirmed(person):
    asha = person()
    asha.add("Aspirin")
    unknown = asha.add("Xyzrol").json()
    assert asha.http.post(f"/api/medications/{unknown['id']}/confirm", json={"generic": "xyzrol"}).status_code == 409
    report = asha.report(asha.check().json()["id"])
    assert [n["name"] for n in report["notAssessed"]] == ["Xyzrol"]


def test_check_needs_two_medicines(person):
    asha = person()
    asha.add("Aspirin")
    assert asha.check().status_code == 409


def test_same_name_twice_is_refused_but_another_brand_is_warned_about(person):
    asha = person()
    asha.add("Coumadin")
    assert asha.add("coumadin 5 mg").status_code == 409
    added = asha.add("warfarin")
    assert added.status_code == 201
    assert added.json()["duplicates"] == [{"ingredient": "warfarin", "medicines": ["Coumadin", "warfarin"]}]


def test_moving_a_medicine_back_cannot_create_the_same_name_twice(person):
    asha = person()
    asha.add("Coumadin")
    med = asha.state()["medications"][0]["id"]
    asha.http.patch(f"/api/medications/{med}", json={"status": "past"})
    assert asha.add("Coumadin").status_code == 201
    assert asha.http.patch(f"/api/medications/{med}", json={"status": "current"}).status_code == 409


@pytest.mark.brand_list
def test_two_paracetamol_brands_are_reported_as_a_double_dose(person):
    asha = person()
    asha.add("Dolo 650")
    asha.add("Combiflam")
    report = asha.report(asha.check().json()["id"])
    assert report["duplicates"] == [{"ingredient": "acetaminophen", "medicines": ["Combiflam", "Dolo 650"]}]
    assert report["overall"] != "none"
    assert any("double dose" in line for line in report["explanation"])


def test_report_is_a_snapshot(person):
    asha = person()
    asha.add("Coumadin")
    asha.add("Aspirin")
    report_id = asha.check().json()["id"]
    before = asha.report(report_id)
    for med in asha.state()["medications"]:
        asha.http.delete(f"/api/medications/{med['id']}")
    assert asha.report(report_id) == before


def test_high_risk_creates_a_notification(person):
    asha = person()
    asha.add("Coumadin")
    asha.add("Aspirin")
    asha.check()
    assert "High-risk" in asha.state()["notifications"][0]["title"]
    asha.http.post("/api/notifications/read")
    assert asha.state()["notifications"][0]["read"] is True


def test_doses_are_saved_and_a_double_tap_is_harmless(person):
    from app.api.deps import today

    asha = person()
    med = asha.add("Aspirin", times=["20:00", "08:00", "08:00"]).json()["id"]
    assert asha.state()["medications"][0]["times"] == ["08:00", "20:00"]
    url = f"/api/profiles/{asha.profile}/doses"
    dose = {"medicationId": med, "day": today(), "time": "08:00", "taken": True}
    assert asha.http.put(url, json=dose).status_code == 204
    assert asha.http.put(url, json=dose).status_code == 204
    assert asha.state()["taken"] == {f"{asha.profile}:{today()}": [f"{med}@08:00"]}
    asha.http.put(url, json={**dose, "taken": False})
    assert asha.state()["taken"] == {}
    assert asha.http.put(url, json={**dose, "time": "09:00"}).status_code == 404


def test_bad_times_are_rejected(person):
    asha = person()
    for time in ("8:00", "24:00", "08:60", "noon"):
        assert asha.add("Aspirin", times=[time]).status_code == 422


def test_withdrawn_health_consent_stops_new_health_data(person):
    asha = person()
    asha.http.put("/api/consents/healthData", json={"granted": False})
    refused = asha.add("Aspirin")
    assert (refused.status_code, refused.json()["code"]) == (403, "consent_needed")
    asha.http.put("/api/consents/healthData", json={"granted": True})
    assert asha.add("Aspirin").status_code == 201


def test_plan_limits_are_enforced_by_the_server(person):
    asha = person(plan="free")
    refused = asha.http.post("/api/profiles", json={"name": "Mother"})
    assert refused.json()["code"] == "plan_limit"
    assert asha.http.post(f"/api/profiles/{asha.profile}/scans/text", json={"text": "Aspirin"}).status_code == 403
    asha.http.put("/api/plan", json={"plan": "premium"})
    assert asha.http.post("/api/profiles", json={"name": "Mother"}).status_code == 201
    assert asha.http.put("/api/plan", json={"plan": "free"}).status_code == 409  # two profiles don't fit


def test_free_plan_hides_old_reports(person, db_factory):
    import datetime

    from app.db.models import Report

    asha = person(plan="free")
    asha.add("Coumadin")
    asha.add("Aspirin")
    report_id = asha.check().json()["id"]
    with db_factory() as db:
        db.get(Report, report_id).created_at -= datetime.timedelta(days=31)
        db.commit()
    state = asha.state()
    assert state["reports"] == [] and state["profiles"][0]["hiddenReports"] == 1
    assert asha.http.get(f"/api/reports/{report_id}").status_code == 403


def test_deleting_the_account_removes_all_health_data(person, db_factory):
    from tests.conftest import PASSWORD

    from app.db.models import AuditEvent, Medication, Profile, Report, User

    asha = person()
    asha.add("Coumadin", times=["08:00"])
    asha.add("Aspirin")
    asha.check()
    assert len(asha.http.get("/api/account/export").json()["medications"]) == 2
    assert asha.http.post("/api/account/delete", json={"password": "nope"}).status_code == 403
    assert asha.http.post("/api/account/delete", json={"password": PASSWORD}).status_code == 204
    with db_factory() as db:
        assert [db.query(t).count() for t in (User, Profile, Medication, Report, AuditEvent)] == [0] * 5
