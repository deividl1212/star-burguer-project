-- Star Burguer — opção de deixar o card do kit pulsando (destaque visual)
alter table public.kits
  add column if not exists pulsar boolean not null default false;
