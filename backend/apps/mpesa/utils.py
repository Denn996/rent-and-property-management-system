import base64
from datetime import datetime
from django.conf import settings


def get_timestamp():
    return datetime.now().strftime('%Y%m%d%H%M%S')


def generate_password(timestamp):
    raw_str = f"{settings.MPESA_SHORTCODE}{settings.MPESA_PASSKEY}{timestamp}"
    return base64.b64encode(raw_str.encode()).decode('utf-8')


def format_phone_number(phone_number):
    phone = str(phone_number).strip().replace('+', '').replace(' ', '')
    if phone.startswith('0'):
        return '254' + phone[1:]
    if phone.startswith('7') or phone.startswith('1'):
        return '254' + phone
    return phone
