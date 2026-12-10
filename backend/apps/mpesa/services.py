import requests
from requests.auth import HTTPBasicAuth
from django.conf import settings
from .utils import get_timestamp, generate_password, format_phone_number


class DarajaClient:
    def __init__(self):
        if settings.MPESA_ENVIRONMENT == 'production':
            self.base_url = 'https://api.safaricom.co.ke'
        else:
            self.base_url = 'https://sandbox.safaricom.co.ke'

    def has_credentials(self):
        return bool(settings.MPESA_CONSUMER_KEY and settings.MPESA_CONSUMER_SECRET)

    def get_access_token(self):
        url = f"{self.base_url}/oauth/v1/generate?grant_type=client_credentials"
        response = requests.get(
            url,
            auth=HTTPBasicAuth(settings.MPESA_CONSUMER_KEY, settings.MPESA_CONSUMER_SECRET),
            timeout=15
        )
        response.raise_for_status()
        return response.json().get('access_token')

    def trigger_stk_push(self, phone_number, amount, account_reference, transaction_desc="Rent Payment"):
        access_token = self.get_access_token()
        timestamp = get_timestamp()
        password = generate_password(timestamp)
        formatted_phone = format_phone_number(phone_number)

        url = f"{self.base_url}/mpesa/stkpush/v1/processrequest"
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json',
        }
        payload = {
            "BusinessShortCode": settings.MPESA_SHORTCODE,
            "Password": password,
            "Timestamp": timestamp,
            "TransactionType": "CustomerPayBillOnline",
            "Amount": int(amount),
            "PartyA": formatted_phone,
            "PartyB": settings.MPESA_SHORTCODE,
            "PhoneNumber": formatted_phone,
            "CallBackURL": settings.MPESA_CALLBACK_URL,
            "AccountReference": str(account_reference)[:12],  # Max 12 chars (e.g., Unique Room Number)
            "TransactionDesc": str(transaction_desc)[:13],
        }

        response = requests.post(url, json=payload, headers=headers, timeout=15)
        return response.json()

    def query_stk_status(self, checkout_request_id):
        access_token = self.get_access_token()
        timestamp = get_timestamp()
        password = generate_password(timestamp)
        url = f"{self.base_url}/mpesa/stkpushquery/v1/query"
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json',
        }
        payload = {
            "BusinessShortCode": settings.MPESA_SHORTCODE,
            "Password": password,
            "Timestamp": timestamp,
            "CheckoutRequestID": checkout_request_id,
        }
        response = requests.post(url, json=payload, headers=headers, timeout=15)
        return response.json()

    def register_c2b_urls(self, validation_url, confirmation_url, response_type="Completed"):
        access_token = self.get_access_token()
        url = f"{self.base_url}/mpesa/c2b/v1/registerurl"
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json',
        }
        payload = {
            "ShortCode": settings.MPESA_SHORTCODE,
            "ResponseType": response_type,
            "ConfirmationURL": confirmation_url,
            "ValidationURL": validation_url,
        }
        response = requests.post(url, json=payload, headers=headers, timeout=15)
        return response.json()

    def simulate_c2b(self, phone_number, amount, bill_ref_number):
        access_token = self.get_access_token()
        url = f"{self.base_url}/mpesa/c2b/v1/simulate"
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json',
        }
        payload = {
            "ShortCode": settings.MPESA_SHORTCODE,
            "CommandID": "CustomerPayBillOnline",
            "Amount": int(amount),
            "Msisdn": format_phone_number(phone_number),
            "BillRefNumber": str(bill_ref_number)[:20],
        }
        response = requests.post(url, json=payload, headers=headers, timeout=15)
        return response.json()
