"""
Tests for the crawler service.
Uses temporary local directories — no network calls needed.
"""
import os
import tempfile

import pytest

from app.services.crawler import crawl_directory, _is_text_file, SKIP_DIRS


# ---------------------------------------------------------------------------
# _is_text_file
# ---------------------------------------------------------------------------

def test_is_text_file_python(tmp_path):
    f = tmp_path / "app.py"
    f.write_text("print('hello')")
    assert _is_text_file(str(f)) is True


def test_is_text_file_js(tmp_path):
    f = tmp_path / "index.js"
    f.write_text("console.log('hi')")
    assert _is_text_file(str(f)) is True


def test_is_text_file_png_rejected(tmp_path):
    f = tmp_path / "logo.png"
    f.write_bytes(b"\x89PNG\r\n\x1a\n")
    assert _is_text_file(str(f)) is False


def test_is_text_file_binary_sniff(tmp_path):
    f = tmp_path / "mystery"
    f.write_bytes(b"\x00\x01\x02binary data\x00")
    assert _is_text_file(str(f)) is False


def test_is_text_file_plain_text_no_ext(tmp_path):
    f = tmp_path / "README"
    f.write_text("This is a readme file.")
    assert _is_text_file(str(f)) is True


# ---------------------------------------------------------------------------
# crawl_directory
# ---------------------------------------------------------------------------

def test_crawl_returns_text_files(tmp_path):
    (tmp_path / "main.py").write_text("def hello(): pass")
    (tmp_path / "utils.ts").write_text("export function add(a, b) { return a + b; }")
    (tmp_path / "logo.png").write_bytes(b"\x89PNG binary")

    results = crawl_directory(str(tmp_path))
    paths = [r[0] for r in results]

    assert "main.py" in paths
    assert "utils.ts" in paths
    assert "logo.png" not in paths


def test_crawl_skips_dotgit(tmp_path):
    git_dir = tmp_path / ".git"
    git_dir.mkdir()
    (git_dir / "config").write_text("[core]")
    (tmp_path / "app.py").write_text("x = 1")

    results = crawl_directory(str(tmp_path))
    paths = [r[0] for r in results]

    assert "app.py" in paths
    assert not any(".git" in p for p in paths)


def test_crawl_skips_node_modules(tmp_path):
    nm = tmp_path / "node_modules"
    nm.mkdir()
    (nm / "lodash.js").write_text("// lodash")
    (tmp_path / "index.js").write_text("const x = 1;")

    results = crawl_directory(str(tmp_path))
    paths = [r[0] for r in results]

    assert "index.js" in paths
    assert not any("node_modules" in p for p in paths)


def test_crawl_skips_pycache(tmp_path):
    cache = tmp_path / "__pycache__"
    cache.mkdir()
    (cache / "app.cpython-311.pyc").write_bytes(b"\x00compiled")
    (tmp_path / "app.py").write_text("x = 1")

    results = crawl_directory(str(tmp_path))
    paths = [r[0] for r in results]

    assert "app.py" in paths
    assert not any("__pycache__" in p for p in paths)


def test_crawl_returns_content(tmp_path):
    (tmp_path / "hello.py").write_text("def greet(): return 'hello'")

    results = crawl_directory(str(tmp_path))
    assert len(results) == 1
    path, content = results[0]
    assert path == "hello.py"
    assert "def greet" in content


def test_crawl_skips_large_files(tmp_path):
    big = tmp_path / "big.py"
    big.write_text("x = 1\n" * 50_000)  # ~300 KB
    small = tmp_path / "small.py"
    small.write_text("y = 2")

    results = crawl_directory(str(tmp_path))
    paths = [r[0] for r in results]

    assert "small.py" in paths
    assert "big.py" not in paths


def test_crawl_skips_empty_files(tmp_path):
    (tmp_path / "empty.py").write_text("")
    (tmp_path / "real.py").write_text("x = 1")

    results = crawl_directory(str(tmp_path))
    paths = [r[0] for r in results]

    assert "real.py" in paths
    assert "empty.py" not in paths


def test_crawl_nested_directories(tmp_path):
    src = tmp_path / "src" / "utils"
    src.mkdir(parents=True)
    (src / "helpers.py").write_text("def helper(): pass")
    (tmp_path / "main.py").write_text("from src.utils.helpers import helper")

    results = crawl_directory(str(tmp_path))
    paths = [r[0] for r in results]

    assert "main.py" in paths
    assert os.path.join("src", "utils", "helpers.py") in paths


def test_crawl_skip_dirs_constant_covers_common_cases():
    assert ".git" in SKIP_DIRS
    assert "node_modules" in SKIP_DIRS
    assert "__pycache__" in SKIP_DIRS
    assert ".venv" in SKIP_DIRS
