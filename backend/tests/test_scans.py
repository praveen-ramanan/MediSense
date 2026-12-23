import io

import pytest
from PIL import Image, ImageDraw, ImageFont

from app.services.ocr_service import OCRUnavailableError, OcrLine, ocr_available
from app.services.prescription_parser import parse_line, parse_lines

TEXT = """Dr. S. Rao, City Clinic
Date: 21/12/2026
Tab. Coumadn 5 mg  1-0-0
Tab. Ecotrin 75 mg 0-1-0 after food
Cap. Xyzrol 10 mg 0-0-1
Drink plenty of water"""


@pytest.mark.parametrize(
    ("line", "expected"),
    [
        ("Tab. Coumadin 5 mg 1-0-0", ("Coumadin", "5 mg", "tablet")),
        ("1) Tab Ecotrin 75mg after food", ("Ecotrin", "75 mg", "tablet")),
        ("2. Glucophage 500 mg x 30", ("Glucophage", "500 mg", None)),
        ("Cap Prilosec 1-0-0", ("Prilosec", "", "capsule")),
        ("Syp. Benadryl 5 ml twice daily", ("Benadryl", "5 ml", "syrup")),
        ("aspirin once daily", ("aspirin", "", None)),
        ("5 mg Coumadin", ("Coumadin", "5 mg", None)),
        ("Synthroid", ("Synthroid", "", None)),
        ("Tylenol Extra Strength 500 mg", ("Tylenol Extra Strength", "500 mg", None)),
    ],
)
def test_parse_line(line, expected):
    assert parse_line(line) == expected


def test_every_line_is_an_item_or_skipped():
    items, skipped = parse_lines([OcrLine(t, 90) for t in TEXT.splitlines()])
    assert [(i["name"], i["status"]) for i in items] == [
        ("Coumadn", "amber"), ("Ecotrin", "green"), ("Xyzrol", "red"),
    ]
    assert len(items) + len(skipped) == len(TEXT.splitlines())


def test_low_ocr_confidence_is_never_green():
    items, _ = parse_lines([OcrLine("Tab. Ecotrin 75 mg", 60)])
    assert items[0]["status"] == "amber"


def _scan(p, text=TEXT):
    response = p.http.post(f"/api/profiles/{p.profile}/scans/text", json={"text": text})
    assert response.status_code == 201, response.text
    return response.json()


def _confirm(p, scan, items, **extra):
    return p.http.post(f"/api/scans/{scan['id']}/confirm", json={"items": items, **extra})


CONFIRMED = [
    {"name": "Coumadn", "strength": "5 mg", "confirmedGeneric": "warfarin"},
    {"name": "Ecotrin", "strength": "75 mg", "confirmedGeneric": "aspirin"},
    {"name": "Xyzrol"},
]


def test_reading_a_prescription_does_not_run_the_check(person):
    asha = person()
    _scan(asha)
    state = asha.state()
    assert state["reports"] == [] and state["medications"] == []


def test_unconfirmed_medicine_blocks_the_check(person):
    asha = person()
    scan = _scan(asha)
    refused = _confirm(asha, scan, [{"name": "Coumadn"}, CONFIRMED[1]])
    assert (refused.status_code, refused.json()["code"]) == (409, "confirm_first")
    wrong = _confirm(asha, scan, [{"name": "Coumadn", "confirmedGeneric": "aspirin"}])
    assert wrong.status_code == 409
    assert asha.state()["reports"] == [] and asha.state()["medications"] == []


def test_confirmed_prescription_gives_a_report_and_saves_the_list(person):
    asha = person()
    scan = _scan(asha)
    done = _confirm(asha, scan, CONFIRMED)
    assert done.status_code == 201
    report = asha.report(done.json()["id"])
    assert report["overall"] == "high" and report["source"] == "scan"
    assert [n["name"] for n in report["notAssessed"]] == ["Xyzrol"]
    assert {m["generic"] for m in asha.state()["medications"]} == {"warfarin", "aspirin", "xyzrol"}
    assert _confirm(asha, scan, CONFIRMED).status_code == 409  # only once


def test_new_prescription_is_checked_against_the_current_list(person):
    asha = person()
    asha.add("Aspirin")
    asha.add("Glucophagge")  # a guess nobody confirmed
    scan = _scan(asha, "Tab. Coumadin 5 mg")
    item = {"name": "Coumadin", "confirmedGeneric": "warfarin"}
    report = asha.report(_confirm(asha, scan, [item], saveToList=False).json()["id"])
    assert report["overall"] == "high"
    assert [n["name"] for n in report["notAssessed"]] == ["Glucophagge"]
    assert len(asha.state()["medications"]) == 2  # nothing was added


def test_missing_tesseract_gives_a_clear_message(person, monkeypatch):
    def missing(_):
        raise OCRUnavailableError("not installed")

    monkeypatch.setattr("app.api.routes.scans.read_image", missing)
    asha = person()
    response = asha.http.post(f"/api/profiles/{asha.profile}/scans/image", files={"file": ("a.png", b"x")})
    assert (response.status_code, response.json()["code"]) == (503, "ocr_unavailable")


def test_file_that_is_not_an_image(person):
    asha = person()
    url = f"/api/profiles/{asha.profile}/scans/image"
    assert asha.http.post(url, files={"file": ("a.png", b"not an image")}).status_code == 422
    assert asha.http.post(url, files={"file": ("a.png", b"x" * (10 * 1024 * 1024 + 1))}).status_code == 413


@pytest.mark.skipif(not ocr_available(), reason="Tesseract is not installed")
def test_real_photo_end_to_end(person):
    image = Image.new("RGB", (1000, 400), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=36)
    for i, line in enumerate(["Tab. Coumadin 5 mg 1-0-0", "Tab. Ecotrin 75 mg 0-1-0", "Cap. Prilosec 20 mg 1-0-0"]):
        draw.text((40, 40 + i * 100), line, fill="black", font=font)
    buffer = io.BytesIO()
    image.save(buffer, "PNG")
    asha = person()
    response = asha.http.post(
        f"/api/profiles/{asha.profile}/scans/image", files={"file": ("rx.png", buffer.getvalue())}
    )
    assert response.status_code == 201, response.text
    assert [i["generic"] for i in response.json()["items"]] == ["warfarin", "aspirin", "omeprazole"]
