"""
Semantic chunker: splits source files into meaningful chunks.

Strategy (in priority order):
  1. Python  → AST-level function/class boundaries
  2. JS/TS   → regex-level function/class/arrow-function boundaries
  3. Fallback → sliding window of ~500 tokens with 50-token overlap
"""
import ast
import os
import re

LANGUAGE_MAP = {
    ".py": "python",
    ".js": "javascript",
    ".jsx": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".go": "go",
    ".rs": "rust",
    ".java": "java",
    ".rb": "ruby",
    ".php": "php",
    ".cs": "csharp",
    ".cpp": "cpp",
    ".c": "c",
    ".h": "c",
    ".hpp": "cpp",
    ".swift": "swift",
    ".kt": "kotlin",
    ".sql": "sql",
    ".sh": "bash",
    ".bash": "bash",
    ".md": "markdown",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".json": "json",
    ".toml": "toml",
    ".html": "html",
    ".css": "css",
}

WINDOW_TOKENS = 500
OVERLAP_TOKENS = 50


def _detect_language(file_path: str) -> str:
    _, ext = os.path.splitext(file_path.lower())
    return LANGUAGE_MAP.get(ext, "text")


def _make_chunk(text: str, file_path: str, start_line: int, end_line: int, language: str) -> dict:
    return {
        "text": text.strip(),
        "file_path": file_path,
        "start_line": start_line,
        "end_line": end_line,
        "language": language,
    }


# ---------------------------------------------------------------------------
# Python — AST-based
# ---------------------------------------------------------------------------

def _chunk_python(file_path: str, content: str) -> list[dict]:
    lines = content.splitlines()
    try:
        tree = ast.parse(content)
    except SyntaxError:
        return _chunk_sliding_window(file_path, content, "python")

    chunks: list[dict] = []
    top_level = [n for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))]

    # Only keep top-level and first-level methods to avoid over-splitting
    seen_lines: set[int] = set()
    for node in sorted(top_level, key=lambda n: n.lineno):
        start = node.lineno
        end = node.end_lineno or start
        if start in seen_lines:
            continue
        seen_lines.update(range(start, end + 1))
        chunk_lines = lines[start - 1:end]
        text = "\n".join(chunk_lines)
        if text.strip():
            chunks.append(_make_chunk(text, file_path, start, end, "python"))

    # Capture module-level code not inside any function/class
    covered: set[int] = set()
    for c in chunks:
        covered.update(range(c["start_line"], c["end_line"] + 1))

    module_lines: list[tuple[int, str]] = [
        (i + 1, line) for i, line in enumerate(lines) if (i + 1) not in covered
    ]
    if module_lines:
        text = "\n".join(l for _, l in module_lines)
        if text.strip():
            chunks.append(_make_chunk(text, file_path, module_lines[0][0], module_lines[-1][0], "python"))

    return chunks if chunks else _chunk_sliding_window(file_path, content, "python")


# ---------------------------------------------------------------------------
# JS/TS — regex-based
# ---------------------------------------------------------------------------

_JS_BOUNDARY = re.compile(
    r"^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\s+\w+|class\s+\w+|const\s+\w+\s*=\s*(?:async\s+)?\(?)",
    re.MULTILINE,
)


def _chunk_js_ts(file_path: str, content: str, language: str) -> list[dict]:
    lines = content.splitlines()
    matches = list(_JS_BOUNDARY.finditer(content))
    if not matches:
        return _chunk_sliding_window(file_path, content, language)

    # Convert char offsets to line numbers
    boundary_lines: list[int] = []
    for m in matches:
        line_no = content[: m.start()].count("\n") + 1
        boundary_lines.append(line_no)

    chunks: list[dict] = []
    for i, start in enumerate(boundary_lines):
        end = (boundary_lines[i + 1] - 1) if i + 1 < len(boundary_lines) else len(lines)
        chunk_lines = lines[start - 1:end]
        text = "\n".join(chunk_lines)
        if text.strip():
            chunks.append(_make_chunk(text, file_path, start, end, language))

    return chunks if chunks else _chunk_sliding_window(file_path, content, language)


# ---------------------------------------------------------------------------
# Sliding window fallback
# ---------------------------------------------------------------------------

def _approx_tokens(text: str) -> int:
    """Rough token count: ~4 chars per token."""
    return max(1, len(text) // 4)


def _chunk_sliding_window(file_path: str, content: str, language: str) -> list[dict]:
    lines = content.splitlines()
    if not lines:
        return []

    chunks: list[dict] = []
    window: list[str] = []
    window_start = 1
    token_count = 0

    for i, line in enumerate(lines, start=1):
        line_tokens = _approx_tokens(line)
        window.append(line)
        token_count += line_tokens

        if token_count >= WINDOW_TOKENS:
            text = "\n".join(window)
            chunks.append(_make_chunk(text, file_path, window_start, i, language))

            # Keep overlap: drop lines from the front until we're under OVERLAP_TOKENS
            overlap_tokens = 0
            drop_until = len(window)
            for j in range(len(window) - 1, -1, -1):
                overlap_tokens += _approx_tokens(window[j])
                if overlap_tokens >= OVERLAP_TOKENS:
                    drop_until = j
                    break

            window = window[drop_until:]
            window_start = i - len(window) + 1
            token_count = sum(_approx_tokens(l) for l in window)

    if window:
        text = "\n".join(window)
        if text.strip():
            chunks.append(_make_chunk(text, file_path, window_start, len(lines), language))

    return chunks


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def chunk_file(file_path: str, content: str) -> list[dict]:
    """
    Split `content` into semantic chunks.  Returns a list of chunk dicts,
    each with keys: text, file_path, start_line, end_line, language.
    """
    if not content.strip():
        return []

    language = _detect_language(file_path)

    if language == "python":
        return _chunk_python(file_path, content)
    if language in ("javascript", "typescript"):
        return _chunk_js_ts(file_path, content, language)
    return _chunk_sliding_window(file_path, content, language)
