-- Perfil novo nasce sem acesso: operador e inativo.
--
-- STATUS: JÁ APLICADA em nlohzfcaybxxtcdknevm em 2026-12-03 (aprovação do Victor),
-- registrada como versão 20261204000314, nome perfil_novo_sem_acesso. NÃO REAPLICAR.
-- Mudanças vão em migration nova. O conteúdo aplicado é este arquivo sem os
-- comentários (escrita em 2026-12-03 como 20261203120000_perfil_novo_sem_acesso.sql).
-- Foi aplicada antes de publicar o código de `capal-lovable` (R6 da 2ª revisão do
-- ZamRev). A rota POST /api/usuarios define papel e ativo logo após criar.
--
-- Achado 2 da revisão do ZamRev (2026-12-03): o gatilho `handle_new_user`
-- (0005_usuarios_perfis.sql) cria o perfil ATIVO e com o papel lido de
-- `raw_user_meta_data->>'papel'`. O metadado vem de quem se cadastra: se o
-- cadastro público do Supabase Auth estiver ligado, qualquer pessoa com a chave
-- pública se cadastra com {"papel": "admin"} e entra como administrador.
--
-- Depois desta migration:
--   * o gatilho ignora o papel do metadado; todo perfil novo nasce `operador` e
--     `ativo = false` (o login recusa perfil inativo: src/lib/auth.server.ts);
--   * só a rota de admin (POST/PATCH /api/usuarios, com a service role) define
--     papel e ativa o usuário;
--   * o nome do metadado continua aceito (só texto, sem efeito de acesso).
--
-- Também conferir no painel (não se faz por migration): Authentication › Sign In /
-- Providers › "Allow new users to sign up" desligado.
--
-- Usuários que já existem não mudam. A auditoria dos perfis criados enquanto
-- POST /api/usuarios estava aberto (achado 3) é uma leitura à parte, com aprovação.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email, papel, ativo)
  values (
    new.id,
    coalesce(nullif(left(new.raw_user_meta_data->>'nome', 120), ''), split_part(new.email, '@', 1)),
    new.email,
    'operador',
    false
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

-- mantém o endurecimento de 0005: ninguém executa a função por RPC
revoke execute on function public.handle_new_user() from public, anon, authenticated;

comment on function public.handle_new_user() is
  'Cria o perfil de usuário novo do Auth como operador inativo. Papel e ativação só pela rota de admin (service role).';

-- ---------------------------------------------------------------------------
-- DESFAZER (volta ao gatilho de 0005; reabre o papel vindo do metadado):
--
-- create or replace function public.handle_new_user()
-- returns trigger
-- language plpgsql
-- security definer
-- set search_path = public
-- as $$
-- begin
--   insert into public.perfis (id, nome, email, papel)
--   values (
--     new.id,
--     coalesce(nullif(new.raw_user_meta_data->>'nome', ''), split_part(new.email, '@', 1)),
--     new.email,
--     coalesce((nullif(new.raw_user_meta_data->>'papel', ''))::public.papel_usuario, 'operador')
--   )
--   on conflict (id) do update set email = excluded.email;
--   return new;
-- end $$;
-- revoke execute on function public.handle_new_user() from public, anon, authenticated;
