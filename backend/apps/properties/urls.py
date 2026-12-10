from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AreaRentalDirectoryView,
    LeaseViewSet,
    ManagedRentalListView,
    PropertyViewSet,
    RoomBookingViewSet,
    RoomReviewViewSet,
    UnitViewSet,
)

router = DefaultRouter()
router.register(r'buildings', PropertyViewSet, basename='property')
router.register(r'units', UnitViewSet, basename='unit')
router.register(r'leases', LeaseViewSet, basename='lease')
router.register(r'bookings', RoomBookingViewSet, basename='booking')
router.register(r'reviews', RoomReviewViewSet, basename='review')

urlpatterns = [
    path('managed/', ManagedRentalListView.as_view(), name='managed-rentals'),
    path('directory/', AreaRentalDirectoryView.as_view(), name='area-directory'),
    path('', PropertyViewSet.as_view({'get': 'list', 'post': 'create'}), name='property-list'),
    path('', include(router.urls)),
]
