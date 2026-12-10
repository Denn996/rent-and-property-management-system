from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .views import CustomLoginView, RegisterView, TenantListCreateView

urlpatterns = [
    path('login/', CustomLoginView.as_view(), name='jwt-login'),
    path('register/', RegisterView.as_view(), name='jwt-register'),
    path('refresh/', TokenRefreshView.as_view(), name='jwt-refresh'),
    path('tenants/', TenantListCreateView.as_view(), name='tenant-list-create'),
]
