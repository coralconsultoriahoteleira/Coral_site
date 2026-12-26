-- Etapa 3 do Comercial: o serviço lê os pedidos novos pela função site-lead. Pode ser rodado de novo sem mudar nada.
-- Com o "default now()", os pedidos que já existem nascem como entregues; os que chegarem depois, não.
alter table public.site_leads add column if not exists entregue_comercial_em timestamptz default now();
alter table public.site_leads alter column entregue_comercial_em drop default;
create table if not exists public.comercial_segredo (id int primary key check (id = 1), hash text not null);
alter table public.comercial_segredo enable row level security;   -- sem política: só a função, com a service role
revoke all on public.comercial_segredo from anon, authenticated;
