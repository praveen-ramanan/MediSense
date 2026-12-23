"""Reads a prescription photo with Tesseract. Returns lines of text, never a diagnosis.

This module is the seam for a better reader later: anything that returns a list
of OcrLine can replace `read_image`, and the review screen stays the same.
"""

import io
import os
from collections import defaultdict
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings

# The Windows installer puts it here and does not add it to PATH.
WINDOWS_TESSERACT = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
MAX_PIXELS = 50_000_000
MIN_WIDTH = 1200  # small photos are enlarged, Tesseract needs ~30 px tall letters


class OCRUnavailableError(RuntimeError):
    """The Tesseract program is not installed. An environment issue, not a bug."""


class UnreadableImageError(ValueError):
    """The upload is not an image we can open."""


@dataclass(frozen=True)
class OcrLine:
    text: str
    confidence: int  # 0-100


def _tesseract():
    import pytesseract

    # Tesseract's own threads fight over a busy CPU: a 0.4 s read then takes 10 s or more.
    os.environ.setdefault("OMP_THREAD_LIMIT", "1")

    settings = get_settings()
    if settings.tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd
    elif os.path.isfile(WINDOWS_TESSERACT):
        pytesseract.pytesseract.tesseract_cmd = WINDOWS_TESSERACT
    return pytesseract


def ocr_available() -> bool:
    try:
        _tesseract().get_tesseract_version()
        return True
    except Exception:
        return False


def _open(image_bytes: bytes) -> Image.Image:
    try:
        image = Image.open(io.BytesIO(image_bytes))
        if image.width * image.height > MAX_PIXELS:
            raise UnreadableImageError("That image is too large. Try a smaller photo.")
        # Phones store the rotation separately, so apply it before reading.
        image = ImageOps.exif_transpose(image).convert("L")
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError) as exc:
        raise UnreadableImageError("We could not open that file as an image.") from exc
    if image.width < MIN_WIDTH:
        scale = MIN_WIDTH / image.width
        image = image.resize((MIN_WIDTH, max(1, round(image.height * scale))), Image.Resampling.LANCZOS)
    return ImageOps.autocontrast(image)


def read_image(image_bytes: bytes) -> list[OcrLine]:
    image = _open(image_bytes)
    pytesseract = _tesseract()
    try:
        data = pytesseract.image_to_data(
            image, config="--psm 6", output_type=pytesseract.Output.DICT, timeout=30
        )
    except pytesseract.TesseractNotFoundError as exc:
        raise OCRUnavailableError(
            "Photo reading needs the Tesseract program, which is not installed on the server. "
            "You can type the prescription lines instead."
        ) from exc
    except RuntimeError as exc:  # pytesseract raises this on timeout
        raise UnreadableImageError("Reading that photo took too long. Try a smaller or clearer one.") from exc

    words: dict[tuple, list[tuple[str, float]]] = defaultdict(list)
    for i, text in enumerate(data["text"]):
        confidence = float(data["conf"][i])
        if text.strip() and confidence >= 0:
            key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
            words[key].append((text.strip(), confidence))
    return [
        OcrLine(" ".join(t for t, _ in line), round(sum(c for _, c in line) / len(line)))
        for line in words.values()
    ]
