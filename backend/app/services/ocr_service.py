import io
import re

from PIL import Image

from app.core.config import get_settings

# Words that commonly appear on prescriptions alongside a drug name but are not
# part of it. Stripped out before treating a line as a medicine name candidate.
DOSAGE_PATTERN = re.compile(
    r"\b\d+\s?(mg|mcg|ml|g|iu|units?)\b|"
    r"\b(once|twice|thrice|daily|nightly|weekly|morning|evening|night)\b|"
    r"\b\d+\s?x\s?\d*\b|"
    r"\btab(let)?s?\b|\bcap(sule)?s?\b",
    re.IGNORECASE,
)


class OCRUnavailableError(RuntimeError):
    """Raised when the Tesseract binary is not installed/configured on this
    machine. This is an environment issue, not an application bug."""


def _configure_tesseract() -> None:
    import pytesseract

    settings = get_settings()
    if settings.tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd


def extract_text_from_image(image_bytes: bytes) -> str:
    """Run OCR over a prescription image and return raw extracted text.

    Requires the Tesseract OCR binary to be installed separately from the
    Python 'pytesseract' wrapper. Raises OCRUnavailableError with a clear
    message if it cannot be found, instead of letting a cryptic OS error
    propagate.
    """
    try:
        import pytesseract
        from pytesseract import TesseractNotFoundError
    except ImportError as exc:  # pragma: no cover - optional dependency
        raise OCRUnavailableError(
            "The 'pytesseract' package is not installed. Run: pip install pytesseract"
        ) from exc

    _configure_tesseract()

    try:
        image = Image.open(io.BytesIO(image_bytes))
        return pytesseract.image_to_string(image)
    except TesseractNotFoundError as exc:
        raise OCRUnavailableError(
            "Tesseract OCR binary was not found on this system. Install it "
            "separately (e.g. 'winget install UB-Mannheim.TesseractOCR' on "
            "Windows, 'brew install tesseract' on macOS, or "
            "'apt install tesseract-ocr' on Linux) and, if needed, set "
            "TESSERACT_CMD in the backend .env to its full path."
        ) from exc


def extract_candidate_medicine_lines(raw_text: str) -> list[str]:
    """Heuristically split OCR output into candidate medicine name tokens.

    This is intentionally simple: prescriptions are free-form, so we strip
    dosage/frequency wording and keep the leading word(s) of each non-empty
    line. It is a best-effort heuristic, not a medical NLP model - normalization
    and interaction lookup downstream are what provide the real safety value.
    """
    candidates: list[str] = []
    for line in raw_text.splitlines():
        cleaned = DOSAGE_PATTERN.sub("", line).strip(" -.,:;\t")
        if len(cleaned) >= 3:
            candidates.append(cleaned.split(",")[0].strip())
    return candidates
