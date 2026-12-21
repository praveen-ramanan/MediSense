def test_health_check(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_create_and_get_patient(client):
    response = client.post("/patients", json={"name": "Jane Doe", "age": 45})
    assert response.status_code == 201
    patient = response.json()
    assert patient["name"] == "Jane Doe"

    fetched = client.get(f"/patients/{patient['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["name"] == "Jane Doe"


def test_get_missing_patient_returns_404(client):
    response = client.get("/patients/9999")
    assert response.status_code == 404


def test_manual_prescription_end_to_end_report(client):
    patient = client.post("/patients", json={"name": "John Smith", "age": 60}).json()

    response = client.post(
        "/prescriptions/manual",
        json={"patient_id": patient["id"], "medicine_names": ["Coumadin", "Bayer"]},
    )
    assert response.status_code == 201
    report = response.json()

    assert report["patient_id"] == patient["id"]
    assert len(report["medicines"]) == 2
    assert report["overall_risk_level"] == "high"
    assert len(report["interactions"]) == 1
    assert report["interactions"][0]["severity"] == "major"
    assert report["interactions"][0]["explanation"]  # fallback template is non-empty


def test_prescription_for_missing_patient_returns_404(client):
    response = client.post(
        "/prescriptions/manual",
        json={"patient_id": 9999, "medicine_names": ["Tylenol"]},
    )
    assert response.status_code == 404


def test_report_can_be_refetched_by_id(client):
    patient = client.post("/patients", json={"name": "Ana Lee"}).json()
    created = client.post(
        "/prescriptions/manual",
        json={"patient_id": patient["id"], "medicine_names": ["Tylenol", "Advil"]},
    ).json()

    refetched = client.get(f"/prescriptions/{created['prescription_id']}/report")
    assert refetched.status_code == 200
    assert refetched.json()["prescription_id"] == created["prescription_id"]
