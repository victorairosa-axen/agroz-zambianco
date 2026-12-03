import { describe, expect, it } from "vitest";
import { mudancaPermitida, papelValido, tiraAdmin } from "./perfis";

const admin = { id: "a", papel: "admin" };
const operador = { id: "o", papel: "operador" };

describe("mudancaPermitida", () => {
  it("admin muda nome, papel e ativo de qualquer perfil", () => {
    expect(mudancaPermitida(admin, "o", { nome: " Ana ", papel: "gestor", ativo: false })).toEqual({
      ok: true,
      campos: { nome: "Ana", papel: "gestor", ativo: false },
    });
  });
  it("ninguém muda email, id ou datas pelo PATCH", () => {
    expect(mudancaPermitida(admin, "o", { email: "x@y" })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(mudancaPermitida(operador, "o", { nome: "B", created_at: "2020" })).toMatchObject({
      ok: false,
      status: 400,
    });
  });
  it("papel e ativo inválidos são recusados", () => {
    expect(mudancaPermitida(admin, "o", { papel: "dono" })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(mudancaPermitida(admin, "o", { ativo: "sim" })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(mudancaPermitida(admin, "o", { nome: "  " })).toMatchObject({ ok: false, status: 400 });
  });
  it("não admin muda só o próprio nome; o papel igual ao de hoje é ignorado", () => {
    expect(mudancaPermitida(operador, "o", { nome: "Bia", papel: "operador" })).toEqual({
      ok: true,
      campos: { nome: "Bia" },
    });
  });
  it("não admin não se promove, não se ativa e não mexe em outro perfil", () => {
    expect(mudancaPermitida(operador, "o", { papel: "admin" })).toMatchObject({ status: 403 });
    expect(mudancaPermitida(operador, "o", { ativo: true })).toMatchObject({ status: 403 });
    expect(mudancaPermitida(operador, "a", { nome: "X" })).toMatchObject({ status: 403 });
  });
});

describe("tiraAdmin", () => {
  it("rebaixar ou desativar um admin ativo tira um admin", () => {
    expect(tiraAdmin({ papel: "admin", ativo: true }, { papel: "gestor" })).toBe(true);
    expect(tiraAdmin({ papel: "admin", ativo: true }, { ativo: false })).toBe(true);
    expect(tiraAdmin({ papel: "admin", ativo: true }, { nome: "X", papel: "admin" })).toBe(false);
    expect(tiraAdmin({ papel: "admin", ativo: false }, { papel: "gestor" })).toBe(false);
    expect(tiraAdmin({ papel: "gestor", ativo: true }, { ativo: false })).toBe(false);
  });
});

describe("papelValido", () => {
  it("só os três papéis", () => {
    expect(papelValido("gestor")).toBe(true);
    expect(papelValido("Admin")).toBe(false);
    expect(papelValido(undefined)).toBe(false);
  });
});
