# Example: backend/apps/users/apps.py
from django.apps import AppConfig

class UsersConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.users'  # Repeat for apps.properties, apps.billing, apps.mpesa, apps.notifications
