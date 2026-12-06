import io

import fitz
from docx import Document
from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def make_pdf(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def make_docx(text: str) -> bytes:
    buf = io.BytesIO()
    d = Document()
    d.add_paragraph(text)
    d.save(buf)
    return buf.getvalue()


def post(name: str, data: bytes):
    return client.post("/api/upload", files={"file": (name, data)})


def test_health():
    assert client.get("/api/health").json() == {"status": "ok"}


def test_pdf_upload():
    text = "Developed web applications using Python, Flask, React and PostgreSQL."
    r = post("cv.pdf", make_pdf(text))
    assert r.status_code == 200
    body = r.json()
    assert body["file_type"] == "pdf" and body["pages"] == 1
    assert "Python" in body["text"]


def test_docx_upload():
    r = post("cv.docx", make_docx("Python developer with five years of experience in REST APIs."))
    assert r.status_code == 200
    assert r.json()["file_type"] == "docx"


def test_rejects_wrong_extension():
    assert post("cv.txt", b"hello").status_code == 400


def test_rejects_fake_pdf():
    assert post("cv.pdf", b"not a pdf").status_code == 400


def test_rejects_empty_file():
    assert post("cv.pdf", b"").status_code == 400


def test_rejects_oversized_file():
    big = b"%PDF" + b"0" * (6 * 1024 * 1024)
    assert post("cv.pdf", big).status_code == 400


def test_corrupt_docx():
    assert post("cv.docx", b"PK corrupted").status_code == 400
