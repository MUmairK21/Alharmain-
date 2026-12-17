from django.urls import path

from .views import (
    RegistrationStatusView,
    OwnerRegistrationView,
    LoginView,
    StaffRegistrationView,
    LoginUsersView,
    ForgotPinView,
)

urlpatterns = [
    path("registration-status/", RegistrationStatusView.as_view(), name="registration-status"),
    path("register-shop/", OwnerRegistrationView.as_view(), name="register-shop"),
    path("users/", LoginUsersView.as_view(), name="login-users"),
    path("login/", LoginView.as_view(), name="login"),
    path("register-staff/", StaffRegistrationView.as_view(), name="register-staff"),
    path("forgot-pin/", ForgotPinView.as_view(), name="forgot-pin"),
]
