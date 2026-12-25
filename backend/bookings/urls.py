from django.urls import path

from bookings.views import (
    BookingAvailabilityView,
    CustomerBookingCancelView,
    CustomerBookingListCreateView,
)


urlpatterns = [
    path('availability/', BookingAvailabilityView.as_view(), name='booking-availability'),
    path('', CustomerBookingListCreateView.as_view(), name='customer-bookings'),
    path('<int:pk>/cancel/', CustomerBookingCancelView.as_view(), name='customer-booking-cancel'),
]
