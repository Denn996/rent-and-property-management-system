from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import User


class TenantRegistrationTests(APITestCase):
    def test_registration_creates_tenant_with_normalized_phone(self):
        response = self.client.post(
            reverse('jwt-register'),
            {
                'first_name': 'Taylor',
                'last_name': 'Tenant',
                'username': 'taylor',
                'email': 'taylor@example.com',
                'phone_number': '0712 345 678',
                'password': 'secret123',
                'role': User.Role.LANDLORD,
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username='taylor')
        self.assertEqual(user.role, User.Role.TENANT)
        self.assertEqual(user.phone_number, '254712345678')
        self.assertEqual(user.first_name, 'Taylor')
        self.assertTrue(user.check_password('secret123'))
        self.assertEqual(response.data['role'], User.Role.TENANT)

    def test_registration_rejects_invalid_phone_number(self):
        response = self.client.post(
            reverse('jwt-register'),
            {
                'username': 'taylor',
                'email': 'taylor@example.com',
                'phone_number': '12345',
                'password': 'secret123',
            },
            format='json',
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('phone_number', response.data)


class AdminLoginRoleTests(APITestCase):
    def test_superuser_login_returns_management_flags(self):
        User.objects.create_superuser(
            username='boss_admin',
            email='boss@example.com',
            password='admin-password',
            phone_number='254700000099',
        )
        response = self.client.post(
            reverse('jwt-login'),
            {'username': 'boss_admin', 'password': 'admin-password'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['user']['is_management'])
        self.assertEqual(response.data['user']['effective_role'], User.Role.ADMIN)
