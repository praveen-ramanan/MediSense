"""One user must never reach another user's data, except through a live grant."""

import pytest

from app.api.deps import today

LATER = "2099-01-01"


def _invite(owner, email, scopes=("view",), expires=LATER):
    return owner.http.post(
        f"/api/profiles/{owner.profile}/grants",
        json={"name": "Karthik", "email": email, "scopes": list(scopes), "expiresAt": expires},
    )


def _shared(person, scopes):
    asha, karthik = person("Asha"), person("Karthik")
    grant = _invite(asha, karthik.email, scopes).json()
    accepted = karthik.http.post(f"/api/invites/{grant['id']}/accept", json={"code": grant["code"]})
    assert accepted.status_code == 204, accepted.text
    return asha, karthik, grant["id"]


def test_strangers_get_404_on_everything(person):
    asha, eve = person("Asha"), person("Eve")
    med = asha.add("Coumadin", times=["08:00"]).json()["id"]
    asha.add("Aspirin")
    report = asha.check().json()["id"]
    scan = asha.http.post(f"/api/profiles/{asha.profile}/scans/text", json={"text": "Aspirin"}).json()["id"]
    dose = {"medicationId": med, "day": today(), "time": "08:00", "taken": True}
    p, h = f"/api/profiles/{asha.profile}", eve.http
    responses = [
        h.patch(p, json={"name": "x"}), h.delete(p), h.post(f"{p}/medications", json={"rawName": "Advil"}),
        h.post(f"{p}/checks"), h.put(f"{p}/doses", json=dose), h.post(f"{p}/scans/text", json={"text": "Advil"}),
        h.post(f"{p}/scans/image", files={"file": ("a.png", b"x")}),
        h.post(f"{p}/grants", json={"name": "E", "email": "e@e.com", "scopes": ["view"], "expiresAt": LATER}),
        h.patch(f"/api/medications/{med}", json={"status": "past"}), h.delete(f"/api/medications/{med}"),
        h.post(f"/api/medications/{med}/confirm", json={"generic": "warfarin"}),
        h.get(f"/api/reports/{report}"),
        h.post(f"/api/scans/{scan}/confirm", json={"items": [{"name": "Advil", "confirmedGeneric": "ibuprofen"}]}),
        # Eve can't borrow her own profile to reach Asha's medicine.
        h.put(f"/api/profiles/{eve.profile}/doses", json=dose),
    ]
    assert [r.status_code for r in responses] == [404] * len(responses)
    state = eve.state()
    assert [q["id"] for q in state["profiles"]] == [eve.profile]
    assert state["medications"] == state["reports"] == []
    assert len(asha.state()["medications"]) == 2


def test_invite_needs_the_code(person):
    asha, karthik, eve = person("Asha"), person("Karthik"), person("Eve")
    grant = _invite(asha, karthik.email).json()
    url = f"/api/invites/{grant['id']}/accept"
    assert eve.http.post(url, json={"code": grant["code"]}).status_code == 404  # not Eve's invite
    assert karthik.http.post(url, json={"code": "WRONG"}).status_code == 403
    assert len(karthik.state()["profiles"]) == 1
    sloppy = grant["code"].lower().replace("-", " ")
    assert karthik.http.post(url, json={"code": sloppy}).status_code == 204
    assert asha.profile in [p["id"] for p in karthik.state()["profiles"]]


def test_invite_closes_after_five_wrong_codes(person):
    asha, karthik = person("Asha"), person("Karthik")
    grant = _invite(asha, karthik.email).json()
    url = f"/api/invites/{grant['id']}/accept"
    for _ in range(5):
        assert karthik.http.post(url, json={"code": "WRONG"}).status_code == 403
    assert karthik.http.post(url, json={"code": grant["code"]}).status_code == 404


@pytest.mark.parametrize(
    ("scopes", "allowed"),
    [
        (["view"], set()),
        (["reminders"], {"dose"}),
        (["edit_medicines"], {"add", "check"}),
        (["upload"], {"scan"}),
    ],
)
def test_caregiver_can_only_do_what_the_scope_says(person, scopes, allowed):
    asha, karthik, _ = _shared(person, scopes)
    med = asha.add("Coumadin", times=["08:00"]).json()["id"]
    asha.add("Aspirin")
    p = f"/api/profiles/{asha.profile}"
    dose = {"medicationId": med, "day": today(), "time": "08:00", "taken": True}
    results = {
        "add": karthik.add("Advil", asha.profile).status_code,
        "check": karthik.check(asha.profile).status_code,
        "dose": karthik.http.put(f"{p}/doses", json=dose).status_code,
        "scan": karthik.http.post(f"{p}/scans/text", json={"text": "Prilosec"}).status_code,
    }
    assert {k for k, v in results.items() if v < 300} == allowed
    assert all(v == 403 for k, v in results.items() if k not in allowed)
    # Managing the profile itself is always for the owner.
    assert karthik.http.patch(p, json={"name": "x"}).status_code == 404
    assert karthik.http.delete(p).status_code == 404


def test_upload_scope_cannot_change_the_medicine_list(person):
    asha, karthik, _ = _shared(person, ["upload"])
    scan = karthik.http.post(f"/api/profiles/{asha.profile}/scans/text", json={"text": "Advil"}).json()
    body = {"items": [{"name": "Advil", "confirmedGeneric": "ibuprofen"}]}
    url = f"/api/scans/{scan['id']}/confirm"
    assert karthik.http.post(url, json={**body, "saveToList": True}).status_code == 403
    assert karthik.http.post(url, json={**body, "saveToList": False}).status_code == 201
    assert asha.state()["medications"] == []


@pytest.mark.parametrize("how", ["revoke", "consent", "expired", "suspended"])
def test_access_ends_at_once(person, db_factory, how):
    from app.db.models import Grant, User

    asha, karthik, grant_id = _shared(person, ["edit_medicines"])
    assert karthik.add("Aspirin", asha.profile).status_code == 201
    if how == "revoke":
        asha.http.post(f"/api/grants/{grant_id}/revoke")
    elif how == "consent":
        asha.http.put("/api/consents/caregiverAccess", json={"granted": False})
    else:
        with db_factory() as db:
            if how == "expired":
                db.get(Grant, grant_id).expires_at = "2020-01-01"
            else:
                db.query(User).filter(User.email == asha.email).one().status = "suspended"
            db.commit()
    assert karthik.add("Advil", asha.profile).status_code == 404
    assert [p["id"] for p in karthik.state()["profiles"]] == [karthik.profile]


def test_owner_sees_what_the_caregiver_did(person):
    asha, karthik, _ = _shared(person, ["edit_medicines"])
    asha.add("Coumadin")
    asha.add("Aspirin")
    report = asha.check().json()["id"]
    assert karthik.http.get(f"/api/reports/{report}").status_code == 200
    log = [(e["actor"], e["role"], e["action"]) for e in asha.state()["audit"]]
    assert ("Karthik", "caregiver", "viewed report") in log


def test_export_leaves_out_other_peoples_data(person):
    asha, karthik, _ = _shared(person, ["view"])
    asha.add("Coumadin")
    export = karthik.http.get("/api/account/export").json()
    assert export["medications"] == []
    assert [p["id"] for p in export["profiles"]] == [karthik.profile]


def test_same_person_cannot_be_invited_twice(person):
    asha = person("Asha")
    assert _invite(asha, "k@example.com").status_code == 201
    assert _invite(asha, "K@example.com").status_code == 409
    assert _invite(asha, asha.email).status_code == 409
    assert _invite(asha, "z@example.com", expires="2020-01-01").status_code == 422
