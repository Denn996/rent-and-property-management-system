from django.urls import path
from .views import (
    BulkVerifyMpesaSMSView,
    DarajaC2BConfirmationView,
    DarajaC2BValidationView,
    DarajaCallbackView,
    InitiateSTKPushView,
    MpesaTransactionListView,
    ReconcileTransactionView,
    RegisterC2BUrlsView,
    SimulateC2BPaymentView,
    TransactionStatusView,
    VerifyMpesaSMSView,
)

urlpatterns = [
    path('stk-push/', InitiateSTKPushView.as_view(), name='mpesa-stk-push'),
    path('callback/', DarajaCallbackView.as_view(), name='mpesa-callback'),
    path('status/<str:checkout_request_id>/', TransactionStatusView.as_view(), name='mpesa-status'),
    path('c2b/register/', RegisterC2BUrlsView.as_view(), name='mpesa-c2b-register'),
    path('c2b/validation/', DarajaC2BValidationView.as_view(), name='mpesa-c2b-validation'),
    path('c2b/confirmation/', DarajaC2BConfirmationView.as_view(), name='mpesa-c2b-confirmation'),
    path('c2b/simulate/', SimulateC2BPaymentView.as_view(), name='mpesa-c2b-simulate'),
    path('verify-sms/', VerifyMpesaSMSView.as_view(), name='mpesa-verify-sms'),
    path('verify-sms/bulk/', BulkVerifyMpesaSMSView.as_view(), name='mpesa-verify-sms-bulk'),
    path('transactions/', MpesaTransactionListView.as_view(), name='mpesa-transactions'),
    path('transactions/<int:pk>/reconcile/', ReconcileTransactionView.as_view(), name='mpesa-reconcile'),
]
