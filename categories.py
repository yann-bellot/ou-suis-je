import json
import re
from pathlib import Path

CONFIG_PATH = Path(__file__).parent / "categories.json"

_cache = None
_cache_mtime = None


def load_categories():
    global _cache, _cache_mtime
    mtime = CONFIG_PATH.stat().st_mtime
    if _cache is None or mtime != _cache_mtime:
        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        data["_compiled_patterns"] = [
            (re.compile(p["pattern"], re.IGNORECASE), p["label"])
            for p in data.get("chrome_patterns", [])
        ]
        _cache = data
        _cache_mtime = mtime
    return _cache


def categorize(app, title):
    config = load_categories()
    if app in config.get("chrome_apps", []):
        for pattern, label in config["_compiled_patterns"]:
            if pattern.search(title or ""):
                return f"Chrome/{label}"
        return f"Chrome/{config.get('chrome_default', 'Autre')}"
    return app or "Inconnu"
