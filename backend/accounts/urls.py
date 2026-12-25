from django.urls import path
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie

from accounts.views import (
    AdministratorAccessView,
    CsrfTokenView,
    CustomerAccessView,
    CustomerRegistrationView,
    LoginView,
    LogoutView,
    PasswordChangeView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    RefreshTokenView,
    UserProfileView,
)


urlpatterns = [
    path(
        'csrf/',
        never_cache(ensure_csrf_cookie(CsrfTokenView.as_view())),
        name='auth-csrf',
    ),
    path('register/', CustomerRegistrationView.as_view(), name='auth-register'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('token/refresh/', RefreshTokenView.as_view(), name='auth-token-refresh'),
    path('me/', UserProfileView.as_view(), name='auth-profile'),
    path('password/change/', PasswordChangeView.as_view(), name='auth-password-change'),
    path('password/reset/', PasswordResetRequestView.as_view(), name='auth-password-reset'),
    path(
        'password/reset/confirm/',
        PasswordResetConfirmView.as_view(),
        name='auth-password-reset-confirm',
    ),
    path('customer/access/', CustomerAccessView.as_view(), name='auth-customer-access'),
    path('admin/access/', AdministratorAccessView.as_view(), name='auth-admin-access'),
]
