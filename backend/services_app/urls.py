from django.urls import path

from services_app.views import (
    CategoryCatalogView,
    ServiceCatalogView,
    ServiceDetailView,
    ServiceReviewListCreateView,
)


urlpatterns = [
    path('categories/', CategoryCatalogView.as_view(), name='service-categories'),
    path('', ServiceCatalogView.as_view(), name='service-catalog'),
    path('<int:service_id>/reviews/', ServiceReviewListCreateView.as_view(), name='service-reviews'),
    path('<int:pk>/', ServiceDetailView.as_view(), name='service-detail'),
]
