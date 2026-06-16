"""Daemon de suivi d'activite macOS: app/fenetre active + categorie, stockes en SQLite."""

import time
import traceback
from pathlib import Path

from Quartz import (
    CGEventSourceSecondsSinceLastEventType,
    CGWindowListCopyWindowInfo,
    kCGAnyInputEventType,
    kCGEventSourceStateHIDSystemState,
    kCGNullWindowID,
    kCGWindowListOptionOnScreenOnly,
)

import db
from categories import categorize

POLL_INTERVAL = 5  # secondes
IDLE_THRESHOLD = 120  # secondes sans interaction -> session fermee

LOG_PATH = Path.home() / ".ousuisje" / "tracker.log"


def log(message):
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(LOG_PATH, "a", encoding="utf-8") as f:
        f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {message}\n")


def get_idle_seconds():
    return CGEventSourceSecondsSinceLastEventType(
        kCGEventSourceStateHIDSystemState, kCGAnyInputEventType
    )


def get_frontmost_window():
    """Retourne (app_name, pid, window_title) depuis le WindowServer directement."""
    window_list = CGWindowListCopyWindowInfo(
        kCGWindowListOptionOnScreenOnly, kCGNullWindowID
    )
    for window in window_list:
        if window.get("kCGWindowLayer", 1) != 0:
            continue
        if not window.get("kCGWindowIsOnscreen", False):
            continue
        owner = window.get("kCGWindowOwnerName", "") or ""
        pid = window.get("kCGWindowOwnerPID", 0)
        title = window.get("kCGWindowName", "") or ""
        if owner and pid:
            return owner, pid, title
    return None, None, ""


def run():
    db.init_db()
    log("tracker demarre")

    current_session_id = None
    current_key = None  # (app, title, category)
    is_idle = False

    while True:
        try:
            now = time.time()
            idle_seconds = get_idle_seconds()

            if idle_seconds >= IDLE_THRESHOLD:
                if current_session_id is not None:
                    # cloture la session au dernier instant d'activite connu
                    db.extend_session(current_session_id, now - idle_seconds)
                    current_session_id = None
                    current_key = None
                is_idle = True
            else:
                app_name, pid, title = get_frontmost_window()
                category = categorize(app_name, title)
                key = (app_name, title, category)

                if is_idle or current_session_id is None or key != current_key:
                    if current_session_id is not None:
                        db.extend_session(current_session_id, now)
                    current_session_id = db.start_session(
                        app_name, title, category, now
                    )
                    current_key = key
                else:
                    db.extend_session(current_session_id, now)

                is_idle = False
        except Exception:
            log("erreur:\n" + traceback.format_exc())

        time.sleep(POLL_INTERVAL)


if __name__ == "__main__":
    run()
