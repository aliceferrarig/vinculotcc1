-- O VÍNCULO - GÊNERO NO PERFIL + TRIAGEM QUE RESPEITA A PREFERÊNCIA
--
-- Rode DEPOIS de pagamentos-simulados.sql.
--
-- REGRAS
--   * Todo perfil (cliente e psicólogo) passa a ter 'genero'.
--   * Valores: 'feminino', 'masculino', 'outro', 'nao_informar'.
--   * Quem já está cadastrado começa como 'nao_informar' e pode mudar depois.
--   * Na triagem, se o cliente escolhe "mulher" ou "homem", só aparecem
--     psicólogos daquele gênero. Quem não informou o gênero SÓ aparece
--     quando o cliente marca "sem preferência".

-- =========================================================
-- 1. COLUNA DE GÊNERO
-- =========================================================
alter table public.perfis
  add column if not exists genero text not null default 'nao_informar';

-- Remove a constraint antiga (se existir) antes de recriar.
alter table public.perfis drop constraint if exists perfis_genero_check;
alter table public.perfis
  add constraint perfis_genero_check
  check (genero in ('feminino', 'masculino', 'outro', 'nao_informar'));

-- =========================================================
-- 2. NOVOS CADASTROS JÁ NASCEM COM O GÊNERO ESCOLHIDO
-- =========================================================
create or replace function public.criar_perfil_novo_usuario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  novo_psicologo_id uuid;
  v_genero text;
begin
  v_genero := coalesce(nullif(new.raw_user_meta_data ->> 'genero', ''), 'nao_informar');
  if v_genero not in ('feminino','masculino','outro','nao_informar') then
    v_genero := 'nao_informar';
  end if;

  insert into public.perfis (id, nome, tipo_usuario, genero)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'nome',''), split_part(new.email, '@', 1), 'Usuário'),
    case when new.raw_user_meta_data ->> 'tipo_usuario' = 'psicologo' then 'psicologo' else 'cliente' end,
    v_genero
  )
  on conflict (id) do update set
    nome = excluded.nome,
    tipo_usuario = excluded.tipo_usuario,
    genero = excluded.genero;

  if new.raw_user_meta_data ->> 'tipo_usuario' = 'psicologo' then
    insert into public.psicologos (
      perfil_id, crp, estado_crp, biografia, modalidade, valor_consulta, perfil_ativo
    ) values (
      new.id,
      coalesce(nullif(new.raw_user_meta_data ->> 'crp',''), 'CRP pendente'),
      coalesce(nullif(new.raw_user_meta_data ->> 'estado_crp',''), 'Não informado'),
      coalesce(new.raw_user_meta_data ->> 'biografia', ''),
      coalesce(new.raw_user_meta_data ->> 'modalidade', 'online'),
      coalesce((nullif(new.raw_user_meta_data ->> 'valor_consulta',''))::numeric, 0),
      true
    )
    on conflict (perfil_id) do update set
      crp = excluded.crp,
      estado_crp = excluded.estado_crp,
      biografia = excluded.biografia,
      modalidade = excluded.modalidade,
      valor_consulta = excluded.valor_consulta,
      perfil_ativo = true
    returning id into novo_psicologo_id;

    insert into public.psicologo_especialidades (psicologo_id, especialidade_id)
    select novo_psicologo_id, e.id
    from public.especialidades e
    where e.nome in (
      select jsonb_array_elements_text(coalesce(new.raw_user_meta_data -> 'especialidades', '[]'::jsonb))
    )
    on conflict do nothing;
  end if;

  return new;
end;
$$;

-- =========================================================
-- 3. TRIAGEM: FILTRA TAMBÉM POR GÊNERO
-- =========================================================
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
  v_preferencia text := nullif(p_respostas ->> 'preferencia', '');
  v_genero_alvo text;
  r record;
  v_score int;
  v_relevante boolean;
  v_gravados int := 0;
begin
  if v_cliente is null then
    raise exception 'Faça login para fazer a triagem.';
  end if;

  -- "mulher" -> feminino | "homem" -> masculino | resto -> sem filtro
  v_genero_alvo := case v_preferencia
    when 'mulher' then 'feminino'
    when 'homem'  then 'masculino'
    else null
  end;

  insert into public.triagens (cliente_id, respostas, concluida)
  values (v_cliente, p_respostas, true)
  returning id into v_triagem;

  for r in
    select ps.id,
           ps.modalidade,
           ps.valor_consulta,
           pe.genero,
           coalesce(bool_or(e.nome = v_tema), false) as tem_tema,
           coalesce(avg(a.nota), 0) as media
    from public.psicologos ps
    join public.perfis pe on pe.id = ps.perfil_id
    left join public.psicologo_especialidades pes on pes.psicologo_id = ps.id
    left join public.especialidades e on e.id = pes.especialidade_id
    left join public.avaliacoes a on a.psicologo_id = ps.id
    where ps.perfil_ativo = true
    group by ps.id, ps.modalidade, ps.valor_consulta, pe.genero
  loop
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

    -- Gênero: se o cliente pediu um gênero, só entra quem declarou aquele gênero.
    -- Quem não informou fica de fora (aparece apenas em "sem preferência").
    if v_genero_alvo is not null and r.genero <> v_genero_alvo then
      v_relevante := false;
    end if;

    if not v_relevante then
      continue;
    end if;

    v_score := 70;
    if r.tem_tema then v_score := v_score + 15; end if;
    if v_modalidade is not null and r.modalidade = v_modalidade then
      v_score := v_score + 5;
    end if;
    if v_preco_max is not null and r.valor_consulta <= v_preco_max * 0.8 then
      v_score := v_score + 5;
    end if;
    if v_genero_alvo is not null then v_score := v_score + 3; end if;
    v_score := v_score + least(4, round(r.media)::int);
    v_score := least(99, v_score);

    insert into public.recomendacoes (triagem_id, psicologo_id, compatibilidade)
    values (v_triagem, r.id, v_score)
    on conflict (triagem_id, psicologo_id) do nothing;

    v_gravados := v_gravados + 1;
  end loop;

  -- Plano B: ninguém casou com todos os critérios.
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
-- 4. CONFERÊNCIA
-- =========================================================
select nome, tipo_usuario, genero from public.perfis order by tipo_usuario, nome;
