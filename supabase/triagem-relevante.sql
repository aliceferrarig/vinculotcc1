-- O VÍNCULO - TRIAGEM RELEVANTE
--
-- PROBLEMA
-- A versão anterior dava nota a TODOS os psicólogos ativos (mínimo 55)
-- e gravava todos como recomendação. Resultado: a tela de resultados
-- listava a plataforma inteira, e a triagem parecia decorativa.
--
-- SOLUÇÃO
-- Só vira recomendação quem realmente casa com as respostas:
--   * tema: precisa ter a especialidade escolhida;
--   * modalidade: precisa atender a modalidade pedida (ou ser 'ambos');
--   * preço: precisa caber no teto informado.
-- Se ninguém passar no filtro, gravamos os 3 melhores como plano B,
-- para o cliente nunca ficar com a tela vazia.
--
-- Rode no Supabase > SQL Editor.

create or replace function public.registrar_triagem(p_respostas jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cliente uuid := auth.uid();
  v_triagem uuid;
  v_tema text := nullif(p_respostas ->> 'tema', '');
  v_modalidade text := nullif(p_respostas ->> 'modalidade', '');
  v_preco_max numeric := nullif(p_respostas ->> 'preco_max', '')::numeric;
  r record;
  v_score int;
  v_relevante boolean;
  v_gravados int := 0;
begin
  if v_cliente is null then
    raise exception 'Faça login para fazer a triagem.';
  end if;

  insert into public.triagens (cliente_id, respostas, concluida)
  values (v_cliente, p_respostas, true)
  returning id into v_triagem;

  for r in
    select ps.id,
           ps.modalidade,
           ps.valor_consulta,
           coalesce(bool_or(e.nome = v_tema), false) as tem_tema,
           coalesce(avg(a.nota), 0) as media
    from public.psicologos ps
    left join public.psicologo_especialidades pe on pe.psicologo_id = ps.id
    left join public.especialidades e on e.id = pe.especialidade_id
    left join public.avaliacoes a on a.psicologo_id = ps.id
    where ps.perfil_ativo = true
    group by ps.id, ps.modalidade, ps.valor_consulta
  loop
    -- Relevância: cada critério informado precisa ser atendido.
    v_relevante := true;

    if v_tema is not null and not r.tem_tema then
      v_relevante := false;
    end if;

    if v_modalidade is not null and v_modalidade <> 'tanto_faz'
       and r.modalidade <> 'ambos' and r.modalidade <> v_modalidade then
      v_relevante := false;
    end if;

    if v_preco_max is not null and r.valor_consulta > v_preco_max then
      v_relevante := false;
    end if;

    if not v_relevante then
      continue;
    end if;

    -- Pontuação de quem passou no filtro.
    v_score := 70;
    if r.tem_tema then v_score := v_score + 15; end if;
    if v_modalidade is not null and r.modalidade = v_modalidade then
      v_score := v_score + 5;
    end if;
    if v_preco_max is not null and r.valor_consulta <= v_preco_max * 0.8 then
      v_score := v_score + 5;
    end if;
    v_score := v_score + least(4, round(r.media)::int);
    v_score := least(99, v_score);

    insert into public.recomendacoes (triagem_id, psicologo_id, compatibilidade)
    values (v_triagem, r.id, v_score)
    on conflict (triagem_id, psicologo_id) do nothing;

    v_gravados := v_gravados + 1;
  end loop;

  -- Plano B: ninguém casou com todos os critérios.
  -- Grava os 3 mais bem avaliados, com nota baixa, para não deixar a tela vazia.
  if v_gravados = 0 then
    insert into public.recomendacoes (triagem_id, psicologo_id, compatibilidade)
    select v_triagem, melhores.psicologo_id, melhores.compat
    from (
      select ps.id as psicologo_id,
             least(69, 50 + least(9, round(coalesce(avg(a.nota),0))::int) * 2) as compat
      from public.psicologos ps
      left join public.avaliacoes a on a.psicologo_id = ps.id
      where ps.perfil_ativo = true
      group by ps.id
      order by 2 desc
      limit 3
    ) melhores
    on conflict (triagem_id, psicologo_id) do nothing;
  end if;

  return v_triagem;
end;
$$;

grant execute on function public.registrar_triagem(jsonb) to authenticated;

-- =========================================================
-- CONFERÊNCIA: as colunas de pagamento existem?
-- Se este select falhar, você ainda não rodou pagamentos-simulados.sql,
-- e é por isso que "Seus agendamentos" aparece vazio.
-- =========================================================
select
  count(*) as total_agendamentos,
  count(*) filter (where pago) as pagos
from public.agendamentos;
