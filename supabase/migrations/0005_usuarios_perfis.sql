-- Usuários e perfis do Zambianco Agro ERP
-- Perfil de aplicação vinculado ao auth.users, com papel e status,
-- criado automaticamente no registro do usuário (trigger).
-- Aplicada no projeto nlohzfcaybxxtcdknevm em 19/08/2026 (migração "usuarios_perfis").

do $$ begin
  create type public.papel_usuario as enum ('admin', 'gestor', 'operador');
exception when duplicate_object then null; end $$;

create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null unique,
  papel public.papel_usuario not null default 'operador',
  ativo boolean not null default true,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.perfis is 'Perfil de aplicação de cada usuário (auth.users): nome, papel e status.';
comment on column public.perfis.papel is 'admin: gestão total (inclui usuários); gestor: gestão operacional; operador: uso diário.';

-- updated_at automático
create or replace function public.perfis_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_perfis_updated_at on public.perfis;
create trigger trg_perfis_updated_at
  before update on public.perfis
  for each row execute function public.perfis_set_updated_at();

-- Cria o perfil automaticamente quando um usuário é registrado no Auth.
-- nome e papel podem vir em raw_user_meta_data ({"nome": "...", "papel": "gestor"}).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email, papel)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'nome', ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce((nullif(new.raw_user_meta_data->>'papel', ''))::public.papel_usuario, 'operador')
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helpers de autorização (security definer para não recursionar com RLS)
create or replace function public.papel_usuario_atual()
returns public.papel_usuario
language sql stable security definer
set search_path = public
as $$ select papel from public.perfis where id = auth.uid() and ativo $$;

create or replace function public.eh_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$ select coalesce(public.papel_usuario_atual() = 'admin', false) $$;

-- RLS: leitura segue o padrão das demais tabelas do ERP (API server-side com
-- chave anon); escrita fica restrita a admins autenticados — a API de gestão
-- de usuários usa a service role, que não passa por RLS.
alter table public.perfis enable row level security;

drop policy if exists perfis_select on public.perfis;
create policy perfis_select on public.perfis
  for select to anon, authenticated using (true);

drop policy if exists perfis_admin_update on public.perfis;
create policy perfis_admin_update on public.perfis
  for update to authenticated using (public.eh_admin()) with check (public.eh_admin());

drop policy if exists perfis_admin_delete on public.perfis;
create policy perfis_admin_delete on public.perfis
  for delete to authenticated using (public.eh_admin());

-- ---------------------------------------------------------------------------
-- Endurecimento (advisors do Supabase; aplicado como migração
-- "usuarios_perfis_hardening")

-- search_path fixo no trigger de updated_at
create or replace function public.perfis_set_updated_at()
returns trigger language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- handle_new_user só roda via trigger — ninguém precisa executá-la via RPC
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Helpers de RLS: só o papel authenticated precisa executar (avaliação de policy)
revoke execute on function public.papel_usuario_atual() from public, anon;
revoke execute on function public.eh_admin() from public, anon;
grant execute on function public.papel_usuario_atual() to authenticated;
grant execute on function public.eh_admin() to authenticated;
