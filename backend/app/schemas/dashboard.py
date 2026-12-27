from datetime import date, time
from typing import Optional

from pydantic import BaseModel

from app.schemas.calendar import CalendarEventOut


class DashboardTaskItem(BaseModel):
    id: int
    title: str
    status: str
    priority: str
    category: Optional[str] = None
    due_date: Optional[date] = None
    due_time: Optional[time] = None


class DashboardTasksSummary(BaseModel):
    items: list[DashboardTaskItem]
    pending_count: int
    completed_today_count: int


class DashboardHabitItem(BaseModel):
    id: int
    title: str
    frequency_type: str
    target_per_day: int
    icon: str
    color: str
    completed_on_date: bool
    completed_count_on_date: int


class DashboardHabitsSummary(BaseModel):
    items: list[DashboardHabitItem]
    completed_count: int
    total_count: int


class DashboardGardenSummary(BaseModel):
    total_points: int
    tree_stage: int
    stage_name: str
    next_stage_points: Optional[int] = None


class DashboardConsistencyPoint(BaseModel):
    date: date
    day: str
    habits_completed: int
    tasks_completed: int
    score: int


class DashboardWellnessToday(BaseModel):
    has_mood_checkin: bool = False
    mindfulness_minutes_today: int = 0
    breathing_sessions_today: int = 0


class DashboardSummaryOut(BaseModel):
    date: date
    timezone: str
    week_start_day: str
    time_format: str
    daily_water_goal_ml: int
    water_today_ml: int = 0
    wellness_today: DashboardWellnessToday = DashboardWellnessToday()
    tasks_today: DashboardTasksSummary
    habits_today: DashboardHabitsSummary
    events_today: list[CalendarEventOut]
    garden: DashboardGardenSummary
    weekly_consistency: list[DashboardConsistencyPoint]
