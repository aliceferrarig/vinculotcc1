-- VÍNCULO - ADICIONAR GÊNERO AOS PERFIS
-- Use este arquivo se você NÃO quer apagar o banco atual.
-- Supabase > SQL Editor > New query > cole tudo > Run.

alter table public.perfis
add column if not exists genero text not null default 'nao_informar';

alter table public.perfis
drop constraint if exists perfis_genero_check;

alter table public.perfis
add constraint perfis_genero_check
check (genero in ('mulher', 'homem', 'nao_informar'));

update public.perfis
set genero = 'nao_informar'
where genero is null
   or genero not in ('mulher', 'homem', 'nao_informar');

create or replace function public.garantir_meu_perfil()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  usuario auth.users%rowtype;
  novo_psicologo_id uuid;
begin
  select * into usuario from auth.users where id = auth.uid();
  if usuario.id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  insert into public.perfis(id,nome,tipo_usuario,genero)
  values (
    usuario.id,
    coalesce(nullif(usuario.raw_user_meta_data->>'nome',''), split_part(usuario.email,'@',1), 'Usuário'),
    case when usuario.raw_user_meta_data->>'tipo_usuario'='psicologo' then 'psicologo' else 'cliente' end,
    case
      when usuario.raw_user_meta_data->>'genero' in ('mulher','homem','nao_informar') then usuario.raw_user_meta_data->>'genero'
      else 'nao_informar'
    end
  )
  on conflict(id) do update set
    nome = coalesce(public.perfis.nome, excluded.nome),
    tipo_usuario = excluded.tipo_usuario,
    genero = coalesce(public.perfis.genero, excluded.genero);

  if usuario.raw_user_meta_data->>'tipo_usuario'='psicologo' then
    insert into public.psicologos(perfil_id,crp,estado_crp,biografia,modalidade,valor_consulta,perfil_ativo)
    values (
      usuario.id,
      coalesce(nullif(usuario.raw_user_meta_data->>'crp',''), 'CRP pendente'),
      coalesce(nullif(usuario.raw_user_meta_data->>'estado_crp',''), 'Não informado'),
      coalesce(usuario.raw_user_meta_data->>'biografia',''),
      coalesce(usuario.raw_user_meta_data->>'modalidade','online'),
      coalesce((nullif(usuario.raw_user_meta_data->>'valor_consulta',''))::numeric,0),
      true
    )
    on conflict(perfil_id) do update set perfil_ativo = true
    returning id into novo_psicologo_id;
  end if;
end;
$$;

grant execute on function public.garantir_meu_perfil() to authenticated;
