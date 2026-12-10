from django.urls import path
from .views import TriggerRemindersView

urlpatterns = [
    path('send-reminders/', TriggerRemindersView.as_view(), name='send-reminders'),
    path('remind/', TriggerRemindersView.as_view(), name='send-reminders-compatible'),
]
