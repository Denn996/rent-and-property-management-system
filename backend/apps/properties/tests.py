from datetime import date
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.users.models import User
from .models import Lease, Property, RoomBooking, RoomReview, Unit


class ManagedRentalListTests(APITestCase):
    def setUp(self):
        self.tenant = User.objects.create_user(
            username='tenant',
            password='test-password',
            phone_number='254712345678',
        )
        self.landlord = User.objects.create_user(
            username='landlord',
            password='test-password',
            phone_number='254712345679',
            role=User.Role.LANDLORD,
        )
        self.property = Property.objects.create(
            landlord=self.landlord,
            name='Kilimani Heights',
            location='Nairobi',
        )
        Unit.objects.create(
            property=self.property,
            unit_number='A1',
            monthly_rent=25000,
            status='VACANT',
        )
        Unit.objects.create(
            property=self.property,
            unit_number='A2',
            monthly_rent=30000,
            status='OCCUPIED',
        )

    def test_authenticated_tenant_can_view_managed_rentals_without_private_unit_data(self):
        self.client.force_authenticate(user=self.tenant)

        response = self.client.get(reverse('managed-rentals'))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0], {
            'id': self.property.id,
            'name': 'Kilimani Heights',
            'location': 'Nairobi',
            'total_units': 2,
            'available_units': 1,
            'occupied_units': 1,
        })

    def test_anonymous_user_cannot_view_managed_rentals(self):
        response = self.client.get(reverse('managed-rentals'))

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class AreaDirectoryRoomBookingAndReviewTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username='admin_user',
            email='admin@example.com',
            password='test-password',
            phone_number='254700000001',
        )
        self.tenant = User.objects.create_user(
            username='jane_tenant',
            first_name='Jane',
            last_name='Mwangi',
            password='test-password',
            phone_number='254712345670',
            role=User.Role.TENANT,
        )
        self.prop1 = Property.objects.create(
            landlord=self.admin,
            name='Kilimani Heights',
            area='Kilimani',
            location='Argwings Kodhek Rd, Nairobi',
            landmark='Near Yaya Centre',
            property_type='Apartments',
            paybill_or_till='174379',
        )
        self.prop2 = Property.objects.create(
            landlord=self.admin,
            name='Ruaka Breeze',
            area='Ruaka',
            location='Limuru Rd, Ruaka',
            landmark='Opposite Quickmart Ruaka',
            property_type='Bedsitters',
        )

    def test_unique_room_codes_auto_generated_and_enforced_globally(self):
        self.client.force_authenticate(user=self.admin)

        res1 = self.client.post('/api/v1/properties/units/', {
            'property': self.prop1.id,
            'unit_number': 'A1',
            'room_type': '1 Bedroom',
            'monthly_rent': '25000.00',
            'status': 'VACANT',
        }, format='json')
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res1.data['unique_room_code'], 'KH-A1')

        # Duplicate unique_room_code across a DIFFERENT property must be rejected
        res_dup = self.client.post('/api/v1/properties/units/', {
            'property': self.prop2.id,
            'unit_number': 'A1',
            'unique_room_code': 'kh-a1',
            'monthly_rent': '12000.00',
            'status': 'VACANT',
        }, format='json')
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('unique_room_code', res_dup.data)

        # Auto-generated code for second property resolves without conflict
        res2 = self.client.post('/api/v1/properties/units/', {
            'property': self.prop2.id,
            'unit_number': 'A1',
            'monthly_rent': '12000.00',
            'status': 'VACANT',
        }, format='json')
        self.assertEqual(res2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res2.data['unique_room_code'], 'RB-A1')

    def test_tenant_can_browse_directory_book_available_room_and_review_by_unique_code(self):
        room_available = Unit.objects.create(
            property=self.prop1,
            unit_number='B2',
            unique_room_code='KH-B2',
            room_type='Bedsitter',
            monthly_rent=14000,
            status='VACANT',
        )
        Unit.objects.create(
            property=self.prop1,
            unit_number='B3',
            unique_room_code='KH-B3',
            room_type='1 Bedroom',
            monthly_rent=22000,
            status='OCCUPIED',
        )

        self.client.force_authenticate(user=self.tenant)
        dir_res = self.client.get(reverse('area-directory'), {'search': 'KH-B2'})
        self.assertEqual(dir_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(dir_res.data), 1)
        self.assertEqual(dir_res.data[0]['area'], 'Kilimani')
        self.assertEqual(dir_res.data[0]['available_units'], 1)
        self.assertEqual(dir_res.data[0]['booked_units'], 1)
        self.assertEqual(dir_res.data[0]['rooms'][0]['unique_room_code'], 'KH-B2')

        # Tenant books the available room
        book_res = self.client.post('/api/v1/properties/bookings/', {
            'unit': room_available.id,
            'move_in_date': str(date.today()),
            'notes': 'Moving in next week',
        }, format='json')
        self.assertEqual(book_res.status_code, status.HTTP_201_CREATED)
        room_available.refresh_from_db()
        self.assertEqual(room_available.status, 'BOOKED')

        # Tenant posts a review for the room identified by its unique room code
        rev_res = self.client.post('/api/v1/properties/reviews/', {
            'unit': room_available.id,
            'rating': 5,
            'title': 'Clean and spacious',
            'comment': 'Great lighting and close to Yaya Centre.',
        }, format='json')
        self.assertEqual(rev_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rev_res.data['unique_room_code'], 'KH-B2')

        list_rev = self.client.get('/api/v1/properties/reviews/', {'room_code': 'KH-B2'})
        self.assertEqual(list_rev.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_rev.data), 1)

        # Admin confirms booking -> creates active lease & marks room OCCUPIED
        self.client.force_authenticate(user=self.admin)
        booking_id = book_res.data['id']
        confirm_res = self.client.post(f'/api/v1/properties/bookings/{booking_id}/confirm/')
        self.assertEqual(confirm_res.status_code, status.HTTP_200_OK)
        room_available.refresh_from_db()
        self.assertEqual(room_available.status, 'OCCUPIED')
        self.assertTrue(Lease.objects.filter(unit=room_available, tenant=self.tenant, is_active=True).exists())

    def test_property_supports_bank_paybill_and_account_number(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post('/api/v1/properties/buildings/', {
            'name': 'KCB Plaza Flats',
            'area': 'Westlands',
            'location': 'Waiyaki Way',
            'property_type': 'Apartments',
            'paybill_or_till': '522522',
            'account_number': '1234567890',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['paybill_or_till'], '522522')
        self.assertEqual(res.data['account_number'], '1234567890')
