from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path
from django.views.generic import TemplateView


def health_check(request):
    return JsonResponse({'status': 'ok'})


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health/', health_check, name='health-check'),
    path('api/auth/', include('accounts.urls')),
    path('api/services/', include('services_app.urls')),
    path('api/bookings/', include('bookings.urls')),
    path('api/admin/', include('dashboard.urls')),
    path('', TemplateView.as_view(template_name='index.html'), name='frontend-home'),
    re_path(
        r'^(?!api(?:/|$)|admin(?:/|$)|static(?:/|$)|media(?:/|$)).*$',
        TemplateView.as_view(template_name='index.html'),
        name='frontend-spa',
    ),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
