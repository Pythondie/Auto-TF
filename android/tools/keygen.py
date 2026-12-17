#!/usr/bin/env python3
"""
Sinh khoa ky APK TAT DINH tu 1 chuoi bi mat (bien moi truong APK_SIGNING_SEED).

Vi sao: khoa ky APK phai GIU NGUYEN mai mai (khac khoa -> ban moi khong cai de len ban cu duoc). Khong luu file khoa o
dau ca: cung 1 chuoi seed -> cung 1 khoa RSA-3072 + cung 1 chung chi (chu ky PKCS#1 v1.5 la tat dinh, ngay / so serial
co dinh). Chuoi seed (GitHub Secret APK_SIGNING_SEED) chinh la ban sao luu: con chuoi la tao lai duoc dung khoa.

Dung:  APK_SIGNING_SEED=... python3 keygen.py <ra.p12> <ra-mat-khau.txt>
In ra: SHA-256 cua chung chi (de doi chieu, cong khai duoc). Khong in khoa / seed.
"""
import datetime
import hashlib
import hmac
import os
import sys

from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import BestAvailableEncryption, Encoding
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

E = 65537
BITS = 3072
ALIAS = b"andanh"


class Drbg:
    """HMAC-SHA256 theo bo dem: chuoi byte gia ngau nhien, tat dinh theo seed."""

    def __init__(self, seed: bytes):
        self.key = hashlib.sha256(b"andanh-apk-signing-v1\x00" + seed).digest()
        self.n = 0

    def take(self, size: int) -> bytes:
        out = b""
        while len(out) < size:
            self.n += 1
            out += hmac.new(self.key, self.n.to_bytes(8, "big"), hashlib.sha256).digest()
        return out[:size]

    def below(self, limit: int) -> int:
        size = (limit.bit_length() + 7) // 8 + 8
        return int.from_bytes(self.take(size), "big") % limit


SMALL = [p for p in range(3, 2000, 2) if all(p % q for q in range(3, int(p ** 0.5) + 1, 2))]


def probable_prime(n: int, rng: Drbg) -> bool:
    if n < 2:
        return False
    for p in SMALL:
        if n % p == 0:
            return n == p
    d, s = n - 1, 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for _ in range(48):
        a = 2 + rng.below(n - 3)
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def prime(bits: int, rng: Drbg) -> int:
    while True:
        x = int.from_bytes(rng.take(bits // 8), "big") | (3 << (bits - 2)) | 1
        if (x - 1) % E and probable_prime(x, rng):
            return x


def build(seed: bytes):
    rng = Drbg(seed)
    p = prime(BITS // 2, rng)
    q = prime(BITS // 2, rng)
    while q == p:
        q = prime(BITS // 2, rng)
    if p < q:
        p, q = q, p
    d = pow(E, -1, (p - 1) * (q - 1))
    key = rsa.RSAPrivateNumbers(
        p, q, d, rsa.rsa_crt_dmp1(d, p), rsa.rsa_crt_dmq1(d, q), rsa.rsa_crt_iqmp(p, q), rsa.RSAPublicNumbers(E, p * q)
    ).private_key()
    name = x509.Name([
        x509.NameAttribute(NameOID.COMMON_NAME, "An danh - Website cua Trong Dai"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Website cua Trong Dai"),
        x509.NameAttribute(NameOID.COUNTRY_NAME, "VN"),
    ])
    utc = datetime.timezone.utc
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(1)
        .not_valid_before(datetime.datetime(2026, 1, 1, tzinfo=utc))
        .not_valid_after(datetime.datetime(2056, 1, 1, tzinfo=utc))
        .sign(key, hashes.SHA256())
    )
    return key, cert


def main() -> None:
    seed = os.environ.get("APK_SIGNING_SEED", "").strip().encode()
    if len(seed) < 16:
        sys.exit("APK_SIGNING_SEED thieu hoac ngan hon 16 ky tu")
    out_p12, out_pw = sys.argv[1], sys.argv[2]
    key, cert = build(seed)
    password = os.urandom(18).hex()  # chi dung tren may build, xoa sau khi ky
    with open(out_p12, "wb") as f:
        f.write(pkcs12.serialize_key_and_certificates(ALIAS, key, cert, None, BestAvailableEncryption(password.encode())))
    with open(out_pw, "w") as f:
        f.write(password)
    print(hashlib.sha256(cert.public_bytes(Encoding.DER)).hexdigest())


if __name__ == "__main__":
    main()
