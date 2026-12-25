from django.urls import path

from dashboard.views import (
    AdminBookingActionView,
    AdminBookingListView,
    AdminCategoryDetailView,
    AdminCategoryListCreateView,
    AdminDashboardOverviewView,
    AdminServiceDetailView,
    AdminServiceImageDetailView,
    AdminServiceImageListCreateView,
    AdminServiceListCreateView,
    AdminUserListView,
    AdminUserStatusView,
)


urlpatterns = [
    path('overview/', AdminDashboardOverviewView.as_view(), name='admin-dashboard-overview'),
    path('categories/', AdminCategoryListCreateView.as_view(), name='admin-categories'),
    path('categories/<int:pk>/', AdminCategoryDetailView.as_view(), name='admin-category-detail'),
    path('services/', AdminServiceListCreateView.as_view(), name='admin-services'),
    path('services/<int:pk>/', AdminServiceDetailView.as_view(), name='admin-service-detail'),
    path(
        'services/<int:service_id>/images/',
        AdminServiceImageListCreateView.as_view(),
        name='admin-service-images',
    ),
    path(
        'services/<int:service_id>/images/<int:image_id>/',
        AdminServiceImageDetailView.as_view(),
        name='admin-service-image-detail',
    ),
    path('bookings/', AdminBookingListView.as_view(), name='admin-bookings'),
    path(
        'bookings/<int:pk>/action/',
        AdminBookingActionView.as_view(),
        name='admin-booking-action',
    ),
    path('users/', AdminUserListView.as_view(), name='admin-users'),
    path('users/<int:pk>/status/', AdminUserStatusView.as_view(), name='admin-user-status'),
]
