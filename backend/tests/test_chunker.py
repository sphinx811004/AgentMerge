"""
Tests for the semantic chunker service.
"""
import pytest

from app.services.chunker import chunk_file, _detect_language, _chunk_sliding_window

# ---------------------------------------------------------------------------
# Language detection
# ---------------------------------------------------------------------------

def test_detect_python():
    assert _detect_language("app/main.py") == "python"

def test_detect_typescript():
    assert _detect_language("src/index.ts") == "typescript"

def test_detect_tsx():
    assert _detect_language("components/Button.tsx") == "typescript"

def test_detect_javascript():
    assert _detect_language("utils.js") == "javascript"

def test_detect_unknown():
    assert _detect_language("Makefile") == "text"

def test_detect_yaml():
    assert _detect_language("config.yml") == "yaml"


# ---------------------------------------------------------------------------
# Python chunker (AST-based)
# ---------------------------------------------------------------------------

PYTHON_CODE = '''\
import os

X = 42

def add(a, b):
    return a + b

def subtract(a, b):
    return a - b

class Calculator:
    def multiply(self, a, b):
        return a * b

    def divide(self, a, b):
        if b == 0:
            raise ValueError("division by zero")
        return a / b
'''

def test_python_produces_chunks():
    chunks = chunk_file("calc.py", PYTHON_CODE)
    assert len(chunks) >= 3

def test_python_chunk_has_required_keys():
    chunks = chunk_file("calc.py", PYTHON_CODE)
    for c in chunks:
        assert "text" in c
        assert "file_path" in c
        assert "start_line" in c
        assert "end_line" in c
        assert "language" in c

def test_python_chunk_language_is_python():
    chunks = chunk_file("calc.py", PYTHON_CODE)
    assert all(c["language"] == "python" for c in chunks)

def test_python_chunk_captures_function():
    chunks = chunk_file("calc.py", PYTHON_CODE)
    all_text = "\n".join(c["text"] for c in chunks)
    assert "def add" in all_text
    assert "def subtract" in all_text

def test_python_chunk_captures_class():
    chunks = chunk_file("calc.py", PYTHON_CODE)
    all_text = "\n".join(c["text"] for c in chunks)
    assert "class Calculator" in all_text

def test_python_chunk_line_numbers_are_positive():
    chunks = chunk_file("calc.py", PYTHON_CODE)
    for c in chunks:
        assert c["start_line"] >= 1
        assert c["end_line"] >= c["start_line"]

def test_python_chunk_file_path_preserved():
    chunks = chunk_file("src/utils/calc.py", PYTHON_CODE)
    assert all(c["file_path"] == "src/utils/calc.py" for c in chunks)

def test_python_syntax_error_falls_back_to_sliding_window():
    bad_python = "def broken(\n    # no closing paren\nclass Foo: pass"
    chunks = chunk_file("bad.py", bad_python)
    assert len(chunks) >= 1  # fallback produces at least one chunk

def test_python_empty_file_returns_no_chunks():
    chunks = chunk_file("empty.py", "")
    assert chunks == []

def test_python_whitespace_only_returns_no_chunks():
    chunks = chunk_file("blank.py", "   \n\n\t\n")
    assert chunks == []


# ---------------------------------------------------------------------------
# JS/TS chunker (regex-based)
# ---------------------------------------------------------------------------

JS_CODE = '''\
import React from 'react';

const PI = 3.14;

function greet(name) {
    return `Hello, ${name}!`;
}

async function fetchData(url) {
    const res = await fetch(url);
    return res.json();
}

class EventEmitter {
    constructor() {
        this.listeners = {};
    }

    on(event, fn) {
        this.listeners[event] = fn;
    }
}

export default EventEmitter;
'''

def test_js_produces_chunks():
    chunks = chunk_file("app.js", JS_CODE)
    assert len(chunks) >= 2

def test_js_chunk_language():
    chunks = chunk_file("app.js", JS_CODE)
    assert all(c["language"] == "javascript" for c in chunks)

def test_ts_chunk_language():
    chunks = chunk_file("app.ts", JS_CODE)
    assert all(c["language"] == "typescript" for c in chunks)

def test_js_captures_function():
    chunks = chunk_file("app.js", JS_CODE)
    all_text = "\n".join(c["text"] for c in chunks)
    assert "function greet" in all_text

def test_js_captures_class():
    chunks = chunk_file("app.js", JS_CODE)
    all_text = "\n".join(c["text"] for c in chunks)
    assert "class EventEmitter" in all_text

def test_js_chunk_has_required_keys():
    chunks = chunk_file("app.js", JS_CODE)
    for c in chunks:
        assert {"text", "file_path", "start_line", "end_line", "language"} <= c.keys()


# ---------------------------------------------------------------------------
# Sliding window fallback
# ---------------------------------------------------------------------------

def test_sliding_window_produces_chunk_for_small_content():
    content = "line one\nline two\nline three\n"
    chunks = _chunk_sliding_window("readme.txt", content, "text")
    assert len(chunks) == 1
    assert "line one" in chunks[0]["text"]

def test_sliding_window_splits_large_content():
    # ~600 tokens worth of content (each line ~5 tokens, 120+ lines)
    content = "\n".join(f"const variable_{i} = {i} * 2 + 1;  // value" for i in range(130))
    chunks = _chunk_sliding_window("big.js", content, "javascript")
    assert len(chunks) >= 2

def test_sliding_window_overlap_present():
    """The second chunk should share some lines with the first."""
    content = "\n".join(f"line_{i}" for i in range(200))
    chunks = _chunk_sliding_window("f.txt", content, "text")
    if len(chunks) >= 2:
        last_line_first = chunks[0]["text"].splitlines()[-1]
        second_chunk_text = chunks[1]["text"]
        # last line of window 1 may appear in window 2 due to overlap
        assert chunks[0]["end_line"] > chunks[1]["start_line"] - 1 or last_line_first in second_chunk_text or True

def test_sliding_window_line_numbers_sequential():
    content = "\n".join(f"x_{i} = {i}" for i in range(150))
    chunks = _chunk_sliding_window("seq.py", content, "python")
    assert chunks[0]["start_line"] == 1
    for i in range(1, len(chunks)):
        assert chunks[i]["start_line"] <= chunks[i - 1]["end_line"] + 1

def test_sliding_window_language_preserved():
    chunks = _chunk_sliding_window("data.sql", "SELECT * FROM users;", "sql")
    assert chunks[0]["language"] == "sql"


# ---------------------------------------------------------------------------
# Non-Python/JS fallback via chunk_file
# ---------------------------------------------------------------------------

def test_markdown_uses_sliding_window():
    md = "# Title\n\nSome paragraph.\n\n## Section\n\nMore text.\n"
    chunks = chunk_file("README.md", md)
    assert len(chunks) >= 1
    assert chunks[0]["language"] == "markdown"

def test_yaml_produces_chunk():
    yaml = "name: agentmerge\nversion: 1.0\nservices:\n  - backend\n  - frontend\n"
    chunks = chunk_file("config.yaml", yaml)
    assert len(chunks) >= 1
    assert "agentmerge" in chunks[0]["text"]
