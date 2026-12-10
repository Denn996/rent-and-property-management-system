import re
from decimal import Decimal, InvalidOperation


RECEIPT_PATTERNS = [
    re.compile(r'\b([A-Z0-9]{8,12})\s+Confirmed\b', re.IGNORECASE),
    re.compile(r'\b(?:Ref|Receipt|Code|TransID)[:\s#]+([A-Z0-9]{8,12})\b', re.IGNORECASE),
]
AMOUNT_PATTERN = re.compile(
    r'(?:Ksh|KES)\.?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)',
    re.IGNORECASE,
)
PHONE_PATTERN = re.compile(r'(?:\+?254|0)[17]\d{8}')
ACCOUNT_REF_PATTERNS = [
    re.compile(r'\bfor\s+account\s+([A-Za-z0-9\-_]+)', re.IGNORECASE),
    re.compile(r'\bAccount\s+(?:Number|No\.?|Ref\.?)?\s*[:\-]?\s*([A-Za-z0-9\-_]+)', re.IGNORECASE),
]
FROM_NAME_PATTERN = re.compile(
    r'\bfrom\s+([A-Za-z][A-Za-z\s\.\'-]{1,60}?)(?:\s+(?:\+?254|0)[17]\d{8}|\s+on\b|\.)',
    re.IGNORECASE,
)
SENT_TO_PATTERN = re.compile(
    r'\b(?:paid|sent)\s+to\s+([A-Za-z0-9][A-Za-z0-9\s\.\'&-]{1,60}?)(?:\s+for\s+account|\s+on\b|\.)',
    re.IGNORECASE,
)


def normalize_phone(raw_phone):
    if not raw_phone:
        return ''
    digits = re.sub(r'\D', '', str(raw_phone))
    if len(digits) == 10 and digits.startswith('0') and digits[1] in '17':
        return f'254{digits[1:]}'
    if len(digits) == 12 and digits.startswith('254') and digits[3] in '17':
        return digits
    return digits


def parse_mpesa_sms(sms_text):
    """
    Parse a Safaricom M-Pesa confirmation SMS message into structured fields.
    Supports Paybill, Buy Goods, and Person-to-Person received/sent messages.
    """
    text = (sms_text or '').strip()
    if not text:
        return {'valid': False, 'error': 'SMS text is empty.'}

    receipt_code = None
    for pattern in RECEIPT_PATTERNS:
        match = pattern.search(text)
        if match:
            receipt_code = match.group(1).upper()
            break

    amount = None
    amount_match = AMOUNT_PATTERN.search(text)
    if amount_match:
        raw_amount = amount_match.group(1).replace(',', '')
        try:
            amount = Decimal(raw_amount)
        except InvalidOperation:
            amount = None

    phone_match = PHONE_PATTERN.search(text)
    phone_number = normalize_phone(phone_match.group(0)) if phone_match else ''

    account_reference = ''
    for pattern in ACCOUNT_REF_PATTERNS:
        ref_match = pattern.search(text)
        if ref_match:
            account_reference = ref_match.group(1).strip().upper()
            break

    payer_name = ''
    from_match = FROM_NAME_PATTERN.search(text)
    if from_match:
        payer_name = ' '.join(from_match.group(1).split()).title()
    else:
        to_match = SENT_TO_PATTERN.search(text)
        if to_match:
            payer_name = ' '.join(to_match.group(1).split()).title()

    if not receipt_code or amount is None or amount <= 0:
        missing = []
        if not receipt_code:
            missing.append('M-Pesa receipt code')
        if amount is None or amount <= 0:
            missing.append('valid KES/Ksh amount')
        return {
            'valid': False,
            'error': f"Could not extract {' and '.join(missing)} from SMS.",
            'raw_text': text,
        }

    return {
        'valid': True,
        'receipt_code': receipt_code,
        'amount': amount,
        'phone_number': phone_number,
        'account_reference': account_reference,
        'payer_name': payer_name,
        'raw_text': text,
    }


def split_bulk_mpesa_sms(bulk_text):
    """Split pasted text containing multiple M-Pesa SMS messages into individual messages."""
    text = (bulk_text or '').strip()
    if not text:
        return []

    # Split at the start of a new "<CODE> Confirmed" message if multiple are pasted together
    chunks = re.split(r'(?=(?:^|\n)\s*[A-Z0-9]{8,12}\s+Confirmed\b)', text, flags=re.IGNORECASE)
    messages = []
    for chunk in chunks:
        cleaned = chunk.strip()
        if cleaned:
            # Further split on blank lines if multiple non-standard messages exist
            if '\n\n' in cleaned and len(re.findall(r'Confirmed', cleaned, re.IGNORECASE)) > 1:
                messages.extend([part.strip() for part in cleaned.split('\n\n') if part.strip()])
            else:
                messages.append(cleaned)
    return messages
