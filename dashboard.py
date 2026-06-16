"""Dashboard local (Flask) pour visualiser l'activite enregistree par tracker.py."""

import calendar
from datetime import datetime, date, timedelta

from flask import Flask, jsonify, render_template, request

import db

app = Flask(__name__)


def parse_date(date_str):
    if not date_str:
        return date.today()
    return datetime.strptime(date_str, "%Y-%m-%d").date()


def to_ts(d):
    return datetime(d.year, d.month, d.day).timestamp()


def day_bounds(d):
    return to_ts(d), to_ts(d + timedelta(days=1))


def week_bounds(d):
    start = d - timedelta(days=d.weekday())  # lundi
    return start, to_ts(start), to_ts(start + timedelta(days=7))


def month_bounds(d):
    start = d.replace(day=1)
    days_in_month = calendar.monthrange(d.year, d.month)[1]
    end = start + timedelta(days=days_in_month)
    return start, to_ts(start), to_ts(end), days_in_month


def aggregate_by(sessions, key):
    totals = {}
    for s in sessions:
        totals[s[key]] = totals.get(s[key], 0) + s["duration"]
    return totals


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/day")
def api_day():
    d = parse_date(request.args.get("date"))
    start_ts, end_ts = day_bounds(d)
    sessions = db.get_sessions_between(start_ts, end_ts)

    timeline = [
        {
            "app": s["app"],
            "title": s["title"],
            "category": s["category"],
            "start": s["start"],
            "end": s["end"],
            "duration": s["duration"],
        }
        for s in sessions
    ]

    return jsonify(
        {
            "date": d.isoformat(),
            "day_start": start_ts,
            "day_end": end_ts,
            "timeline": timeline,
            "by_category": aggregate_by(sessions, "category"),
            "by_app": aggregate_by(sessions, "app"),
            "total": sum(s["duration"] for s in sessions),
        }
    )


@app.route("/api/week")
def api_week():
    d = parse_date(request.args.get("date"))
    week_start, start_ts, end_ts = week_bounds(d)

    days = []
    for i in range(7):
        day_date = week_start + timedelta(days=i)
        day_start_ts, day_end_ts = day_bounds(day_date)
        day_sessions = db.get_sessions_between(day_start_ts, day_end_ts)
        days.append(
            {
                "date": day_date.isoformat(),
                "by_category": aggregate_by(day_sessions, "category"),
                "total": sum(s["duration"] for s in day_sessions),
            }
        )

    week_sessions = db.get_sessions_between(start_ts, end_ts)

    return jsonify(
        {
            "week_start": week_start.isoformat(),
            "days": days,
            "by_category": aggregate_by(week_sessions, "category"),
            "by_app": aggregate_by(week_sessions, "app"),
            "total": sum(s["duration"] for s in week_sessions),
        }
    )


@app.route("/api/month")
def api_month():
    d = parse_date(request.args.get("date"))
    month_start, start_ts, end_ts, days_in_month = month_bounds(d)

    days = []
    for i in range(days_in_month):
        day_date = month_start + timedelta(days=i)
        day_start_ts, day_end_ts = day_bounds(day_date)
        day_sessions = db.get_sessions_between(day_start_ts, day_end_ts)
        days.append(
            {
                "date": day_date.isoformat(),
                "total": sum(s["duration"] for s in day_sessions),
            }
        )

    month_sessions = db.get_sessions_between(start_ts, end_ts)

    return jsonify(
        {
            "month": month_start.strftime("%Y-%m"),
            "days": days,
            "by_category": aggregate_by(month_sessions, "category"),
            "by_app": aggregate_by(month_sessions, "app"),
            "total": sum(s["duration"] for s in month_sessions),
        }
    )


if __name__ == "__main__":
    db.init_db()
    app.run(port=5050, debug=False)
