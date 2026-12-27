"""This computer on its own network: its addresses, and a certificate that phones accept after one warning."""
import datetime
import ipaddress
import os
import socket
import subprocess


TAILSCALE = ipaddress.ip_network('100.64.0.0/10')


def on_tailscale(address): return ipaddress.ip_address(address) in TAILSCALE


def own_addresses():
    """This computer's addresses, the local network's first and Tailscale's last."""
    found, routed = [], None
    try: found = subprocess.run(['hostname', '-I'], capture_output=True, text=True, timeout=5).stdout.split()
    except (OSError, subprocess.TimeoutExpired): pass
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('192.0.2.1', 9)); routed = s.getsockname()[0]; found.append(routed)      # sends nothing; only picks the route
    except OSError: pass
    ips = {a for a in found if ':' not in a and not ipaddress.ip_address(a).is_loopback}
    # The one that leads to the internet is the home network's, also when that uses numbers not meant for homes, such as 20.0.0.x.
    rank = lambda a: (on_tailscale(a), a != routed, not a.startswith('192.168.'), not ipaddress.ip_address(a).is_private, a)
    return sorted(ips, key=rank) or ['127.0.0.1']


def addresses(own, listen, port):
    """Where others can open the game: {'local': …, 'tailscale': …}, as far as we are on those networks and listen there."""
    urls = {}
    for a in own:
        if listen in ('0.0.0.0', '::', a) and not ipaddress.ip_address(a).is_loopback: urls.setdefault('tailscale' if on_tailscale(a) else 'local', f'https://{a}:{port}')
    return urls


def certificate(folder, names):
    """A certificate for these addresses only. Browsers warn about it, because nobody else vouches for it. Returns (certificate, key) files."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    names = ['localhost', '127.0.0.1', *(n for n in names if n not in ('localhost', '127.0.0.1'))]
    os.makedirs(folder, mode=0o700, exist_ok=True)
    crt, key_path = (os.path.join(folder, n) for n in ('cert.pem', 'key.pem'))
    def name(n):
        try: return x509.IPAddress(ipaddress.ip_address(n))
        except ValueError: return x509.DNSName(n)
    wanted, now = {name(n) for n in names}, datetime.datetime.now(datetime.timezone.utc)
    try:                                              # keep the old one while it fits, so that phones don't warn again
        with open(crt, 'rb') as f: old = x509.load_pem_x509_certificate(f.read())
        if os.path.exists(key_path) and set(old.extensions.get_extension_for_class(x509.SubjectAlternativeName).value) == wanted and old.not_valid_after_utc > now + datetime.timedelta(days=7): return crt, key_path
    except (OSError, ValueError, x509.ExtensionNotFound): pass
    key = ec.generate_private_key(ec.SECP256R1())
    me = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, 'Drawn ship duel')])
    cert = (x509.CertificateBuilder().subject_name(me).issuer_name(me).public_key(key.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(now - datetime.timedelta(days=1)).not_valid_after(now + datetime.timedelta(days=365))
            .add_extension(x509.SubjectAlternativeName([name(n) for n in names]), False)
            .add_extension(x509.ExtendedKeyUsage([x509.ExtendedKeyUsageOID.SERVER_AUTH]), False).sign(key, hashes.SHA256()))
    with open(os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'wb') as f:
        f.write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    with open(crt, 'wb') as f: f.write(cert.public_bytes(serialization.Encoding.PEM))
    return crt, key_path
