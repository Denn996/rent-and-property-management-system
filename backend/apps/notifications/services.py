import africastalking
from django.conf import settings


def format_international_phone(phone_number):
    phone = str(phone_number).strip().replace(' ', '')
    if phone.startswith('0'):
        return '+254' + phone[1:]
    if phone.startswith('254'):
        return '+' + phone
    return phone


class SMSService:
    def __init__(self):
        self.configured = bool(settings.AT_API_KEY)
        if self.configured:
            africastalking.initialize(settings.AT_USERNAME, settings.AT_API_KEY)
            self.sms = africastalking.SMS
        else:
            self.sms = None

    def send_sms(self, phone_number, message):
        if not phone_number:
            return None
        recipient = format_international_phone(phone_number)
        if not self.configured or not self.sms:
            print(f"[SMS Simulation -> {recipient}]: {message}")
            return {"status": "simulated", "recipient": recipient}
        return self.sms.send(message, [recipient])
