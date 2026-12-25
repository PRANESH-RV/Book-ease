from django.core.management.base import BaseCommand
from django.db import transaction

from services_app.models import Category


class Command(BaseCommand):
    help = "Create the three supported production service categories if they do not exist."

    @transaction.atomic
    def handle(self, *args, **options):
        categories = [
            (
                Category.Code.BARBER_SHOP,
                "Barber Shop",
                "Barber shops and grooming services.",
            ),
            (
                Category.Code.HOTEL,
                "Hotel",
                "Hotels and room reservations.",
            ),
            (
                Category.Code.FUNCTION_HALL,
                "Function Hall",
                "Event venues and function halls.",
            ),
        ]

        created_count = 0
        for code, name, description in categories:
            _, created = Category.objects.update_or_create(
                code=code,
                defaults={"name": name, "description": description},
            )
            created_count += int(created)

        self.stdout.write(
            self.style.SUCCESS(
                f"Production categories are ready ({created_count} newly created)."
            )
        )
