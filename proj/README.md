# O Vínculo

Protótipo funcional de TCC para conectar clientes e psicólogos por meio de descoberta guiada, triagem e compatibilidade.

React + TypeScript + Vite + Tailwind + Supabase.

## Rodando o projeto

```bash
npm install
npm run dev
```

Crie um `.env.local` na raiz (mesma pasta deste README):

```
VITE_SUPABASE_URL=https://seuprojeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_suachave
```

Os dois valores estão em **Supabase → Project Settings → API**.
O Vite só lê variáveis de ambiente na inicialização: reinicie o servidor depois de criar o arquivo.

## Banco de dados

Rode os arquivos de `supabase/` no **SQL Editor**, nesta ordem:

| # | Arquivo | O que faz |
|---|---|---|
| 1 | `schema-completo.sql` | Tabelas, RLS, triggers e funções base. Roda uma vez. |
| 2 | `corrigir-rls-perfil-cliente.sql` | Permite ao psicólogo ver nome e foto dos clientes ligados a ele. |
| 3 | `pagamentos-simulados.sql` | Colunas `pago`/`pago_em`, tabela `pagamentos`, funções `pagar_consulta` e `assinar_plano`. Dá o plano Clínica de cortesia à Alice Ferrari. |
| 4 | `genero-e-triagem.sql` | Coluna `genero` em `perfis` e triagem que filtra por tema, modalidade, preço e gênero. |

Cada arquivo termina com um `select` de conferência. Se algum falhar, provavelmente falta rodar o anterior.

Os arquivos `atualizacao-final.sql`, `patch-funcoes-faltando.sql` e `triagem-relevante.sql` foram
substituídos pelos acima e ficam apenas como histórico.

## Contas de teste

Desligue a confirmação de e-mail em **Authentication → Sign In / Providers → Email**
(desmarque *Confirm email*) e use endereços de domínio reservado, como `@example.com`.

Para exercitar o fluxo completo você precisa de:

- uma conta **cliente**;
- a psicóloga **Alice Ferrari**, que já está no plano Clínica sem passar pelo checkout;
- um segundo **psicólogo**, que nasce no plano Essencial e precisa pagar para mudar de plano.

## Pagamentos

Tudo é **simulado**: nenhuma cobrança é feita e nenhum dado de cartão é armazenado
(guardamos só os 4 últimos dígitos, para o recibo). O cartão de teste `4242 4242 4242 4242`
já vem preenchido no checkout.

Fluxo da consulta: o cliente agenda de graça → o psicólogo aceita → o cliente paga.
Essa regra é imposta no banco, não apenas na interface.

## Gênero e triagem

`perfis.genero` aceita `feminino`, `masculino`, `outro` e `nao_informar`.
Quem escolhe **"Prefiro não informar"** só aparece para clientes que marcaram
**"Sem preferência"** na triagem.

A triagem grava as respostas em `triagens` e as recomendações em `recomendacoes`,
com a compatibilidade calculada pela função `registrar_triagem`.

## Notificações

Não existe tabela de notificações. Elas são derivadas dos dados reais — mensagens não
lidas, solicitações pendentes, consultas aceitas — em `src/services/notifications.ts`.
O estado de "lida" fica no `localStorage`.

## Identidade visual

- Tipografia única: **DM Sans**.
- Logo oficial nos cabeçalhos, menus, autenticação, modal e rodapé.
- Favicon em SVG (`public/favicon.svg`) com PNGs de fallback para Safari e iOS.
- Tema claro e escuro, aplicado antes do primeiro paint por um script em `index.html`.

## Estrutura

```
src/
├── assets/         Logo e imagens
├── components/     Layouts, UI compartilhada, chat, checkout, sino de notificações
├── hooks/          AuthContext (sessão + perfil)
├── lib/            Cliente Supabase
├── pages/          auth, client, psychologist, Landing
└── services/       Acesso a dados, um arquivo por domínio
```
