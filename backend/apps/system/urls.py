from django.urls import path
from .views import (
    SettingsView,
    ChangePinView,
    StaffListCreateView,
    StaffDeleteView,
)

urlpatterns = [
    path("settings/", SettingsView.as_view(), name="settings"),
    path("settings/change-pin/", ChangePinView.as_view(), name="change-pin"),
    path("settings/staff/", StaffListCreateView.as_view(), name="staff"),
    path("settings/staff/<int:staff_id>/", StaffDeleteView.as_view(), name="delete-staff"),
]