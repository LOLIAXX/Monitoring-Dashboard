from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class MonitoringSiteAccessCreate(BaseModel):
    monitoring_site_id: int = Field(gt=0)
    site_name: str = Field(min_length=1, max_length=255)
    access_level: str = Field(default="viewer", pattern="^(viewer|analyst|manager)$")
    is_default: bool = False


class MonitoringSiteAccessRead(BaseModel):
    user_id: int
    monitoring_site_id: int
    site_name: str
    access_level: str
    is_default: bool
    granted_at: datetime

    model_config = ConfigDict(from_attributes=True)
