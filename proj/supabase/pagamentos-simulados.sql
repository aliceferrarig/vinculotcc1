-- O VÍNCULO - PAGAMENTOS SIMULADOS
--
-- Nenhuma cobrança real acontece. Nenhum dado de cartão é armazenado:
-- guardamos apenas os 4 últimos dígitos digitados, para exibir no recibo.
--
-- Regras implementadas:
--   * Cliente agenda de graça. O pagamento só é liberado depois que o
--     psicólogo ACEITA (status = 'confirmado').
--   * Psicólogo: plano gratuito (preco = 0) não passa por checkout.
--     Planos pagos exigem um "pagamento".
--   * Alice Ferrari (psicóloga) recebe o plano Clínica de cortesia.
--
-- Rode no Supabase > SQL Editor.

-- =========================================================
-- 1. COLUNAS DE PAGAMENTO NO AGENDAMENTO
-- =========================================================
alter table public.agendamentos
  add column if not exists pago boolean not null default false,
  add column if not exists pago_em timestamptz;

-- =========================================================
-- 2. TABELA DE PAGAMENTOS (HISTÓRICO / RECIBOS)
-- =========================================================
create table if not exists public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  tipo text not null check (tipo in ('consulta', 'assinatura')),
  agendamento_id uuid references public.agendamentos(id) on delete set null,
  assinatura_id uuid references public.assinaturas(id) on delete set null,
  valor numeric(10,2) not null check (valor >= 0),
  ultimos4 text check (ultimos4 ~ '^[0-9]{4}$'),
  bandeira text,
  status text not null default 'aprovado'
    check (status in ('aprovado', 'recusado')),
  simulado boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.pagamentos enable row level security;

drop policy if exists "Pagamentos do proprio usuario" on public.pagamentos;
create policy "Pagamentos do proprio usuario"
on public.pagamentos for select to authenticated
using (perfil_id = auth.uid());

-- =========================================================
-- 3. PAGAR UMA CONSULTA (SIMULADO)
-- Só o cliente dono do agendamento, e só depois de confirmado.
-- =========================================================
create or replace function public.pagar_consulta(
  p_agendamento_id uuid,
  p_ultimos4 text default null,
  p_bandeira text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cliente uuid := auth.uid();
  v_ag public.agendamentos%rowtype;
  v_pagamento uuid;
begin
  if v_cliente is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select * into v_ag
  from public.agendamentos
  where id = p_agendamento_id
  for update;

  if not found then
    raise exception 'Agendamento não encontrado.';
  end if;

  if v_ag.cliente_id <> v_cliente then
    raise exception 'Este agendamento não é seu.';
  end if;

  if v_ag.status <> 'confirmado' then
    raise exception 'A consulta só pode ser paga depois que o psicólogo aceitar.';
  end if;

  if v_ag.pago then
    raise exception 'Esta consulta já foi paga.';
  end if;

  insert into public.pagamentos (
    perfil_id, tipo, agendamento_id, valor, ultimos4, bandeira, status
  ) values (
    v_cliente, 'consulta', v_ag.id, v_ag.valor, p_ultimos4, p_bandeira, 'aprovado'
  ) returning id into v_pagamento;

  update public.agendamentos
     set pago = true, pago_em = now(), updated_at = now()
   where id = v_ag.id;

  return v_pagamento;
end;
$$;

grant execute on function public.pagar_consulta(uuid, text, text) to authenticated;

-- =========================================================
-- 4. ASSINAR PLANO (SIMULADO) - agora registra o pagamento
-- Plano gratuito não exige cartão.
-- =========================================================
drop function if exists public.assinar_plano(bigint);

create or replace function public.assinar_plano(
  p_plano_id bigint,
  p_ultimos4 text default null,
  p_bandeira text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_psicologo uuid;
  v_preco numeric;
  v_assinatura uuid;
begin
  select id into v_psicologo
  from public.psicologos
  where perfil_id = auth.uid();

  if v_psicologo is null then
    raise exception 'Somente psicólogos podem assinar planos.';
  end if;

  select preco into v_preco
  from public.planos
  where id = p_plano_id and ativo = true;

  if v_preco is null then
    raise exception 'Plano indisponível.';
  end if;

  -- Planos pagos exigem os dados do cartão (simulado).
  if v_preco > 0 and (p_ultimos4 is null or p_ultimos4 !~ '^[0-9]{4}$') then
    raise exception 'Informe os dados de pagamento para assinar um plano pago.';
  end if;

  update public.assinaturas
     set status = 'cancelada', updated_at = now()
   where psicologo_id = v_psicologo and status = 'ativa';

  insert into public.assinaturas (
    psicologo_id, plano_id, status, data_inicio, data_renovacao
  ) values (
    v_psicologo, p_plano_id, 'ativa', current_date,
    case when v_preco > 0 then current_date + interval '30 days' else null end
  ) returning id into v_assinatura;

  if v_preco > 0 then
    insert into public.pagamentos (
      perfil_id, tipo, assinatura_id, valor, ultimos4, bandeira, status
    ) values (
      auth.uid(), 'assinatura', v_assinatura, v_preco, p_ultimos4, p_bandeira, 'aprovado'
    );
  end if;

  return v_assinatura;
end;
$$;

grant execute on function public.assinar_plano(bigint, text, text) to authenticated;

-- =========================================================
-- 5. CORTESIA: ALICE FERRARI NO PLANO CLÍNICA
-- Sem checkout, sem pagamento registrado.
-- Ajuste o nome abaixo se a conta dela tiver outra grafia.
-- =========================================================
do $$
declare
  v_psicologo uuid;
  v_plano bigint;
begin
  select ps.id into v_psicologo
  from public.psicologos ps
  join public.perfis pe on pe.id = ps.perfil_id
  where pe.tipo_usuario = 'psicologo'
    and lower(pe.nome) = lower('Alice Ferrari')
  limit 1;

  select id into v_plano from public.planos where nome = 'Clínica' limit 1;

  if v_psicologo is null then
    raise notice 'Psicóloga "Alice Ferrari" não encontrada. Nada foi alterado.';
    return;
  end if;

  if v_plano is null then
    raise notice 'Plano "Clínica" não encontrado. Nada foi alterado.';
    return;
  end if;

  update public.assinaturas
     set status = 'cancelada', updated_at = now()
   where psicologo_id = v_psicologo and status = 'ativa';

  insert into public.assinaturas (
    psicologo_id, plano_id, status, data_inicio, data_renovacao
  ) values (
    v_psicologo, v_plano, 'ativa', current_date, current_date + interval '365 days'
  );

  raise notice 'Alice Ferrari agora está no plano Clínica (cortesia).';
end;
$$;

-- =========================================================
-- 6. GARANTIR QUE OS DEMAIS PSICÓLOGOS COMECEM NO ESSENCIAL
-- =========================================================
insert into public.assinaturas (psicologo_id, plano_id, status, data_inicio)
select ps.id, pl.id, 'ativa', current_date
from public.psicologos ps
cross join lateral (select id from public.planos where nome = 'Essencial' limit 1) pl
where not exists (
  select 1 from public.assinaturas a
  where a.psicologo_id = ps.id and a.status = 'ativa'
);

-- =========================================================
-- 7. CONFERÊNCIA
-- =========================================================
select
  pe.nome            as psicologo,
  pl.nome            as plano,
  pl.preco,
  a.status,
  a.data_renovacao
from public.assinaturas a
join public.psicologos ps on ps.id = a.psicologo_id
join public.perfis pe     on pe.id = ps.perfil_id
join public.planos pl     on pl.id = a.plano_id
where a.status = 'ativa'
order by pe.nome;
