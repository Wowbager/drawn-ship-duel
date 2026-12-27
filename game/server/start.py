"""Starts the server: python start.py --help"""
import os
import socket
import threading
from urllib.parse import urlsplit

import segno
import uvicorn

import network
import settings
from app import create_app
from connection import EACH, Server, protocol


def main():
    s = settings.read()
    host = '' if s.public_url else network.own_addresses()[0]
    public = s.public_url or f"{'http' if s.plain else 'https'}://{host}:{s.port}"
    app = create_app(s, public)
    # Who is calling matters for the limits, so only a proxy we know may say so for others. Addresses with ids in them are not logged.
    common = dict(log_level='warning', access_log=False, server_header=False, limit_concurrency=400, timeout_graceful_shutdown=2, ws='none',
                  http=protocol(None if s.plain else EACH), proxy_headers=bool(s.proxies), forwarded_allow_ips=s.proxies or None)
    try: serve(app, s, public, common)
    except KeyboardInterrupt: pass
    finally: app.state.close()                                  # also when Ctrl+C was pressed twice


def serve(app, s, public, common):
    if s.plain:
        print(f'\nServing {public}/ on {s.listen}, port {s.port}, plain http.' + ('' if s.proxies else '\nSet SHIPS_PROXY to the address of your proxy, or all players share one limit.') + '\n', flush=True)
        Server(uvicorn.Config(app, host=s.listen, port=s.port, **common)).run()
        return
    names = [*network.own_addresses(), *([urlsplit(s.public_url).hostname] if s.public_url else [])]
    crt, key = network.certificate(os.path.join(s.data, 'certs'), names)
    here = beside(app, s.port + 1, common) or f'https://localhost:{s.port}'
    print(f'\nOn this computer:  {here}/\nOn a phone:        {public}/\n')
    segno.make(public + '/', error='l').terminal(compact=True)
    print('\nThe phone must be on the same Wi-Fi, and warns about the certificate once. Press Ctrl+C to stop.\n', flush=True)
    Server(uvicorn.Config(app, host=s.listen, port=s.port, ssl_certfile=crt, ssl_keyfile=key, **common)).run()


def beside(app, port, common):
    """A plain address that only this computer can reach. It saves the certificate warning, and with WSL on Windows
    the network address only works from other devices anyway."""
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try: s.bind(('127.0.0.1', port))
        except OSError: return None                             # taken, so live with the warning
    server = Server(uvicorn.Config(app, host='127.0.0.1', port=port, lifespan='off', **common))
    threading.Thread(target=server.run, daemon=True).start()
    return f'http://localhost:{port}'


if __name__ == '__main__':
    main()
