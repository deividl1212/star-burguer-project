-- ============================================================
-- Star Burguer — Foto do hambúrguer montado nos cards dos kits
-- Rodar uma vez no SQL Editor do Supabase.
-- ============================================================

-- Novos campos do kit
alter table public.kits
  add column if not exists imagem_url text,
  add column if not exists imagem_path text;

-- Pasta (bucket) pública para as fotos dos kits
insert into storage.buckets (id, name, public)
values ('kits', 'kits', true)
on conflict (id) do update set public = true;

-- Qualquer um pode ver; só o admin logado pode enviar, trocar e apagar
drop policy if exists "Fotos kits leitura publica" on storage.objects;
create policy "Fotos kits leitura publica" on storage.objects
  for select using (bucket_id = 'kits');

drop policy if exists "Fotos kits envio admin" on storage.objects;
create policy "Fotos kits envio admin" on storage.objects
  for insert to authenticated with check (bucket_id = 'kits');

drop policy if exists "Fotos kits troca admin" on storage.objects;
create policy "Fotos kits troca admin" on storage.objects
  for update to authenticated using (bucket_id = 'kits');

drop policy if exists "Fotos kits remocao admin" on storage.objects;
create policy "Fotos kits remocao admin" on storage.objects
  for delete to authenticated using (bucket_id = 'kits');
