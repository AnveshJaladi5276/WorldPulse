"""The database server must prove its identity (sslmode=verify-full).

A small TLS proxy with throwaway certificates stands in front of the test PostgreSQL, so these are
real connections made with the app's own settings. Nothing here is written to disk by the proxy.
"""

import os
import socket
import ssl
import struct
import threading
from datetime import UTC, datetime, timedelta

import pytest
import trustme
from pg8000.exceptions import InterfaceError
from pydantic import ValidationError
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.config import Settings
from app.db import engine_options, verified_tls

SUPABASE = "postgresql://postgres.ref:p@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
TEST_URL = make_url(os.environ["DATABASE_URL"])
needs_postgres = pytest.mark.skipif(not TEST_URL.drivername.startswith("postgresql"), reason="needs the PostgreSQL test database")


def settings(**kw) -> Settings:
    return Settings(_env_file=None, **{"wp_secret_key": "x" * 48, "database_url": SUPABASE} | kw)


def pem(ca: trustme.CA) -> str:
    return ca.cert_pem.bytes().decode()


@pytest.fixture(scope="module")
def ca():
    return trustme.CA()


class TlsProxy:
    """Answers PostgreSQL's SSL request, then passes everything on to the real test database."""

    def __init__(self, cert: trustme.LeafCert | None):
        self.context = None
        if cert:
            self.context = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
            cert.configure_cert(self.context)
        self.after_tls = 0  # bytes the client sent once it trusted the server
        self.plain = 0  # bytes sent unencrypted after the SSL request
        self.listener = socket.create_server(("127.0.0.1", 0))
        self.port = self.listener.getsockname()[1]
        threading.Thread(target=self._accept, daemon=True).start()

    def _accept(self):
        while True:
            try:
                client, _ = self.listener.accept()
            except OSError:
                return
            threading.Thread(target=self._serve, args=(client,), daemon=True).start()

    def _serve(self, client):
        client.settimeout(10)
        try:
            assert client.recv(8) == struct.pack("!II", 8, 80877103)
            if self.context is None:
                client.sendall(b"N")
                self.plain += len(client.recv(4096))
                return
            client.sendall(b"S")
            client = self.context.wrap_socket(client, server_side=True)
            server = socket.create_connection((TEST_URL.host, TEST_URL.port or 5432), 10)
            threading.Thread(target=self._pump, args=(server, client, False), daemon=True).start()
            self._pump(client, server, True)
        except (OSError, AssertionError):
            pass
        finally:
            client.close()

    def _pump(self, source, target, count):
        try:
            while data := source.recv(65536):
                if count:
                    self.after_tls += len(data)
                target.sendall(data)
        except OSError:
            pass
        finally:
            for s in (source, target):
                try:
                    s.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass


@pytest.fixture()
def proxy():
    made = []

    def start(cert):
        made.append(TlsProxy(cert))
        return made[-1]

    yield start
    for p in made:
        p.listener.close()


def query(proxy: TlsProxy, ca_cert: str, host: str = "localhost"):
    s = settings(database_url=TEST_URL.set(host=host, port=proxy.port).render_as_string(hide_password=False), wp_db_ca_cert=ca_cert, wp_serverless=True)
    engine = create_engine(s.database_url, **engine_options(s))
    try:
        with engine.connect() as c:
            return c.execute(text("select :n + 1"), {"n": 41}).scalar()
    finally:
        engine.dispose()


@needs_postgres
def test_a_valid_certificate_for_the_right_host_connects(ca, proxy):
    p = proxy(ca.issue_cert("localhost"))
    assert query(p, pem(ca)) == 42
    assert p.after_tls > 0


@needs_postgres
@pytest.mark.parametrize("case,reason", [
    ("another authority", "unable to get local issuer|self-signed|unable to verify"),
    ("another host", "Hostname mismatch"),
    ("expired", "expired"),
])
def test_a_wrong_certificate_is_refused_before_anything_is_sent(ca, proxy, case, reason):
    now = datetime.now(UTC)
    cert = {
        "another authority": lambda: trustme.CA().issue_cert("localhost"),
        "another host": lambda: ca.issue_cert("pooler.example.com"),
        "expired": lambda: ca.issue_cert("localhost", not_before=now - timedelta(days=9), not_after=now - timedelta(days=1)),
    }[case]()
    p = proxy(cert)
    with pytest.raises(ssl.SSLCertVerificationError, match=reason):
        query(p, pem(ca))
    assert p.after_tls == 0  # no user name, password or query reached it


@needs_postgres
def test_a_server_without_tls_is_refused_not_used_unencrypted(ca, proxy):
    p = proxy(None)
    with pytest.raises(Exception) as e:
        query(p, pem(ca))
    assert "refuses SSL" in str(e.value)
    assert isinstance(e.value, InterfaceError) or isinstance(e.value.orig, InterfaceError)
    assert p.plain == 0


def test_the_context_is_verify_full_and_trusts_only_the_given_authority(ca):
    c = verified_tls(pem(ca))
    assert c.verify_mode == ssl.CERT_REQUIRED and c.check_hostname
    assert c.minimum_version >= ssl.TLSVersion.TLSv1_2
    assert c.cert_store_stats()["x509"] == 1


def test_the_certificate_can_be_text_a_file_or_text_with_escaped_line_breaks(ca, tmp_path):
    (tmp_path / "new").mkdir()  # on Windows this path contains "\\n"
    f = tmp_path / "new" / "ca.crt"
    f.write_text(pem(ca))
    for value in (pem(ca), str(f), pem(ca).replace("\n", "\\n")):
        assert verified_tls(value).cert_store_stats()["x509"] == 1


def test_bad_certificate_settings_are_refused_without_repeating_them(ca):
    key = ca.private_key_pem.bytes().decode()
    for value in ("C:/nowhere/ca.crt", "-----BEGIN CERTIFICATE-----\nnope\n-----END CERTIFICATE-----", "-----BEGIN NONSENSE-----", key, pem(ca) + key):
        with pytest.raises(ValueError, match="WP_DB_CA_CERT") as e:
            verified_tls(value)
        assert value not in str(e.value)


@pytest.mark.parametrize("kw", [
    {},  # Supabase, from any computer (for example setup_db)
    {"wp_serverless": True, "database_url": "postgresql://u:p@db.example.com/x"},
    {"wp_db_ca_cert": "  "},
])
def test_a_hosted_database_without_a_certificate_does_not_start(monkeypatch, kw):
    monkeypatch.delenv("WP_DB_CA_CERT", raising=False)
    with pytest.raises(ValidationError, match="WP_DB_CA_CERT is required"):
        settings(**kw)


@pytest.mark.parametrize("url", [
    "postgresql://u:S3cret@h.pooler.supabase.com/x",
    "postgresql://u:S3cret#x@h.pooler.supabase.com/x",
    "postgresql://u:S3cret@H.Pooler.Supabase.COM./x",
])
def test_an_odd_address_cannot_skip_the_check_and_errors_hide_secrets(monkeypatch, url):
    monkeypatch.delenv("WP_DB_CA_CERT", raising=False)
    with pytest.raises(ValidationError, match="WP_DB_CA_CERT is required") as e:
        settings(database_url=url, wp_secret_key="K3y" * 16)
    assert "S3cret" not in str(e.value) and "K3y" not in str(e.value)


def test_local_postgresql_needs_no_certificate():
    for host in ("localhost", "127.0.0.1"):
        s = settings(database_url=f"postgresql://u:p@{host}:5432/x")
        assert engine_options(s) == {"pool_pre_ping": True}


def test_supabase_gets_a_verified_connection(ca):
    o = engine_options(settings(wp_db_ca_cert=pem(ca), wp_serverless=True))
    assert o["connect_args"]["ssl_context"].check_hostname
    assert o["connect_args"]["timeout"] == 15
