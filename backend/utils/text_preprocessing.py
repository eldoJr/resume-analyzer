"""Text cleaning helpers shared by the parsing modules."""
from __future__ import annotations

import re

_MULTI_SPACE = re.compile(r"[ \t\u00a0]+")
_MULTI_BLANK = re.compile(r"\n{3,}")


def clean_text(text: str) -> str:
    """Normalize whitespace while keeping line breaks (needed for section detection)."""
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    lines = [_MULTI_SPACE.sub(" ", line).strip() for line in text.split("\n")]
    return _MULTI_BLANK.sub("\n\n", "\n".join(lines)).strip()
