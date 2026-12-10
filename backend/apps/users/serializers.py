import re
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import User


def normalize_kenyan_phone(value):
    digits = re.sub(r'\D', '', str(value or ''))
    if len(digits) == 10 and digits.startswith('0') and digits[1] in '17':
        return f'254{digits[1:]}'
    if len(digits) == 12 and digits.startswith('254') and digits[3] in '17':
        return digits
    if len(digits) == 9 and digits[0] in '17':
        return f'254{digits}'
    return None


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['username'] = user.username
        token['role'] = user.role
        token['effective_role'] = user.effective_role
        token['is_management'] = user.is_management_role
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data['user'] = {
            'id': self.user.id,
            'username': self.user.username,
            'first_name': self.user.first_name,
            'last_name': self.user.last_name,
            'email': self.user.email,
            'role': self.user.role,
            'effective_role': self.user.effective_role,
            'is_staff': self.user.is_staff,
            'is_superuser': self.user.is_superuser,
            'is_management': self.user.is_management_role,
            'phone_number': self.user.phone_number,
        }
        return data


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    role = serializers.ChoiceField(choices=User.Role.choices, read_only=True)

    class Meta:
        model = User
        fields = [
            'id', 'first_name', 'last_name', 'username', 'email',
            'password', 'role', 'phone_number',
        ]
        read_only_fields = ['id', 'role']
        extra_kwargs = {'email': {'required': True}}

    def validate_phone_number(self, value):
        normalized = normalize_kenyan_phone(value)
        if not normalized:
            raise serializers.ValidationError(
                'Enter a valid Kenyan mobile number, such as 0712 345 678.'
            )
        return normalized

    def create(self, validated_data):
        return User.objects.create_user(role=User.Role.TENANT, **validated_data)


class TenantSummarySerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'full_name', 'email', 'phone_number']

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username
