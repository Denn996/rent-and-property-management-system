from rest_framework import generics, permissions
from rest_framework_simplejwt.views import TokenObtainPairView
from .models import User
from .permissions import IsManagementUser
from .serializers import (
    CustomTokenObtainPairSerializer,
    RegisterSerializer,
    TenantSummarySerializer,
)


class CustomLoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [permissions.AllowAny]
    serializer_class = RegisterSerializer


class TenantListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsManagementUser]

    def get_queryset(self):
        return User.objects.filter(role=User.Role.TENANT).order_by('first_name', 'username')

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return RegisterSerializer
        return TenantSummarySerializer
