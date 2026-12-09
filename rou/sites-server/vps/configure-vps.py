"""Verify a release and maintain the manager's private VPS configuration."""
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys


def configure(base, target, incoming):
    base, target, incoming = Path(base), Path(target), Path(incoming)
    manifest = json.loads((target / 'release-manifest.json').read_text())
    for name, digest in manifest['files'].items():
        path = (target / name).resolve()
        if not path.is_relative_to(target.resolve()) or not path.is_file():
            raise ValueError('Invalid release file: ' + name)
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError('Release file checksum failed: ' + name)
    shared = base / 'shared'
    shared.mkdir(parents=True, exist_ok=True)
    settings_path = shared / 'settings.json'
    existing = json.loads(settings_path.read_text()) if settings_path.exists() else {}
    supplied = json.loads(incoming.read_text())
    allowed = {'API_DOMAIN', 'FRONTEND_ORIGIN', 'ADMIN_EMAILS', 'ADMIN_KEY_HASH'}
    retained = allowed | {'POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD',
                          'DB_POOL_SIZE', 'ROOM_CAPACITY_LIMIT', 'ACCOUNT_MODE'}
    existing_settings = {k: v for k, v in existing.items() if k in retained}
    if set(supplied) - allowed:
        raise ValueError('Unknown configuration setting')
    for key, value in supplied.items():
        if not isinstance(value, str) or any(c in value for c in '\r\n\0'):
            raise ValueError('Invalid configuration value: ' + key)
    config = {'POSTGRES_DB': 'atelier', 'POSTGRES_USER': 'atelier',
              'POSTGRES_PASSWORD': secrets.token_urlsafe(36),
              'DB_POOL_SIZE': '20', 'ROOM_CAPACITY_LIMIT': '100',
              **existing_settings, **supplied, 'ATELIER_DATA_DIR': str(shared / 'data'),
              'VPS_RELEASE_ID': target.name}
    if not config.get('API_DOMAIN') or not config.get('FRONTEND_ORIGIN'):
        raise ValueError('API domain and frontend origin are required')
    # Single-quoted Compose values preserve dollar signs and other punctuation.
    def quote(value):
        return "'" + str(value).replace("'", "\\'") + "'"
    env = ''.join(key + '=' + quote(value) + '\n' for key, value in config.items())
    if existing:
        backups = shared / 'backups'
        backups.mkdir(exist_ok=True)
        for old in (settings_path, shared / '.env'):
            if old.exists():
                backup = backups / (old.name + '.before-' + target.name)
                with backup.open('x') as output:
                    output.write(old.read_text())
                backup.chmod(0o600)
    for path, content in ((settings_path, json.dumps(config, indent=2) + '\n'),
                          (shared / '.env', env)):
        temporary = path.with_name(path.name + '.next')
        temporary.write_text(content)
        temporary.chmod(0o600)
        os.replace(temporary, path)
    for name in ('.env', 'backups'):
        path = target / 'vps' / name
        if path.exists() or path.is_symlink():
            raise ValueError('Release contains private runtime path: ' + name)
        path.symlink_to(shared / name, target_is_directory=name == 'backups')
    print('Release checksums passed; private VPS settings retained.')


if __name__ == '__main__':
    configure(*sys.argv[1:])
