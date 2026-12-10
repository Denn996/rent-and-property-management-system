from django.db import models
from apps.properties.models import Lease


class Invoice(models.Model):
    STATUS_CHOICES = (
        ('UNPAID', 'Unpaid'),
        ('PARTIAL', 'Partially Paid'),
        ('PAID', 'Paid'),
        ('OVERDUE', 'Overdue'),
    )
    lease = models.ForeignKey(Lease, on_delete=models.CASCADE, related_name='invoices')
    billing_month = models.DateField()  # e.g., 2026-12-01 for December 2026
    amount_due = models.DecimalField(max_digits=10, decimal_places=2)
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    due_date = models.DateField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='UNPAID')
    created_at = models.DateTimeField(auto_now_add=True)

    def update_status(self):
        if self.amount_paid >= self.amount_due:
            self.status = 'PAID'
        elif self.amount_paid > 0:
            self.status = 'PARTIAL'
        self.save()

    def __str__(self):
        return f"Invoice #{self.id} - {self.lease.unit} ({self.status})"


class Payment(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_method = models.CharField(max_length=30, default='MPESA')
    transaction_reference = models.CharField(max_length=100, unique=True)  # M-Pesa Receipt Number
    paid_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.transaction_reference} - KES {self.amount}"
