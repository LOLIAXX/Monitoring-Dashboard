"""Read-only audit of the records needed for Aris-scoped access setup."""

import json
import sqlite3
from pathlib import Path
from urllib.parse import urlsplit

from sqlalchemy import or_, text

from app.core.config import settings
from app.db.database import SessionLocal
from app.db.monitoring_database import monitoring_db_session
from app.models.access import UserSiteAccess
from app.models.company import Site
from app.models.factory import Factory, UserFactoryAccess
from app.models.role import Role
from app.models.user import User
from app.services.grafana import get_grafana_dashboard_directory


def main() -> None:
    app_url = urlsplit(settings.DATABASE_URL.replace("+psycopg2", ""))
    monitoring_url = urlsplit(
        (settings.MONITORING_DATABASE_URL or "").replace("+psycopg2", "")
    )
    print(
        "CONFIG",
        {
            "app_db": app_url.path.lstrip("/"),
            "app_host": app_url.hostname,
            "monitoring_configured": bool(settings.MONITORING_DATABASE_URL),
            "monitoring_db": monitoring_url.path.lstrip("/") or None,
            "grafana_configured": bool(settings.GRAFANA_URL and settings.GRAFANA_TOKEN),
            "grafana_url": settings.GRAFANA_URL,
        },
    )

    db = SessionLocal()
    try:
        users = (
            db.query(User)
            .filter(or_(User.email.ilike("%aris%"), User.full_name.ilike("%aris%")))
            .all()
        )
        user_ids = [user.id for user in users]
        print(
            "USERS",
            [(u.id, u.email, u.full_name, u.is_superuser) for u in users],
        )
        print(
            "USER_ROLES",
            [
                (u.id, [assignment.role.name for assignment in u.user_roles])
                for u in users
            ],
        )
        print(
            "ROLES",
            [(r.id, r.name) for r in db.query(Role).filter(Role.name.ilike("%aris%")).all()],
        )
        print(
            "FACTORIES",
            [
                (f.id, f.code, f.name)
                for f in db.query(Factory).filter(Factory.name.ilike("%Kalleh%")).all()
            ],
        )
        print(
            "APP_SITES",
            [
                (site.id, site.name, site.company_id)
                for site in db.query(Site).filter(Site.name.ilike("%aris%")).all()
            ],
        )
        print(
            "FACTORY_ACCESS",
            [
                (a.user_id, a.factory_id, a.access_level, a.is_default)
                for a in db.query(UserFactoryAccess)
                .filter(UserFactoryAccess.user_id.in_(user_ids))
                .all()
            ]
            if user_ids
            else [],
        )
        print(
            "SITE_ACCESS",
            [
                (a.user_id, a.site_id, a.access_level)
                for a in db.query(UserSiteAccess)
                .filter(UserSiteAccess.user_id.in_(user_ids))
                .all()
            ]
            if user_ids
            else [],
        )
    finally:
        db.close()

    with monitoring_db_session() as monitoring_db:
        print("MONITORING_AVAILABLE", monitoring_db is not None)
        rows = []
        if monitoring_db is not None:
            rows = monitoring_db.execute(
                text(
                    "select id, site_name, description, location "
                    "from public.sites "
                    "where lower(site_name) like '%aris%' "
                    "order by id"
                )
            ).fetchall()
        print("ARIS_MONITORING_SITES", [tuple(row) for row in rows])

    directory = get_grafana_dashboard_directory(force_refresh=True)
    print(
        "GRAFANA",
        {
            "configured": directory.get("configured"),
            "reachable": directory.get("reachable"),
            "message": directory.get("message"),
        },
    )
    print(
        "ARIS_DASHBOARDS",
        [
            (item.get("uid"), item.get("title"), item.get("url"), item.get("tags"))
            for item in directory.get("items", [])
            if "aris" in item.get("title", "").lower()
            or any("aris" in tag.lower() for tag in item.get("tags", []))
        ],
    )

    grafana_db_path = Path(r"C:\Program Files\GrafanaLabs\grafana\data\grafana.db")
    if grafana_db_path.exists():
        connection = sqlite3.connect(f"file:{grafana_db_path.as_posix()}?mode=ro", uri=True)
        try:
            grafana_tables = [
                row[0]
                for row in connection.execute(
                    "select name from sqlite_master where type = 'table' "
                    "and (lower(name) like '%dashboard%' or lower(name) like '%resource%') "
                    "order by name"
                ).fetchall()
            ]
            print("GRAFANA_RELEVANT_TABLES", grafana_tables)
            print(
                "GRAFANA_RESOURCE_COLUMNS",
                [tuple(row) for row in connection.execute("pragma table_info(resource)").fetchall()],
            )
            resource_count = connection.execute("select count(*) from resource").fetchone()[0]
            print("GRAFANA_RESOURCE_COUNT", resource_count)
            print(
                "GRAFANA_RESOURCE_TYPES",
                connection.execute(
                    'select "group", resource, count(*) from resource '
                    'group by "group", resource order by "group", resource'
                ).fetchall(),
            )
            print(
                "GRAFANA_DASHBOARD_RESOURCES",
                connection.execute(
                    "select name, namespace, folder, length(value) from resource "
                    "where lower(resource) like '%dashboard%' order by name"
                ).fetchall(),
            )
            resource_dashboards = []
            for resource_name, resource_value in connection.execute(
                "select name, value from resource "
                "where resource = 'dashboards' order by name"
            ).fetchall():
                payload = json.loads(resource_value)
                spec = payload.get("spec", payload)
                title = spec.get("title") if isinstance(spec, dict) else None
                resource_dashboards.append((resource_name, title))
            print("ALL_GRAFANA_RESOURCE_DASHBOARDS", resource_dashboards)
            print(
                "ARIS_GRAFANA_RESOURCE_DASHBOARDS",
                [row for row in resource_dashboards if "aris" in str(row[1]).lower()],
            )
            for resource_name, resource_value in connection.execute(
                "select name, value from resource where resource = 'dashboards' and name = 'adddncv'"
            ).fetchall():
                payload = json.loads(resource_value)
                spec = payload.get("spec", {})
                panels = spec.get("panels", []) if isinstance(spec, dict) else []
                print(
                    "ARIS_GRAFANA_PANELS",
                    [
                        (
                            panel.get("id"),
                            panel.get("title"),
                            panel.get("type"),
                            len(panel.get("targets", [])),
                        )
                        for panel in panels
                        if isinstance(panel, dict)
                    ],
                )
            dashboard_rows = connection.execute(
                "select uid, title, data from dashboard "
                "where is_folder = 0 and lower(title) like '%aris%' order by title"
            ).fetchall()
            print(
                "ARIS_GRAFANA_DB_DASHBOARDS",
                [
                    (
                        uid,
                        title,
                        len(json.loads(data).get("panels", [])),
                        json.loads(data).get("tags", []),
                    )
                    for uid, title, data in dashboard_rows
                ],
            )
            all_dashboards = connection.execute(
                "select uid, title from dashboard where is_folder = 0 order by title"
            ).fetchall()
            print("ALL_GRAFANA_DB_DASHBOARDS", all_dashboards)
        finally:
            connection.close()


if __name__ == "__main__":
    main()
