-- ============================================================
-- Star Burguer — Relógio de contagem regressiva nos banners
-- Rodar uma vez no SQL Editor do Supabase.
-- ============================================================

-- Novos campos do banner
alter table public.banners
  add column if not exists contador_ativo boolean not null default false,
  add column if not exists contador_texto text;

-- Recria a função pública que o site usa para listar os banners no ar,
-- agora devolvendo todas as colunas (inclusive as do relógio).
drop function if exists public.listar_banners_ativos();

create function public.listar_banners_ativos()
returns setof public.banners
language sql
stable
security definer
set search_path = public
as $$
  select *
    from public.banners
   where ativo
     and (inicio_em is null or inicio_em <= now())
     and (fim_em is null or fim_em > now())
   order by ordem asc, criado_em desc;
$$;

grant execute on function public.listar_banners_ativos() to anon, authenticated;
