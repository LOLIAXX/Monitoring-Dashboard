"""Idempotently configure the existing Aris Team account and access scope."""

from __future__ import annotations

import argparse

from sqlalchemy import func

from app.db.database import SessionLocal
from app.db.seed import run_seed
from app.models.factory import Factory, UserFactoryAccess
from app.models.role import Role, UserRole
from app.models.user import User
from app.schemas.monitoring_access import MonitoringSiteAccessCreate
from app.services.monitoring_access import assign_user_monitoring_site


def configure(
    *,
    email: str,
    factory_code: str,
    monitoring_site_id: int,
    site_name: str,
) -> None:
    db = SessionLocal()
    try:
        run_seed(db)
        user = (
            db.query(User)
            .filter(func.lower(User.email) == email.strip().lower())
            .first()
        )
        if user is None:
            raise RuntimeError(f"User not found: {email}")
        factory = db.query(Factory).filter(Factory.code == factory_code).first()
        if factory is None:
            raise RuntimeError(f"Factory not found: {factory_code}")
        role = db.query(Role).filter(Role.name == "Aris Team").first()
        if role is None:
            raise RuntimeError("Aris Team role was not seeded")

        user.is_superuser = False
        db.query(UserRole).filter(UserRole.user_id == user.id).delete()
        db.add(UserRole(user_id=user.id, role_id=role.id))

        factory_access = (
            db.query(UserFactoryAccess)
            .filter_by(user_id=user.id, factory_id=factory.id)
            .first()
        )
        if factory_access is None:
            factory_access = UserFactoryAccess(
                user_id=user.id,
                factory_id=factory.id,
                access_level="viewer",
                is_default=True,
            )
            db.add(factory_access)
        else:
            factory_access.access_level = "viewer"
            factory_access.is_default = True
        db.commit()

        assign_user_monitoring_site(
            db,
            user_id=user.id,
            data=MonitoringSiteAccessCreate(
                monitoring_site_id=monitoring_site_id,
                site_name=site_name,
                access_level="viewer",
                is_default=True,
            ),
            granted_by_id=None,
        )
        print(
            {
                "user_id": user.id,
                "email": user.email,
                "role": role.name,
                "factory": factory.name,
                "monitoring_site_id": monitoring_site_id,
                "site_name": site_name,
            }
        )
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--email", default="Aris@solico-group.ir")
    parser.add_argument("--factory-code", default="AMOL_DAIRY_KALLEH")
    parser.add_argument("--monitoring-site-id", type=int, default=47)
    parser.add_argument("--site-name", default="Aris")
    args = parser.parse_args()
    configure(
        email=args.email,
        factory_code=args.factory_code,
        monitoring_site_id=args.monitoring_site_id,
        site_name=args.site_name,
    )


if __name__ == "__main__":
    main()
