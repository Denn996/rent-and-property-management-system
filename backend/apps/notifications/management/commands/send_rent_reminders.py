from django.core.management.base import BaseCommand
from apps.notifications.tasks import process_rent_reminders


class Command(BaseCommand):
    help = 'Send automated Africa\'s Talking SMS reminders for upcoming and overdue rent'

    def handle(self, *args, **options):
        count = process_rent_reminders()
        self.stdout.write(self.style.SUCCESS(f'Successfully sent {count} rent reminder SMS(s).'))
