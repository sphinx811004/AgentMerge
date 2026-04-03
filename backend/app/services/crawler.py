"""
Repo crawler: clones a GitHub repo into a temp directory and walks all
non-binary, non-ignored files, returning (relative_path, content) pairs.
"""
import os
import tempfile

SKIP_DIRS = {
    ".git", ".venv", "venv", "node_modules", "__pycache__",
    ".mypy_cache", ".pytest_cache", "dist", "build", ".next",
    ".tox", "eggs", ".eggs",
}

BINARY_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".webp",
    ".pdf", ".zip", ".tar", ".gz", ".bz2", ".whl", ".egg",
    ".pyc", ".pyo", ".so", ".dll", ".exe", ".bin",
    ".db", ".sqlite", ".sqlite3",
    ".mp3", ".mp4", ".wav", ".avi",
    ".ttf", ".woff", ".woff2", ".eot",
}

TEXT_EXTENSIONS = {
    ".py", ".js", ".ts", ".tsx", ".jsx",
    ".go", ".rs", ".java", ".c", ".cpp", ".h", ".hpp",
    ".rb", ".php", ".cs", ".swift", ".kt",
    ".md", ".txt", ".rst", ".yaml", ".yml",
    ".json", ".toml", ".ini", ".cfg", ".env",
    ".html", ".css", ".scss", ".sass",
    ".sh", ".bash", ".zsh", ".fish",
    ".sql", ".graphql",
}

MAX_FILE_BYTES = 200_000  # skip files larger than 200 KB


def _is_text_file(file_path: str) -> bool:
    _, ext = os.path.splitext(file_path.lower())
    if ext in BINARY_EXTENSIONS:
        return False
    if ext in TEXT_EXTENSIONS:
        return True
    # Unknown extension: sniff for null bytes
    try:
        with open(file_path, "rb") as f:
            chunk = f.read(1024)
        return b"\x00" not in chunk
    except OSError:
        return False


def crawl_directory(root_path: str) -> list[tuple[str, str]]:
    """
    Walk `root_path` and return (relative_path, content) for every readable
    text file, skipping known binary/irrelevant directories.
    """
    results: list[tuple[str, str]] = []

    for dirpath, dirnames, filenames in os.walk(root_path):
        # Prune ignored dirs in-place so os.walk won't descend into them
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".")]

        for filename in filenames:
            full_path = os.path.join(dirpath, filename)
            rel_path = os.path.relpath(full_path, root_path)

            try:
                if os.path.getsize(full_path) > MAX_FILE_BYTES:
                    continue
            except OSError:
                continue

            if not _is_text_file(full_path):
                continue

            try:
                with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                if content.strip():
                    results.append((rel_path, content))
            except OSError:
                continue

    return results


def clone_and_crawl(github_url: str) -> tuple[list[tuple[str, str]], str]:
    """
    Clone `github_url` into a temp directory and crawl it.
    Returns (file_list, tmpdir_path).  Caller is responsible for cleanup.
    """
    from git import Repo as GitRepo

    tmpdir = tempfile.mkdtemp(prefix="agentmerge_")
    GitRepo.clone_from(github_url, tmpdir, depth=1)
    return crawl_directory(tmpdir), tmpdir
