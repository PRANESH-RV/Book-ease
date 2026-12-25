import logging
import smtplib

from django.conf import settings
from django.core.mail import send_mail

from bookings.models import Booking


logger = logging.getLogger('bookings')


def send_booking_confirmation_email(booking_id):
    booking = Booking.objects.select_related('customer', 'service').get(pk=booking_id)
    time_line = (
        f" at {booking.start_time.strftime('%H:%M')}"
        if booking.start_time
        else ''
    )
    try:
        send_mail(
            subject=f'Booking confirmed: {booking.reference}',
            message=(
                f"Hello {booking.customer.full_name},\n\n"
                f"Your booking at {booking.service.business_name} is confirmed.\n"
                f"Reference: {booking.reference}\n"
                f"Date: {booking.start_date.isoformat()}{time_line}\n"
                f"Total: {booking.total_price} {booking.currency}\n\n"
                'You can view or cancel eligible bookings from your BookEase account.'
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[booking.customer.email],
            fail_silently=False,
        )
    except (OSError, smtplib.SMTPException):
        logger.exception('Booking confirmation email delivery failed for booking %s.', booking.reference)
