from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    InvoiceViewSet, PaymentViewSet, LandlordSummaryView, LandlordLedgerView,
    TenantInvoicesView, TenantTransactionsView,
)

router = DefaultRouter()
router.register(r'invoices', InvoiceViewSet, basename='invoice')
router.register(r'payments', PaymentViewSet, basename='payment')

urlpatterns = [
    path('landlord/summary/', LandlordSummaryView.as_view(), name='landlord-summary'),
    path('landlord/ledger/', LandlordLedgerView.as_view(), name='landlord-ledger'),
    path('landlord/invoices/generate-monthly/', InvoiceViewSet.as_view({'post': 'generate_monthly_invoices'}), name='generate-monthly'),
    path('tenant/invoices/', TenantInvoicesView.as_view(), name='tenant-invoices'),
    path('tenant/transactions/', TenantTransactionsView.as_view(), name='tenant-transactions'),
    path('', include(router.urls)),
]
