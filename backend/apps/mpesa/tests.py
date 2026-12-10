from datetime import date, timedelta
from decimal import Decimal
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.billing.models import Invoice, Payment
from apps.properties.models import Lease, Property, Unit
from apps.users.models import User
from .models import MpesaTransaction
from .sms_parser import parse_mpesa_sms, split_bulk_mpesa_sms


class MpesaSmsParserAndReconciliationTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username='admin_mgr',
            email='admin@example.com',
            password='test-password',
            phone_number='254700111222',
        )
        self.tenant = User.objects.create_user(
            username='peter',
            first_name='Peter',
            last_name='Kamau',
            password='test-password',
            phone_number='254712345678',
            role=User.Role.TENANT,
        )
        self.prop = Property.objects.create(
            landlord=self.admin,
            name='Kilimani Heights',
            area='Kilimani',
            location='Nairobi',
            paybill_or_till='174379',
        )
        self.unit = Unit.objects.create(
            property=self.prop,
            unit_number='A1',
            unique_room_code='KH-A1',
            monthly_rent=Decimal('15000.00'),
            status='OCCUPIED',
        )
        self.lease = Lease.objects.create(
            unit=self.unit,
            tenant=self.tenant,
            start_date=date.today().replace(day=1),
            is_active=True,
        )
        self.invoice = Invoice.objects.create(
            lease=self.lease,
            billing_month=date.today().replace(day=1),
            amount_due=Decimal('15000.00'),
            due_date=date.today() + timedelta(days=3),
            status='UNPAID',
        )

    def test_parse_standard_mpesa_paybill_and_received_sms(self):
        sms1 = (
            "UA82KL9M4P Confirmed. Ksh15,000.00 paid to KILIMANI HEIGHTS. "
            "for account KH-A1 on 7/12/26 at 10:15 AM. New M-PESA balance is Ksh5,200.00."
        )
        parsed = parse_mpesa_sms(sms1)
        self.assertTrue(parsed['valid'])
        self.assertEqual(parsed['receipt_code'], 'UA82KL9M4P')
        self.assertEqual(parsed['amount'], Decimal('15000.00'))
        self.assertEqual(parsed['account_reference'], 'KH-A1')

        sms2 = (
            "UB91XZ7Q2M Confirmed. You have received Ksh8,500.00 from "
            "PETER KAMAU 0712345678 on 7/12/26 at 11:00 AM. New M-PESA balance is Ksh20,500.00."
        )
        parsed2 = parse_mpesa_sms(sms2)
        self.assertTrue(parsed2['valid'])
        self.assertEqual(parsed2['receipt_code'], 'UB91XZ7Q2M')
        self.assertEqual(parsed2['amount'], Decimal('8500.00'))
        self.assertEqual(parsed2['phone_number'], '254712345678')
        self.assertEqual(parsed2['payer_name'], 'Peter Kamau')

    def test_verify_sms_auto_reconciles_invoice_and_blocks_duplicates(self):
        self.client.force_authenticate(user=self.admin)
        sms_text = (
            "UA82KL9M4P Confirmed. Ksh15,000.00 paid to KILIMANI HEIGHTS. "
            "for account KH-A1 on 7/12/26 at 10:15 AM."
        )
        res = self.client.post(reverse('mpesa-verify-sms'), {'sms_text': sms_text}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], 'MATCHED')
        self.assertEqual(res.data['invoice_id'], self.invoice.id)

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'PAID')
        self.assertEqual(self.invoice.amount_paid, Decimal('15000.00'))
        self.assertTrue(Payment.objects.filter(transaction_reference='UA82KL9M4P').exists())

        # Re-submitting the same M-Pesa SMS receipt must be flagged as DUPLICATE
        dup_res = self.client.post(reverse('mpesa-verify-sms'), {'sms_text': sms_text}, format='json')
        self.assertEqual(dup_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dup_res.data['status'], 'DUPLICATE')

    def test_daraja_c2b_confirmation_auto_reconciles_by_unique_room_code(self):
        payload = {
            "TransactionType": "Pay Bill",
            "TransID": "UC44DARAJA",
            "TransTime": "20261207120000",
            "TransAmount": "10000.00",
            "BusinessShortCode": "174379",
            "BillRefNumber": "KH-A1",
            "MSISDN": "254712345678",
            "FirstName": "Peter",
            "LastName": "Kamau",
        }
        res = self.client.post(reverse('mpesa-c2b-confirmation'), payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'PARTIAL')
        self.assertEqual(self.invoice.amount_paid, Decimal('10000.00'))
        tx = MpesaTransaction.objects.get(mpesa_receipt_number='UC44DARAJA')
        self.assertEqual(tx.reconciliation_status, 'MATCHED')
        self.assertEqual(tx.transaction_type, 'C2B')

    def test_unmatched_c2b_can_be_manually_reconciled_in_one_click(self):
        payload = {
            "TransID": "UD99UNMATCH",
            "TransAmount": "15000.00",
            "BillRefNumber": "UNKNOWN-ROOM",
            "MSISDN": "254799999999",
            "FirstName": "Relative",
        }
        res = self.client.post(reverse('mpesa-c2b-confirmation'), payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        tx = MpesaTransaction.objects.get(mpesa_receipt_number='UD99UNMATCH')
        self.assertEqual(tx.reconciliation_status, 'UNMATCHED')

        self.client.force_authenticate(user=self.admin)
        recon_res = self.client.post(
            reverse('mpesa-reconcile', kwargs={'pk': tx.id}),
            {'invoice_id': self.invoice.id},
            format='json',
        )
        self.assertEqual(recon_res.status_code, status.HTTP_200_OK)
        tx.refresh_from_db()
        self.invoice.refresh_from_db()
        self.assertEqual(tx.reconciliation_status, 'MATCHED')
        self.assertEqual(self.invoice.status, 'PAID')

    def test_bulk_sms_splitter_and_verifier(self):
        bulk = (
            "UE11FIRST1 Confirmed. Ksh5,000.00 paid to KILIMANI HEIGHTS. for account KH-A1 on 7/12/26.\n\n"
            "UE22SECOND Confirmed. Ksh10,000.00 received from PETER KAMAU 0712345678 on 7/12/26."
        )
        parts = split_bulk_mpesa_sms(bulk)
        self.assertEqual(len(parts), 2)

        self.client.force_authenticate(user=self.admin)
        res = self.client.post(reverse('mpesa-verify-sms-bulk'), {'bulk_text': bulk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['summary']['matched'], 2)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'PAID')
