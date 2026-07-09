-- O VÍNCULO - CORREÇÃO DE RLS: PSICÓLOGO VÊ O CLIENTE
--
-- PROBLEMA
-- A policy "Perfis visiveis" só permitia enxergar:
--   (a) o próprio perfil;
--   (b) perfis de psicólogos ativos.
-- Faltava o caso do psicólogo olhando para o CLIENTE que o agendou.
-- Resultado: nome e foto do cliente vinham nulos e a tela mostrava
-- o texto de fallback "Cliente" com avatar genérico.
--
-- SOLUÇÃO
-- Liberar a leitura do perfil do cliente apenas quando existe um
-- vínculo real entre as duas pontas: um agendamento ou uma conversa.
-- Continua proibido um psicólogo listar clientes aleatórios.
--
-- Rode no Supabase > SQL Editor.

drop policy if exists "Perfis visiveis" on public.perfis;

create policy "Perfis visiveis"
on public.perfis for select to authenticated
using (
  -- 1. O próprio perfil.
  id = auth.uid()

  -- 2. Perfis de psicólogos ativos (necessário para a busca do cliente).
  or exists (
    select 1
    from public.psicologos p
    where p.perfil_id = perfis.id
      and p.perfil_ativo = true
  )

  -- 3. Sou psicólogo e este perfil é de um cliente que tem
  --    agendamento comigo (pendente, confirmado, concluído ou cancelado).
  or exists (
    select 1
    from public.agendamentos a
    join public.psicologos p on p.id = a.psicologo_id
    where a.cliente_id = perfis.id
      and p.perfil_id = auth.uid()
  )

  -- 4. Trocamos mensagens (vale para os dois lados do chat).
  or exists (
    select 1
    from public.mensagens m
    where (m.remetente_id   = perfis.id and m.destinatario_id = auth.uid())
       or (m.destinatario_id = perfis.id and m.remetente_id   = auth.uid())
  )
);

-- =========================================================
-- CONFERÊNCIA
-- Rode logado como psicólogo, pelo app, e veja se o nome aparece.
-- Aqui no SQL Editor não há auth.uid(), então este select serve
-- só para confirmar que os agendamentos têm cliente vinculado.
-- =========================================================
select
  a.id            as agendamento,
  a.status,
  cli.nome        as cliente,
  (cli.foto_url is not null) as cliente_tem_foto,
  psi_perfil.nome as psicologo
from public.agendamentos a
join public.perfis cli        on cli.id = a.cliente_id
join public.psicologos p      on p.id = a.psicologo_id
join public.perfis psi_perfil on psi_perfil.id = p.perfil_id
order by a.data_consulta;
