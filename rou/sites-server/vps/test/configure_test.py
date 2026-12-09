"""Local filesystem tests; no archive creation, SSH or VPS mutations."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('configure', Path(__file__).resolve().parent.parent / 'configure-vps.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
runtime = Path(__file__).resolve().parent.parent / '.test-runtime'
runtime.mkdir(exist_ok=True)


class ConfigurationTest(unittest.TestCase):
    def fixture(self, root, name):
        target = root / name
        (target / 'vps').mkdir(parents=True)
        source = target / 'vps' / 'sample.mjs'
        source.write_text('sample')
        (target / 'release-manifest.json').write_text(json.dumps({'files': {'vps/sample.mjs': hashlib.sha256(b'sample').hexdigest()}}))
        return target

    def test_retains_database_password_and_private_settings_on_update(self):
        with tempfile.TemporaryDirectory(dir=runtime) as directory:
            root = Path(directory)
            self.assertTrue(root.resolve().is_relative_to(runtime.resolve()))
            incoming = root / 'incoming.json'
            incoming.write_text(json.dumps({'API_DOMAIN': 'api.example.com', 'FRONTEND_ORIGIN': 'https://frontend.example.com', 'ADMIN_EMAILS': "O'Reilly <hello@example.com>"}))
            with patch.object(Path, 'symlink_to') as link:
                module.configure(root, self.fixture(root, 'first'), incoming)
                self.assertEqual(link.call_count, 2)
            settings = root / 'shared' / 'settings.json'
            first = json.loads(settings.read_text())
            self.assertGreaterEqual(len(first['POSTGRES_PASSWORD']), 40)
            incoming.write_text(json.dumps({'API_DOMAIN': 'new.example.com', 'FRONTEND_ORIGIN': 'https://frontend.example.com'}))
            with patch.object(Path, 'symlink_to'):
                module.configure(root, self.fixture(root, 'second'), incoming)
            second = json.loads(settings.read_text())
            self.assertEqual(first['POSTGRES_PASSWORD'], second['POSTGRES_PASSWORD'])
            self.assertEqual(second['ADMIN_EMAILS'], first['ADMIN_EMAILS'])
            self.assertEqual(second['API_DOMAIN'], 'new.example.com')
            self.assertEqual(second['VPS_RELEASE_ID'], 'second')
            self.assertEqual(json.loads((root / 'shared' / 'backups' / 'settings.json.before-second').read_text())['API_DOMAIN'], 'api.example.com')
            self.assertIn("O\\'Reilly", (root / 'shared' / '.env').read_text())

    def test_setup_needs_no_delivery_configuration_and_detects_tampering(self):
        with tempfile.TemporaryDirectory(dir=runtime) as directory:
            root = Path(directory)
            target = self.fixture(root, 'release')
            incoming = root / 'incoming.json'
            incoming.write_text(json.dumps({'API_DOMAIN': 'api.example.com',
                                           'FRONTEND_ORIGIN': 'https://frontend.example.com'}))
            with patch.object(Path, 'symlink_to'):
                module.configure(root, target, incoming)
            (target / 'vps' / 'sample.mjs').write_text('tampered')
            with self.assertRaisesRegex(ValueError, 'checksum'):
                module.configure(root, target, incoming)

    def test_update_removes_obsolete_delivery_settings_and_keeps_database(self):
        with tempfile.TemporaryDirectory(dir=runtime) as directory:
            root = Path(directory)
            shared = root / 'shared'
            shared.mkdir()
            legacy = {'API_DOMAIN': 'api.example.com',
                      'FRONTEND_ORIGIN': 'https://frontend.example.com',
                      'POSTGRES_PASSWORD': 'existing-private-password',
                      'DB_POOL_SIZE': '30', 'ROOM_CAPACITY_LIMIT': '80',
                      'EMAIL_MODE': 'email', 'EMAIL_FROM': 'sender@example.test',
                      'RESEND_API_KEY': 'obsolete', 'MAILJET_SECRET_KEY': 'obsolete',
                      'GMAIL_REFRESH_TOKEN': 'obsolete'}
            (shared / 'settings.json').write_text(json.dumps(legacy))
            incoming = root / 'incoming.json'
            incoming.write_text(json.dumps({'API_DOMAIN': 'new.example.com'}))
            with patch.object(Path, 'symlink_to'):
                module.configure(root, self.fixture(root, 'next'), incoming)
            saved = json.loads((shared / 'settings.json').read_text())
            self.assertEqual(saved['POSTGRES_PASSWORD'], legacy['POSTGRES_PASSWORD'])
            self.assertEqual(saved['DB_POOL_SIZE'], '30')
            self.assertEqual(saved['ROOM_CAPACITY_LIMIT'], '80')
            for key in legacy:
                if key.startswith(('EMAIL_', 'GMAIL_', 'RESEND_', 'MAILJET_')):
                    self.assertNotIn(key, saved)
                    self.assertNotIn(key, (shared / '.env').read_text())


if __name__ == '__main__':
    unittest.main()
