"""Upload validation and text extraction for PDF and DOCX resumes.

Files are processed in memory only. Nothing is written to disk and no
document content is logged.
"""
from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path

import fitz  # PyMuPDF
from docx import Document

from utils.text_preprocessing import clean_text

ALLOWED_EXTENSIONS = {".pdf", ".docx"}
# A text layer shorter than this suggests a scanned PDF that needs OCR.
MIN_TEXT_CHARS = 50


class FileValidationError(Exception):
    """Raised when an upload is rejected. The message is safe to show to users."""


@dataclass
class ExtractedDocument:
    text: str
    file_type: str
    pages: int | None
    needs_ocr: bool


def validate_upload(filename: str, content: bytes, max_bytes: int) -> str:
    """Check extension, size and file signature. Returns the extension."""
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise FileValidationError("Unsupported file type. Please upload a PDF or DOCX file.")
    if not content:
        raise FileValidationError("The uploaded file is empty.")
    if len(content) > max_bytes:
        raise FileValidationError(f"File is too large. The maximum size is {max_bytes // (1024 * 1024)} MB.")
    # The extension alone is not trusted; check the file signature too.
    if ext == ".pdf" and not content.startswith(b"%PDF"):
        raise FileValidationError("This file is not a valid PDF.")
    if ext == ".docx" and not content.startswith(b"PK"):
        raise FileValidationError("This file is not a valid DOCX document.")
    return ext


def _extract_pdf(content: bytes) -> ExtractedDocument:
    try:
        with fitz.open(stream=content, filetype="pdf") as doc:
            if doc.needs_pass:
                raise FileValidationError("Password-protected PDFs are not supported.")
            pages = doc.page_count
            text = "\n".join(page.get_text() for page in doc)
    except FileValidationError:
        raise
    except Exception as exc:  # corrupt or unreadable file
        raise FileValidationError("The PDF could not be read. It may be corrupted.") from exc
    text = clean_text(text)
    return ExtractedDocument(text, "pdf", pages, needs_ocr=len(text) < MIN_TEXT_CHARS)


def _extract_docx(content: bytes) -> ExtractedDocument:
    try:
        doc = Document(io.BytesIO(content))
        parts = [p.text for p in doc.paragraphs]
        for table in doc.tables:
            for row in table.rows:
                parts.append(" | ".join(cell.text for cell in row.cells))
    except Exception as exc:
        raise FileValidationError("The DOCX file could not be read. It may be corrupted.") from exc
    text = clean_text("\n".join(parts))
    return ExtractedDocument(text, "docx", None, needs_ocr=False)


def extract_text(filename: str, content: bytes, max_bytes: int) -> ExtractedDocument:
    ext = validate_upload(filename, content, max_bytes)
    return _extract_pdf(content) if ext == ".pdf" else _extract_docx(content)
