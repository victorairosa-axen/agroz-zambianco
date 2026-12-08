import { createFileRoute } from "@tanstack/react-router";
import { getSupabase, handle } from "@/lib/db.server";
import { referenciasAplicacoes } from "@/lib/producao.server";

// Só leitura. O login e o perfil ativo são exigidos pelo middleware de /api/*
// (src/start.ts), como nas outras rotas de produção; o RLS vale pelo token.
export const Route = createFileRoute("/api/producao/aplicacoes/referencias")({
  server: {
    handlers: {
      GET: () => handle(() => referenciasAplicacoes(getSupabase())),
    },
  },
});
