import sqlite3
from pathlib import Path

DB_DIR = Path.home() / ".ousuisje"
DB_PATH = DB_DIR / "activity.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    app TEXT NOT NULL,
    title TEXT,
    category TEXT NOT NULL,
    start_time REAL NOT NULL,
    end_time REAL NOT NULL,
    duration_sec REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_time ON sessions(start_time, end_time);
"""


def get_connection():
    DB_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_connection()
    conn.executescript(SCHEMA)
    conn.commit()
    conn.close()


def start_session(app, title, category, start_time):
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO sessions (app, title, category, start_time, end_time, duration_sec) "
        "VALUES (?, ?, ?, ?, ?, 0)",
        (app, title, category, start_time, start_time),
    )
    conn.commit()
    session_id = cur.lastrowid
    conn.close()
    return session_id


def extend_session(session_id, end_time):
    conn = get_connection()
    conn.execute(
        "UPDATE sessions SET end_time = ?, duration_sec = ? - start_time WHERE id = ?",
        (end_time, end_time, session_id),
    )
    conn.commit()
    conn.close()


def get_sessions_between(start_ts, end_ts):
    """Sessions overlapping [start_ts, end_ts), clipped to that window."""
    conn = get_connection()
    rows = conn.execute(
        "SELECT app, title, category, start_time, end_time FROM sessions "
        "WHERE start_time < ? AND end_time > ? ORDER BY start_time",
        (end_ts, start_ts),
    ).fetchall()
    conn.close()

    results = []
    for row in rows:
        s = max(row["start_time"], start_ts)
        e = min(row["end_time"], end_ts)
        duration = max(0.0, e - s)
        if duration <= 0:
            continue
        results.append(
            {
                "app": row["app"],
                "title": row["title"],
                "category": row["category"],
                "start": s,
                "end": e,
                "duration": duration,
            }
        )
    return results
