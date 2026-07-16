"""Export a Grafana 13 dashboard resource from the local SQLite store."""

from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path


DEFAULT_GRAFANA_DB = Path(r"C:\Program Files\GrafanaLabs\grafana\data\grafana.db")


def export_dashboard(*, uid: str, output: Path, database: Path) -> None:
    connection = sqlite3.connect(f"file:{database.as_posix()}?mode=ro", uri=True)
    try:
        row = connection.execute(
            "select value from resource where resource = 'dashboards' and name = ?",
            (uid,),
        ).fetchone()
    finally:
        connection.close()
    if row is None:
        raise RuntimeError(f"Grafana dashboard resource not found: {uid}")
    payload = json.loads(row[0])
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print({"uid": uid, "title": payload.get("spec", {}).get("title"), "output": str(output)})


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--uid", default="adddncv")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--database", type=Path, default=DEFAULT_GRAFANA_DB)
    args = parser.parse_args()
    export_dashboard(uid=args.uid, output=args.output, database=args.database)


if __name__ == "__main__":
    main()
