from django.conf import settings
from django.db import models


class AdminActionLog(models.Model):
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
        related_name='admin_actions',
    )
    action = models.CharField(max_length=40)
    target_type = models.CharField(max_length=40)
    target_id = models.CharField(max_length=64)
    details = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['-created_at'], name='admin_action_date_idx'),
            models.Index(fields=['target_type', 'target_id'], name='admin_action_target_idx'),
        ]

    def __str__(self):
        return f'{self.action} {self.target_type} {self.target_id}'
