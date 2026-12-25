import re

from django.core.exceptions import ValidationError


def validate_phone_number(value):
    if not value:
        return
    if not re.fullmatch(r'\+?[0-9][0-9\s().-]*', value):
        raise ValidationError('Enter a valid phone number.')

    digits = re.sub(r'\D', '', value)
    if not 7 <= len(digits) <= 15:
        raise ValidationError('Phone numbers must contain 7 to 15 digits.')
