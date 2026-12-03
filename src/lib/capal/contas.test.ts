import { describe, expect, it } from "vitest";
import { cifrarSenha, idDaChave, validarConta } from "./contas";
import { situacaoDaMatricula, type StatusMatricula } from "./situacao";

async function parDeChaves() {
  const par = await crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"],
  );
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", par.publicKey));
  return { privada: par.privateKey, spki: btoa(String.fromCharCode(...spki)) };
}

describe("cifrarSenha", () => {
  it("gera v1.<id>.<base64> que só a chave privada abre, com a matrícula junto", async () => {
    const { privada, spki } = await parDeChaves();
    const cifrada = await cifrarSenha(spki, "1234", "exemplo-de-senha");
    const [versao, id, corpo] = cifrada.split(".");
    expect(versao).toBe("v1");
    expect(id).toBe(await idDaChave(spki));
    expect(cifrada).not.toContain("exemplo-de-senha");
    const bytes = Uint8Array.from(atob(corpo!), (c) => c.charCodeAt(0));
    const aberto = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, privada, bytes);
    expect(new TextDecoder().decode(aberto)).toBe('{"m":"1234","s":"exemplo-de-senha"}');
  });
});

describe("validarConta", () => {
  const id = "0123456789abcdef";
  const cifrada = `v1.${id}.QUJD`;

  it("cadastro novo exige matrícula numérica e senha cifrada com a chave atual", () => {
    expect(validarConta({ matricula: "12a" }, { nova: true, chaveIdAtual: id }).erros).toEqual([
      "Matrícula: só números, até 10 dígitos",
      "Senha: obrigatória no cadastro",
    ]);
    const ok = validarConta(
      { matricula: " 1234 ", titular: " Exemplo ", senha_cifrada: cifrada, ativa: true },
      { nova: true, chaveIdAtual: id },
    );
    expect(ok.erros).toEqual([]);
    expect(ok.conta).toEqual({
      matricula: "1234",
      titular: "Exemplo",
      senha_cifrada: cifrada,
      ativa: true,
    });
  });

  it("recusa senha em claro e senha de chave antiga", () => {
    expect(
      validarConta({ senha_cifrada: "minhasenha" }, { nova: false, chaveIdAtual: id }).erros[0],
    ).toMatch(/nunca em claro/);
    expect(
      validarConta({ senha_cifrada: "v1.ffffffffffffffff.QUJD" }, { nova: false, chaveIdAtual: id })
        .erros[0],
    ).toMatch(/chave antiga/);
    expect(
      validarConta({ senha_cifrada: cifrada }, { nova: false, chaveIdAtual: null }).erros[0],
    ).toMatch(/CAPAL_CHAVE_PUBLICA/);
  });

  it("alteração parcial: só o que veio; vazio limpa titular e usuário", () => {
    const r = validarConta({ ativa: false, usuario: "" }, { nova: false, chaveIdAtual: id });
    expect(r).toEqual({ conta: { ativa: false, usuario: null }, erros: [] });
  });
});

describe("situacaoDaMatricula", () => {
  const agora = new Date("2026-12-02T12:00:00Z");
  const base: StatusMatricula = {
    matricula: "1",
    ativa: true,
    tem_senha: true,
    ultima_status: "concluida",
    ultima_iniciada_em: "2026-12-02T09:00:00Z",
    ultima_concluida_em: "2026-12-02T09:01:00Z",
    ultima_boa_em: "2026-12-02T09:01:00Z",
  };
  const s = (p: Partial<StatusMatricula>) => situacaoDaMatricula({ ...base, ...p }, agora);

  it("cobre os estados da tela", () => {
    expect(s({})).toBe("em_dia");
    expect(s({ ativa: false })).toBe("pausada");
    expect(s({ pausada_por_login_em: "2026-12-02T06:00:00Z" })).toBe("senha_recusada");
    expect(s({ ativa: false, pausada_por_login_em: "2026-12-02T06:00:00Z" })).toBe("pausada");
    expect(s({ tem_senha: false })).toBe("sem_senha");
    expect(s({ ultima_status: null })).toBe("sem_coleta");
    expect(s({ ultima_status: "em_andamento", ultima_iniciada_em: "2026-12-02T11:50:00Z" })).toBe(
      "coletando",
    );
    expect(s({ ultima_status: "falha" })).toBe("falha");
    expect(s({ ultima_status: "parcial" })).toBe("parcial");
    expect(s({ ultima_boa_em: "2026-12-01T09:00:00Z" })).toBe("atrasada");
    expect(s({ ultima_status: "em_andamento", ultima_iniciada_em: "2026-12-02T10:00:00Z" })).toBe(
      "falha",
    );
  });
});
