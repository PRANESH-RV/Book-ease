from pathlib import Path
from tempfile import TemporaryDirectory

from django.test import SimpleTestCase, override_settings


class FrontendRoutingTests(SimpleTestCase):
    def test_root_and_client_routes_serve_the_frontend(self):
        with TemporaryDirectory() as template_dir:
            Path(template_dir, 'index.html').write_text(
                '<div id="root">BookEase</div>',
                encoding='utf-8',
            )
            templates = [{
                'BACKEND': 'django.template.backends.django.DjangoTemplates',
                'DIRS': [template_dir],
                'APP_DIRS': False,
            }]
            with override_settings(TEMPLATES=templates):
                for route in ('/', '/services/hotels'):
                    with self.subTest(route=route):
                        response = self.client.get(route)
                        self.assertContains(response, '<div id="root">BookEase</div>')
