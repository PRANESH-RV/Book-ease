from dashboard.models import AdminActionLog


def record_admin_action(request, *, action, target_type, target_id, details=None):
    return AdminActionLog.objects.create(
        actor=request.user,
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        details=details or {},
        ip_address=request.META.get('REMOTE_ADDR') or None,
    )
