"""Cofre das senhas CAPAL: o app só cifra, só a máquina do coletor decifra.

Esquema (v1)
------------
* Par de chaves RSA-3072. A **chave pública** vai para o app (secret
  ``CAPAL_CHAVE_PUBLICA``); o navegador cifra a senha com ela antes de enviar,
  então nem o servidor do app nem o banco veem a senha em claro.
* A **chave privada** fica só nesta máquina, protegida pelo Windows (DPAPI,
  atrelada ao usuário do Windows que roda o coletor).
* Cifra: RSA-OAEP com SHA-256 sobre ``{"m": <matrícula>, "s": <senha>}``.
  A matrícula dentro do texto cifrado impede reaproveitar a senha cifrada de
  uma matrícula em outra.
* Formato gravado: ``v1.<id da chave>.<base64 do texto cifrado>``. O id da chave
  (16 hex do SHA-256 da chave pública) mostra quando a senha foi cifrada com
  uma chave que não é a desta máquina.

Trocar o par de chaves invalida as senhas gravadas: é preciso digitá-las de novo.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import sys
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa

VERSAO = "v1"
TAMANHO_CHAVE = 3072
_OAEP = padding.OAEP(mgf=padding.MGF1(algorithm=hashes.SHA256()), algorithm=hashes.SHA256(), label=None)


class CofreIndisponivel(Exception):  # noqa: N818
    """Chave privada ou token ausentes ou ilegíveis nesta máquina."""


class SenhaIlegivel(Exception):  # noqa: N818
    """A senha cifrada não abre com a chave desta máquina."""


# --- chaves ---------------------------------------------------------------


def gerar_par() -> rsa.RSAPrivateKey:
    return rsa.generate_private_key(public_exponent=65537, key_size=TAMANHO_CHAVE)


def publica_spki_base64(privada: rsa.RSAPrivateKey) -> str:
    """Chave pública no formato que o app importa (SPKI DER em base64)."""
    der = privada.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    return base64.b64encode(der).decode()


def id_da_chave(spki_base64: str) -> str:
    return hashlib.sha256(base64.b64decode(spki_base64)).hexdigest()[:16]


def privada_para_der(privada: rsa.RSAPrivateKey) -> bytes:
    return privada.private_bytes(
        serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )


def privada_de_der(der: bytes) -> rsa.RSAPrivateKey:
    chave = serialization.load_der_private_key(der, password=None)
    if not isinstance(chave, rsa.RSAPrivateKey):
        raise CofreIndisponivel("a chave guardada não é RSA")
    return chave


# --- cifrar e decifrar ----------------------------------------------------


def cifrar(spki_base64: str, matricula: str, senha: str) -> str:
    """O mesmo que o navegador faz (usado nos testes e na conferência)."""
    publica = serialization.load_der_public_key(base64.b64decode(spki_base64))
    texto = json.dumps({"m": matricula, "s": senha}, separators=(",", ":")).encode()
    cifrado = publica.encrypt(texto, _OAEP)  # type: ignore[union-attr]
    return f"{VERSAO}.{id_da_chave(spki_base64)}.{base64.b64encode(cifrado).decode()}"


def decifrar(privada: rsa.RSAPrivateKey, matricula: str, senha_cifrada: str) -> str:
    """Abre a senha da matrícula. A mensagem de erro nunca traz o conteúdo."""
    partes = (senha_cifrada or "").split(".")
    if len(partes) != 3 or partes[0] != VERSAO:
        raise SenhaIlegivel(f"matrícula {matricula}: senha gravada em formato desconhecido")
    esperado = id_da_chave(publica_spki_base64(privada))
    if partes[1] != esperado:
        raise SenhaIlegivel(
            f"matrícula {matricula}: senha cifrada com outra chave ({partes[1]}); a desta máquina é {esperado}. "
            "Digite a senha de novo em Ajustes › Contas CAPAL."
        )
    try:
        texto = privada.decrypt(base64.b64decode(partes[2]), _OAEP)
        dados = json.loads(texto)
    except Exception:
        raise SenhaIlegivel(f"matrícula {matricula}: a senha não abre com a chave desta máquina") from None
    if not isinstance(dados, dict) or str(dados.get("m")) != str(matricula) or not dados.get("s"):
        raise SenhaIlegivel(f"matrícula {matricula}: a senha cifrada pertence a outra matrícula")
    return str(dados["s"])


# --- guarda local (DPAPI no Windows) --------------------------------------


def pasta_local() -> Path:
    base = os.environ.get("CAPAL_PASTA_LOCAL") or os.path.join(
        os.environ.get("LOCALAPPDATA") or str(Path.home()), "ZambiancoCapal"
    )
    return Path(base)


def _dpapi(dados: bytes, proteger: bool) -> bytes:
    """CryptProtectData / CryptUnprotectData do Windows, escopo do usuário atual."""
    if sys.platform != "win32":
        raise CofreIndisponivel("a guarda local usa a proteção do Windows (DPAPI); rode o coletor no Windows")
    import ctypes
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    entrada = Blob(
        len(dados), ctypes.cast(ctypes.create_string_buffer(dados, len(dados)), ctypes.POINTER(ctypes.c_char))
    )
    saida = Blob()
    crypt32 = ctypes.windll.crypt32
    kernel32 = ctypes.windll.kernel32
    funcao = crypt32.CryptProtectData if proteger else crypt32.CryptUnprotectData
    ok = funcao(ctypes.byref(entrada), None, None, None, None, 0x1, ctypes.byref(saida))  # 0x1 = sem interface
    if not ok:
        raise CofreIndisponivel("o Windows recusou abrir o arquivo protegido (outro usuário ou outra máquina?)")
    try:
        return ctypes.string_at(saida.pbData, saida.cbData)
    finally:
        kernel32.LocalFree(saida.pbData)


def guardar(nome: str, dados: bytes) -> Path:
    pasta = pasta_local()
    pasta.mkdir(parents=True, exist_ok=True)
    caminho = pasta / f"{nome}.bin"
    caminho.write_bytes(_dpapi(dados, proteger=True))
    return caminho


def ler(nome: str) -> bytes:
    caminho = pasta_local() / f"{nome}.bin"
    if not caminho.exists():
        raise CofreIndisponivel(f"{caminho.name} não encontrado em {caminho.parent}: rode a configuração do coletor")
    return _dpapi(caminho.read_bytes(), proteger=False)


def existe(nome: str) -> bool:
    return (pasta_local() / f"{nome}.bin").exists()


def chave_privada_local() -> rsa.RSAPrivateKey:
    return privada_de_der(ler("chave-privada"))
