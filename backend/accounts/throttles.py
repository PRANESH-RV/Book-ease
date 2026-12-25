from rest_framework.throttling import ScopedRateThrottle


class WriteScopedRateThrottle(ScopedRateThrottle):
    def allow_request(self, request, view):
        if request.method not in {'POST', 'PUT', 'PATCH', 'DELETE'}:
            return True
        return super().allow_request(request, view)
