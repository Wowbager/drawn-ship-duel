"""Everything that differs between places the server runs. Each setting is an environment variable or a flag; flags win.

What should always hold on one computer goes into local.env beside this file, as lines like SHIPS_KEEP_SCANS=1. That file is
in neither git nor the Docker image, so it never travels to another computer.
"""
import argparse
import os
from dataclasses import dataclass, field, fields

HERE = os.path.dirname(os.path.abspath(__file__))


def _set(default, about): return field(default=default, metadata={'about': about})


@dataclass(frozen=True)
class Settings:
    port: int = _set(8600, 'the port to listen on; without a proxy, this computer itself also gets a plain address on the next port')
    host: str = _set('', 'the address to listen on; by default everyone on the network, or with plain only this computer, where the proxy is')
    public_url: str = _set('', 'the address players open, such as https://ships.example.org; guessed on a home network')
    plain: bool = _set(False, 'plain http, for behind a proxy that does the https. Phones then only have a live camera if the proxy uses https')
    proxy: str = _set('', 'addresses or networks of proxies whose word we take for who is calling, separated by commas, such as 172.16.0.0/12')
    data: str = _set(os.path.join(HERE, 'data'), 'folder for the certificate, bug reports and kept scans')
    keep_scans: bool = _set(False, 'keep every photo with what was read and what the player made of it, to find mistakes of the scanner with report.py')
    kept_mb: int = _set(2000, 'disk space for kept scans. The oldest go first; 0 keeps all of them forever')
    bugs_mb: int = _set(200, 'disk space for bug reports. Once it is used up, new ones are refused until some are deleted')
    bugs_days: int = _set(180, 'days until a bug report is deleted. The game tells players this number; 0 keeps all of them')
    dist: str = _set(os.path.join(HERE, '..', 'dist'), 'folder with the built game')
    scans_per_minute: float = _set(6, 'how many photos one player may send per minute, over a longer time')
    scan_seconds: float = _set(25, 'how long reading one photo may take. Most take under 5')
    memory_mb: int = _set(300, 'memory for scans and ships on their way to a computer')

    @property
    def listen(self): return self.host or ('127.0.0.1' if self.plain else '0.0.0.0')

    @property
    def proxies(self): return self.proxy or ('127.0.0.1,::1' if self.plain and self.listen in ('127.0.0.1', '::1', 'localhost') else '')

    @property
    def self_signed(self): return not self.plain


def local(path=os.path.join(HERE, 'local.env')):
    """The settings of this computer only. Empty lines and lines starting with # don't count."""
    try:
        with open(path) as f: lines = [line.strip() for line in f]
    except FileNotFoundError: return {}
    return {k.strip(): v.strip() for k, _, v in (line.partition('=') for line in lines if line and line[0] != '#')}


def read(argv=None, env=None):
    """SHIPS_PORT=8600 or --port 8600, and so on. The environment wins over local.env."""
    if env is None: env = {**local(), **os.environ}
    a = argparse.ArgumentParser(description='Serves the game and reads photos of drawn ships.')
    for f in fields(Settings):
        flag, name = '--' + f.name.replace('_', '-'), 'SHIPS_' + f.name.upper()
        given = env.get(name)
        about = f"{f.metadata['about']} ({name})"
        if f.type in (bool, 'bool'): a.add_argument(flag, action=argparse.BooleanOptionalAction, default=f.default if given is None else given.lower() in ('1', 'true', 'yes', 'on'), help=about)
        else: a.add_argument(flag, type=type(f.default), default=given if given else f.default, help=about)
    o = Settings(**vars(a.parse_args(argv)))
    if not 0 < o.port < 65535: a.error('the port must be between 1 and 65534')
    if o.public_url and not o.public_url.startswith(('http://', 'https://')): a.error('the public address must start with http:// or https://')
    return Settings(**{**{f.name: getattr(o, f.name) for f in fields(o)}, 'public_url': o.public_url.rstrip('/')})
