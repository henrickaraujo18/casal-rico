# Finanças do Casal — Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Objetivo:** construir o site (PWA) de finanças do casal descrito no design: lançamento rápido, regras de cartão e fatura, painel com indicadores, faturas, extrato, contas, planejamento, terceiros e importação de faturas.

**Arquitetura:** Next.js (App Router, TypeScript) na Vercel, com Supabase (Postgres + Auth + RLS) como banco e login. Toda regra financeira fica em funções puras em `src/dominio/`, testadas com Vitest. As telas leem do banco por funções em `src/dados/`, que convertem linhas em tipos do domínio, e escrevem por Server Actions. O visual é o CSS de vidro do protótipo aprovado, portado para componentes React.

**Stack:** Next.js 16 · React 19 · TypeScript · Supabase (`@supabase/supabase-js`, `@supabase/ssr`) · Vitest · Playwright · `@anthropic-ai/sdk` + `zod` (leitura de PDF).

**Spec:** `docs/superpowers/specs/2026-12-09-financas-casal-design.md`
**Referência visual:** `prototipo/index.html` (aprovado; dados falsos). As telas devem reproduzir a sua aparência e os seus comportamentos.

## Restrições globais

- Idioma pt-BR em toda a interface. Moeda: R$ com vírgula decimal (`Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})`). Fuso: `America/Sao_Paulo`.
- Valores sempre em **centavos inteiros** (`number` em TS, `bigint` no Postgres). Nunca usar float para dinheiro.
- Datas de lançamento, fechamento e vencimento são **datas sem hora**: `date` no Postgres e string `YYYY-MM-DD` na fronteira. "Hoje" é calculado no fuso de São Paulo. Nunca usar `toISOString()` para obter a data do dia.
- Campos obrigatórios ao lançar: **valor, forma de pagamento e categoria**. Todo o resto é opcional ou tem padrão.
- Formas de pagamento: `dinheiro` | `pix` | `debito` | `credito`.
- Tipos de lançamento: `despesa` | `receita` | `transferencia` | `ajuste` | `recebimento_terceiro`.
- Transferências (incluindo pagamento de fatura), ajustes e recebimentos de terceiros **nunca** contam como despesa nem receita nos indicadores.
- Compras com `terceiro_id` ficam fora de **todos** os indicadores do casal, mas continuam no extrato e no total da fatura.
- Toda tabela tem `casa_id`, e uma política RLS limita o acesso aos membros da casa.
- A chave da API da Anthropic (`ANTHROPIC_API_KEY`) só existe no servidor. O PDF importado não é guardado.
- Gráficos são SVG/HTML próprios, portados do protótipo. Não usar biblioteca de gráficos. Isso substitui o "Recharts" da seção 6 do spec, porque o protótipo aprovado já define os gráficos.
- Toda animação é desligada com `prefers-reduced-motion: reduce`.
- Funciona sem rolagem lateral em 360px de largura. Alvos de toque têm pelo menos 44px e inputs têm 16px.
- Fora da v1: Open Finance, modo sem internet, investimentos, outras moedas, importação de histórico.

## Foco de revisão

1. **Valor digitado no formato brasileiro** ("1.234,56", "87,5", "R$ 10", "87.50"): deve virar o valor certo em centavos. Texto inválido ou zero mostra erro e nunca salva R$ 0,00. Teste na Tarefa 2.
2. **Virada de ano e dias que não existem no mês** (compra em 28/12 num cartão que fecha dia 25; fechamento dia 31 em fevereiro): a fatura e o vencimento caem nas datas certas. Testes na Tarefa 3.
3. **Lançamento feito tarde da noite** (23h30 em São Paulo, que já é o dia seguinte em UTC): a data padrão é a de hoje em São Paulo. Teste na Tarefa 2.
4. **Importar a mesma fatura duas vezes:** a segunda importação marca todas as linhas como "Já lançada" e não cria nada. Teste na Tarefa 6.
5. **Mês sem nenhuma receita lançada:** os indicadores não dividem por zero. A taxa de poupança mostra "—", e o semáforo fica vermelho se houver gastos. Teste na Tarefa 4.

---

## Estrutura de arquivos

```
src/
  dominio/                 regras puras, sem I/O (Vitest)
    tipos.ts               tipos compartilhados do domínio
    dinheiro.ts            parse/format de valores, divisão de parcelas
    datas.ts               datas sem hora, mês-índice, hoje em SP
    fatura.ts              em qual fatura cai, vencimento, parcelas
    indicadores.ts         todas as contas do painel e semáforo
    contas.ts              saldo de conta, conferir saldo
    terceiros.ts           quanto cada terceiro deve
    importacao.ts          classificar linhas importadas
    importacao-arquivos.ts parsers CSV e OFX
  dados/                   leitura do Supabase → tipos do domínio (server-only)
  lib/supabase/            clientes servidor/navegador e middleware de sessão
  lib/anthropic/ler-fatura.ts  extração de PDF com Claude
  componentes/             UI portada do protótipo (vidro, gráficos, chips…)
  app/
    globals.css            CSS do protótipo
    (auth)/entrar, (auth)/convite/[token]
    (app)/layout.tsx       casca com navegação
    (app)/painel, extrato, lancar, faturas, faturas/importar, contas, receber, planejamento, configuracoes
    api/importar/route.ts
    manifest.ts
supabase/migrations/       SQL versionado
tests/                     Vitest (unidade e integração) e Playwright (e2e)
```

---

### Tarefa 1: Base do projeto e casca visual

**Arquivos:**
- Criar: o projeto Next.js na raiz do repositório (que já tem `docs/` e `prototipo/`), `vitest.config.ts`, `playwright.config.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, `src/componentes/Navegacao.tsx`, `src/componentes/FundoLuzes.tsx`, `.env.example`
- Teste: `tests/unidade/sanidade.test.ts`, `tests/e2e/casca.spec.ts`

**Interfaces:**
- Produz: classes CSS do protótipo (`.gl`, `.chip`, `.btn`, `.meter`, `.kpi`, `.row`, `.top`, `.g`, `.s4`…`.s8`, `.in`) disponíveis globalmente; `<Navegacao rotaAtiva: string />` com os links Painel, Extrato, Lançar (+), Faturas, A receber.

- [ ] **Passo 1:** Rodar `npx create-next-app@latest . --ts --app --src-dir --eslint --no-tailwind --import-alias "@/*" --use-npm --yes`, mantendo `docs/` e `prototipo/`. Instalar `vitest @vitejs/plugin-react @playwright/test` como dependências de desenvolvimento. Scripts: `test` (vitest run tests/unidade), `test:integracao` (vitest run tests/integracao), `e2e` (playwright test).
- [ ] **Passo 2:** Escrever `tests/unidade/sanidade.test.ts` com `expect(1+1).toBe(2)` e rodar `npm test`. Esperado: PASS.
- [ ] **Passo 3:** Copiar o bloco `<style>` de `prototipo/index.html` para `src/app/globals.css`, sem alterações. Carregar Plus Jakarta Sans com `next/font/google` (pesos 400, 500, 600, 700 e 800) e aplicar no `<body>`. Usar `lang="pt-BR"` e a viewport do protótipo.
- [ ] **Passo 4:** `FundoLuzes` renderiza `<div class="sky"><i/><i/><i/></div>`. `Navegacao` reproduz o `<nav class="gl">` do protótipo e usa `usePathname` para marcar o link ativo (`.on`). Também reproduz o efeito de brilho que segue o ponteiro (atualiza `--mx` e `--my` no `.gl` sob o ponteiro, num único listener no layout).
- [ ] **Passo 5:** Escrever `tests/e2e/casca.spec.ts`: abrir `/painel` em 390×844 e checar que `nav a` tem 5 itens e que `document.documentElement.scrollWidth <= 390`. Repetir em 1280×800 e checar que a navegação está à esquerda (`nav` com `getBoundingClientRect().left < 50`). Rodar `npm run e2e -- --trace off`. Esperado: PASS. A página do painel ainda pode ser um texto provisório.
- [ ] **Passo 6:** Commit `feat: base do projeto com visual de vidro do protótipo`.

---

### Tarefa 2: Dinheiro e datas

**Arquivos:**
- Criar: `src/dominio/tipos.ts`, `src/dominio/dinheiro.ts`, `src/dominio/datas.ts`
- Teste: `tests/unidade/dinheiro.test.ts`, `tests/unidade/datas.test.ts`

**Interfaces:**
- Produz:
  - `parseValor(texto: string): number | null`: centavos, ou `null` se inválido ou ≤ 0
  - `formatBRL(centavos: number): string` e `formatBRLCurto(centavos: number): string` ("R$ 19 mil" a partir de R$ 10.000)
  - `dividirParcelas(total: number, n: number): number[]`: os centavos que sobram vão para a 1ª parcela
  - `type DataISO = string` (`YYYY-MM-DD`)
  - `hojeSP(agora?: Date): DataISO`
  - `dataNoMes(ano: number, mes0: number, dia: number): DataISO`: limita o dia ao último dia do mês e aceita `mes0` fora de 0–11 (rola o ano)
  - `indiceMes(d: DataISO): number` (= ano×12 + mês0)
  - `diasNoMes(indice: number): number`
  - `somarMeses(d: DataISO, n: number): DataISO`
  - `diferencaDias(a: DataISO, b: DataISO): number`
  - `rotuloMes(indice: number): string` ("Dezembro 2026")

- [ ] **Passo 1: testes que falham.**
  - `parseValor`: `"1.234,56"`→123456; `"87,5"`→8750; `"R$ 10"`→1000; `"87.50"`→8750; `"0"`→null; `"abc"`→null; `""`→null.
  - `formatBRL(123456)` contém `"1.234,56"`.
  - `dividirParcelas(10000,3)` → `[3334,3333,3333]`; `dividirParcelas(1500,1)` → `[1500]`.
  - `hojeSP(new Date('2026-12-29T02:30:00Z'))` → `'2026-12-28'` (23h30 em SP).
  - `dataNoMes(2027,1,31)` → `'2027-02-28'`; `dataNoMes(2026,12,3)` → `'2027-01-03'`.
  - `indiceMes('2026-12-05')` → `2026*12+11`.
  - `diasNoMes(indiceMes('2028-02-01'))` → 29.
  - `rotuloMes(indiceMes('2026-12-01'))` → `'Dezembro 2026'`.
- [ ] **Passo 2:** rodar `npm test`. Esperado: FAIL, porque os módulos ainda não existem.
- [ ] **Passo 3: implementar.** Em `parseValor`, depois de remover "R$" e espaços: se houver vírgula, os pontos são separadores de milhar e a vírgula é decimal. Se não houver vírgula e houver um único ponto seguido de 1 ou 2 dígitos, o ponto é decimal. `hojeSP` usa `Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo'})`. Toda a aritmética de datas trabalha com ano, mês e dia inteiros, sem `Date` em UTC.
- [ ] **Passo 4:** rodar `npm test`. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat(dominio): valores em centavos e datas sem hora`.

---

### Tarefa 3: Regras de fatura e parcelas

**Arquivos:**
- Criar: `src/dominio/fatura.ts`
- Teste: `tests/unidade/fatura.test.ts`

**Interfaces:**
- Consome: `dataNoMes`, `indiceMes`, `somarMeses`, `dividirParcelas` (Tarefa 2).
- Produz:
  - `type CartaoRegra = { id: string; diaFechamento: number; diaVencimento: number }`
  - `faturaDaCompra(c: CartaoRegra, dataCompra: DataISO, deslocamento = 0): { fechamento: DataISO; vencimento: DataISO; chave: string }`, com `chave = \`${c.id}:${fechamento.slice(0,7)}\``
  - `type ParcelaGerada = { numero: number; total: number; valor: number; mesCompetencia: number; fatura: {fechamento; vencimento; chave} | null }`
  - `gerarParcelas(args: { valorTotal: number; parcelas: number; dataCompra: DataISO; cartao: CartaoRegra | null; primeiraParcela?: number }): ParcelaGerada[]`

- [ ] **Passo 1: testes que falham.** Valores da seção 8.1 do spec.
  - Nubank (fecha 3, vence 10): compra `2026-12-02` → fecha `2026-12-03`, vence `2026-12-10`.
  - Nubank: compra `2026-12-03` (dia do fechamento) → fecha `2027-01-03`, vence `2027-01-10`.
  - Inter (fecha 25, vence 5): compra `2026-12-10` → fecha `2026-12-25`, vence `2027-01-05`.
  - Inter: compra `2026-12-28` → fecha `2027-01-25`, vence `2027-02-05`.
  - Fecha 31, vence 8: compra `2027-02-10` → fecha `2027-02-28`, vence `2027-03-08`.
  - Fecha 15, vence 22: compra `2026-12-14` → vence `2026-12-22` (vencimento > fechamento cai no mesmo mês).
  - `gerarParcelas({valorTotal:10000, parcelas:3, dataCompra:'2026-12-12', cartao:nubank})` → valores `[3334,3333,3333]`, `mesCompetencia` de dez/26, jan/27 e fev/27, e vencimentos `2027-01-10`, `2027-02-10` e `2027-03-10`.
  - `gerarParcelas({valorTotal:189*10*100, parcelas:10, primeiraParcela:3, dataCompra:'2026-10-20', cartao:nubank})` → 8 parcelas, numeradas de 3 a 10. A parcela 3 cai na fatura que fecha `2027-01-03` (seção 8.7, item 4).
  - `gerarParcelas` com `cartao:null` (Pix) → 1 parcela, `fatura:null`, `mesCompetencia` = mês da compra.
- [ ] **Passo 2:** rodar `npm test -- fatura`. Esperado: FAIL.
- [ ] **Passo 3: implementar.** A regra é a da seção 8.1. A parcela k usa `faturaDaCompra(c, dataCompra, k-1)` e tem `mesCompetencia = indiceMes(dataCompra) + (k-1)`, como na seção 8.4. Com `primeiraParcela` p > 1, os valores vêm de `dividirParcelas(valorTotal, total)` e são gerados só os de índice p em diante.
- [ ] **Passo 4:** rodar `npm test -- fatura`. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat(dominio): fatura certa por fechamento e parcelas`.

---

### Tarefa 4: Indicadores do painel

**Arquivos:**
- Criar: `src/dominio/indicadores.ts`; acrescentar `Lancamento` em `src/dominio/tipos.ts`
- Teste: `tests/unidade/indicadores.test.ts`

**Interfaces:**
- Produz:
  - Em `tipos.ts`: `type Lancamento = { id: string; tipo: 'despesa'|'receita'|'transferencia'|'ajuste'|'recebimento_terceiro'; valor: number; data: DataISO; mesCompetencia: number; forma: 'dinheiro'|'pix'|'debito'|'credito'|null; categoria: string | null; membroId: string; terceiroId: string | null; contaId: string | null; contaDestinoId: string | null; cartaoId: string | null; faturaId: string | null; vencimento: DataISO | null; parcela: { numero: number; total: number; grupoId: string } | null; descricao: string; dividaId: string | null; recorrenciaId: string | null }`
  - `type Filtro = { membroId?: string }`
  - `gastosDoMes(l: Lancamento[], mes: number, f?: Filtro): Lancamento[]`: só `despesa`, sem terceiro, `mesCompetencia === mes`
  - `receitasDoMes(...)`: idem, só `receita`
  - `porCategoria(l, mes, f?): { categoria: string; valor: number }[]` (decrescente)
  - `maioresGastos(l, mes, n, f?)`
  - `CATEGORIAS_FIXAS = ['Moradia','Dívidas','Assinaturas','Educação']`
  - `paraOndeFoiRenda(l, mes, f?): { fixos: number; diaADia: number; sobra: number; base: number }`. Fixos são as categorias fixas mais qualquer parcela (`parcela.total > 1`).
  - `rendaBase(receitasRecorrentes: number, l, mes, f?): number`: as receitas recorrentes, ou, se forem 0, a média das receitas dos 3 meses anteriores
  - `comprometimento(l, mes, rendaBase, saldoFaturasParciais, f?): number`: (parcelas do mês + despesas em 'Dívidas' + saldo de faturas pagas parcialmente) ÷ renda base, com 0 se a base for 0
  - `saude(args: { l; mes; limites: Record<string, number>; rendaBase: number; saldoFaturasParciais: number; f? }): { nivel: 'verde'|'amarelo'|'vermelho'; motivos: string[]; taxaPoupanca: number | null; comprometimento: number; entrou: number; saiu: number }`
  - `serieMensal(l, mesFinal, meses, hoje: DataISO, f?): { mes; entrou; saiu; taxaPoupanca: number|null; gastoPorDia; projecao; parteCredito; custoFixo }[]`. `gastoPorDia` usa os dias decorridos se o mês for o atual. `projecao` é o gasto por dia × dias do mês no mês atual, ou o total nos demais.
  - `reservaEmMeses(valorReserva: number, l, mes, f?): number`: valor ÷ média de gastos dos 3 meses anteriores
  - `mapaCalor(l, mes, f?): Record<number, number>`: dia → soma das despesas com `data` no mês e (sem parcela ou parcela 1)
  - `variacaoCategoria(l, mes, categoria, f?): number | null`: (mês − média de 3 meses) ÷ média
  - `porMembro(l, mes): Record<string, number>`

- [ ] **Passo 1: testes que falham.** Montar lançamentos com um helper `lanc(parcial)`.
  - Renda 1.000.000 (R$ 10 mil), gastos de R$ 8.500, nada estourado e comprometimento de 13% → `verde`, `motivos=[]`, `taxaPoupanca≈0.15`.
  - Gastos de R$ 9.500 → `amarelo`, com o motivo "Sobrou menos de 10% da renda".
  - Gastos de R$ 10.500 → `vermelho`, com o motivo "Gastaram mais do que entrou".
  - Comprometimento de 55% → `vermelho`, com o motivo "Mais de 50% da renda comprometida".
  - Limite de Mercado R$ 1.200 e gasto de R$ 1.300 com sobra de 20% → `amarelo`, com o motivo "Mercado passou do limite".
  - Comprometimento de 35% com o resto saudável → `amarelo`, com o motivo "Comprometimento acima de 30%".
  - Despesa com `terceiroId` não entra em `gastosDoMes`, `porCategoria` nem `saude`.
  - `transferencia`, `ajuste` e `recebimento_terceiro` não entram em entrou nem em saiu.
  - **Foco de revisão 5:** um mês sem receitas e com R$ 100 de gasto → `taxaPoupanca === null` e `nivel === 'vermelho'`. Nenhum valor `NaN` ou `Infinity` em `serieMensal`.
  - A parcela 2 de uma compra de dezembro conta em janeiro (`mesCompetencia`).
  - `mapaCalor` soma por dia e ignora as parcelas 2 e seguintes.
  - O filtro `membroId` restringe todas as funções.
- [ ] **Passo 2:** rodar `npm test -- indicadores`. Esperado: FAIL.
- [ ] **Passo 3: implementar.** Os limiares e os textos dos motivos são os da seção 8.6 do spec, exatamente: verde se sobra ≥ 10%, nenhum limite estourado e comprometimento ≤ 30%; vermelho se gastou mais do que entrou ou comprometimento > 50%; amarelo nos demais casos.
- [ ] **Passo 4:** rodar `npm test -- indicadores`. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat(dominio): indicadores e semáforo de saúde`.

---

### Tarefa 5: Saldo de conta e terceiros

**Arquivos:**
- Criar: `src/dominio/contas.ts`, `src/dominio/terceiros.ts`
- Teste: `tests/unidade/contas.test.ts`, `tests/unidade/terceiros.test.ts`

**Interfaces:**
- Consome: `Lancamento` (Tarefa 4).
- Produz:
  - `saldoConta(contaId: string, saldoInicial: number, l: Lancamento[], ate: DataISO): number`. Somam: receita, recebimento_terceiro e transferência com `contaDestinoId = contaId`. Subtraem: despesa não-crédito e transferência com `contaId = contaId`. `ajuste` entra com sinal. Só contam lançamentos com `data ≤ ate`.
  - `ajusteParaConferir(saldoCalculado: number, saldoReal: number): number | null`: a diferença, ou null se for zero
  - `saldoTerceiro(terceiroId: string, l: Lancamento[], ate: DataISO): { emAberto: number; futuro: number; recebido: number }`. `emAberto` = despesas do terceiro vencidas até `ate` (vencimento, ou data se não houver vencimento) − recebimentos. `futuro` = parcelas que vencem depois de `ate`.

- [ ] **Passo 1: testes que falham.**
  - Saldo inicial R$ 1.000, receita R$ 500, Pix de R$ 200 e débito de R$ 100 → R$ 1.200.
  - Uma despesa no crédito não altera a conta.
  - Pagamento de fatura de R$ 300 (transferência da conta para o cartão) → −R$ 300 na conta.
  - Ajuste de −R$ 50 → −R$ 50.
  - Lançamento com data depois de `ate` é ignorado.
  - `ajusteParaConferir(120000, 118000)` → −2000; com os valores iguais → null.
  - Terceiro "Mãe" com tênis 3x R$ 130 (vencimentos 10/12, 10/01 e 10/02) e recebimento de R$ 130, com `ate = 2027-01-31` → `emAberto` 13000, `futuro` 13000, `recebido` 13000.
- [ ] **Passo 2:** rodar `npm test -- contas terceiros`. Esperado: FAIL.
- [ ] **Passo 3:** implementar conforme as assinaturas.
- [ ] **Passo 4:** rodar os mesmos testes. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat(dominio): saldo de conta, conferir saldo e terceiros`.

---

### Tarefa 6: Importação — classificar linhas e ler CSV/OFX

**Arquivos:**
- Criar: `src/dominio/importacao.ts`, `src/dominio/importacao-arquivos.ts`
- Teste: `tests/unidade/importacao.test.ts`, `tests/unidade/importacao-arquivos.test.ts`, `tests/fixtures/fatura-exemplo.csv`, `tests/fixtures/fatura-exemplo.ofx`

**Interfaces:**
- Consome: `Lancamento`, `diferencaDias`.
- Produz:
  - `type LinhaFatura = { data: DataISO; descricao: string; valor: number; parcela: { atual: number; total: number } | null }` (estorno tem valor negativo)
  - `type FaturaLida = { linhas: LinhaFatura[]; fechamento: DataISO | null; vencimento: DataISO | null; total: number | null }`
  - `type StatusLinha = 'ja_lancada' | 'nova' | 'parcela_existente' | 'parcelamento_em_andamento'`
  - `classificarLinhas(linhas: LinhaFatura[], existentes: Lancamento[] /* do mesmo cartão */): { linha: LinhaFatura; status: StatusLinha; lancamentoId: string | null }[]`
  - `sugerirCategoria(descricao: string, aprendizado: Record<string, string>): string | null`, com a chave normalizada por `normalizarDescricao`
  - `normalizarDescricao(s: string): string`: minúsculas, sem acentos, sem dígitos nem sufixo "x/y", espaços colapsados
  - `lerCSV(texto: string): FaturaLida` e `lerOFX(texto: string): FaturaLida`
  - `extrairParcelaDaDescricao(s: string): { descricao: string; parcela: {atual,total} | null }`: reconhece "3/10", "03/10" e "PARC 3/10"

- [ ] **Passo 1: testes que falham.**
  - **Casamento:** existe um lançamento de R$ 87,90, Nubank, em 17/12. A linha de R$ 87,90 em 15/12 vira `ja_lancada` (data ±3 dias). A mesma linha em 22/12 vira `nova`.
  - Com dois candidatos de mesmo valor e data, vence o de descrição mais parecida (sobreposição de palavras de `normalizarDescricao`).
  - Uma linha com `parcela {3,10}` cujo grupo de parcelas já existe (mesma descrição normalizada e mesmo valor de parcela) → `parcela_existente`. Sem grupo → `parcelamento_em_andamento`.
  - Um lançamento existente casa com no máximo uma linha.
  - **Foco de revisão 4:** classificar duas vezes a mesma fatura, já gravada depois da primeira importação, dá todas as linhas como `ja_lancada` ou `parcela_existente` e nenhuma `nova`.
  - `lerCSV` do fixture (formato do Nubank: `date,title,amount`, com valor decimal em ponto) devolve as linhas, com o "3/10" separado da descrição. `lerOFX` do fixture lê `<STMTTRN>` (`DTPOSTED`, `TRNAMT`, `MEMO`) e inverte o sinal das compras para positivo.
  - `extrairParcelaDaDescricao('LOJA DE MOVEIS 03/10')` → `{descricao:'LOJA DE MOVEIS', parcela:{atual:3,total:10}}`.
- [ ] **Passo 2:** rodar `npm test -- importacao`. Esperado: FAIL.
- [ ] **Passo 3:** implementar. Para o CSV, detectar o separador (`,` ou `;`) e as colunas por nome (data/date, descrição/title/descricao, valor/amount). Se nenhuma coluna for reconhecida, lançar `Error('Formato de CSV não reconhecido')`.
- [ ] **Passo 4:** rodar `npm test -- importacao`. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat(dominio): classificação de linhas importadas e leitura de CSV/OFX`.

---

### Tarefa 7: Banco de dados, RLS e categorias padrão

**Arquivos:**
- Criar: `supabase/migrations/0001_esquema.sql`, `supabase/migrations/0002_rls.sql`, `supabase/migrations/0003_funcoes.sql`, `src/lib/supabase/servidor.ts`, `src/lib/supabase/navegador.ts`, `src/middleware.ts`, `src/dados/mapear.ts`
- Teste: `tests/integracao/rls.test.ts`

**Pré-requisito do usuário:** um projeto Supabase de desenvolvimento, criado pelo próprio usuário ou com as ferramentas MCP do Supabase, com a aprovação dele. Variáveis em `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (só para testes de integração).

**Interfaces:**
- Produz as tabelas abaixo. Todas têm `id uuid default gen_random_uuid()`, `casa_id uuid not null` (exceto `casas`) e `criado_em timestamptz default now()`.
  - `casas(nome)`
  - `membros(casa_id, usuario_id uuid unique references auth.users, nome)`
  - `convites(casa_id, email, token text unique, usado_em)`
  - `contas(nome, tipo check in ('dinheiro','corrente','poupanca'), dono_membro_id null, saldo_inicial bigint, principal boolean)`. O dono nulo indica conta conjunta.
  - `cartoes(nome, dono_membro_id null, limite bigint, dia_fechamento int check 1..31, dia_vencimento int check 1..31, conta_pagadora_id, cor text)`
  - `categorias(nome, tipo check in ('despesa','receita'), cor text, unique(casa_id,nome,tipo))`
  - `terceiros(nome, unique(casa_id,nome))`
  - `faturas(cartao_id, fechamento date, vencimento date, status check in ('aberta','fechada','paga'), unique(cartao_id,fechamento))`
  - `lancamentos(tipo, valor bigint check >0 exceto ajuste, data date, mes_competencia int, forma, categoria_id, membro_id, terceiro_id, conta_id, conta_destino_id, cartao_id, fatura_id, grupo_parcelas_id uuid, parcela_numero int, parcelas_total int, descricao text default '', recorrencia_id, divida_id, origem check in ('manual','importacao','recorrencia'), lote_importacao_id)`
  - `recorrencias(modelo jsonb, dia int, ativa bool, ultimo_mes_gerado int)`
  - `limites(categoria_id unique, valor bigint)`
  - `objetivos(nome, valor_alvo, prazo date, conta_id null, aportes bigint default 0)`
  - `dividas(nome, saldo_devedor, parcela, data_final)`
  - `aprendizado_categoria(descricao_normalizada, categoria_id, unique(casa_id,descricao_normalizada))`
- Funções SQL:
  - `minha_casa() returns uuid` (security definer, lê `membros` por `auth.uid()`)
  - `criar_casa(nome_casa text, nome_membro text) returns uuid`: cria a casa, o membro, a Carteira do membro e as categorias padrão do spec (seção 7, lista completa, incluindo Dívidas e "Juros e tarifas")
  - `aceitar_convite(token text, nome_membro text)`: cria o membro e a Carteira dele
  - `obter_ou_criar_fatura(cartao uuid, fechamento date, vencimento date) returns uuid`
- RLS: em todas as tabelas com `casa_id`, `using (casa_id = minha_casa())` e `with check` igual.
- `src/dados/mapear.ts`: `linhaParaLancamento(row): Lancamento`. É o único ponto de conversão entre o banco e o domínio.

- [ ] **Passo 1:** Escrever `tests/integracao/rls.test.ts` com a chave secreta. Criar dois usuários (A e B) pela API admin, cada um com sua casa via `criar_casa`. Checar que:
  - o cliente autenticado como A, em `select * from lancamentos`, não vê os lançamentos de B;
  - inserir em `lancamentos` com o `casa_id` de B falha;
  - `criar_casa` cria 18 categorias padrão (14 de despesa e 4 de receita, com "Outros" nos dois tipos) e 1 conta Carteira.
  Ao final, apagar os usuários de teste.
- [ ] **Passo 2:** rodar `npm run test:integracao`. Esperado: FAIL (tabelas inexistentes).
- [ ] **Passo 3:** escrever as migrations e aplicá-las (`npx supabase db push`, ou o MCP `apply_migration` com a aprovação do usuário). Escrever os clientes com `@supabase/ssr`, seguindo o padrão atual de cookies, e o middleware que renova a sessão e redireciona para `/entrar` quem não estiver logado em `(app)`.
- [ ] **Passo 4:** rodar `npm run test:integracao`. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat(banco): esquema, RLS por casa e categorias padrão`.

---

### Tarefa 8: Login, casa e convite

**Arquivos:**
- Criar: `src/app/(auth)/entrar/page.tsx`, `src/app/(auth)/entrar/acoes.ts`, `src/app/(auth)/criar-casa/page.tsx`, `src/app/(auth)/convite/[token]/page.tsx`, `src/app/auth/callback/route.ts`, `src/dados/sessao.ts`
- Teste: `tests/e2e/login.spec.ts`

**Interfaces:**
- Consome: `criar_casa`, `aceitar_convite` (Tarefa 7).
- Produz: `obterSessao(): Promise<{ usuarioId: string; membro: { id: string; nome: string }; casaId: string; membros: {id;nome}[] } | null>`, usado por todas as telas de `(app)`. Quem está logado mas não tem casa vai para `/criar-casa`.

- [ ] **Passo 1:** E2E com um usuário de teste com senha (criado no setup por chave secreta): entrar por e-mail e senha → `/criar-casa` → informar "Casa Teste" e o nome "Você" → chegar a `/painel`. Gerar um convite em Configurações (Tarefa 9 cria o botão; aqui, chamar a ação diretamente no setup) e abrir `/convite/<token>` com um segundo usuário → os dois veem a mesma casa.
- [ ] **Passo 2:** rodar `npm run e2e -- login --trace off`. Esperado: FAIL.
- [ ] **Passo 3:** implementar. A tela de entrar tem e-mail com link mágico ou senha (Supabase Auth), em uma coluna e com o visual de vidro.
- [ ] **Passo 4:** rodar o e2e. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat: login, criação da casa e convite do cônjuge`.

---

### Tarefa 9: Configurações — contas, cartões, categorias, terceiros, membros

**Arquivos:**
- Criar: `src/app/(app)/configuracoes/page.tsx`, `src/app/(app)/configuracoes/acoes.ts`, `src/dados/cadastros.ts`
- Teste: `tests/integracao/cadastros.test.ts`

**Interfaces:**
- Produz:
  - `listarCadastros(): Promise<{ contas: Conta[]; cartoes: Cartao[]; categorias: Categoria[]; terceiros: Terceiro[]; membros: Membro[] }>`, com os tipos em `tipos.ts`. `Cartao` estende `CartaoRegra` com nome, cor, limite, donoMembroId e contaPagadoraId.
  - As ações `salvarConta`, `salvarCartao` (valida dias de 1 a 31), `salvarCategoria`, `criarTerceiro(nome): Promise<Terceiro>` e `gerarConvite(email): Promise<string /* url */>`.

- [ ] **Passo 1:** teste de integração: criar um cartão com fechamento 32 → erro "Dia de fechamento deve ser de 1 a 31". `criarTerceiro('Mãe')` duas vezes devolve o mesmo id, sem duplicar.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar a página em seções de vidro (Membros e convite, Contas, Cartões, Categorias, Terceiros), cada uma com lista e formulário inline. O cartão escolhe a cor numa paleta de 8 cores.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat: configurações de contas, cartões, categorias e terceiros`.

---

### Tarefa 10: Lançar

**Arquivos:**
- Criar: `src/app/(app)/lancar/page.tsx`, `src/app/(app)/lancar/FormularioLancamento.tsx` (client), `src/app/(app)/lancar/acoes.ts`, `src/dados/lancamentos.ts`
- Teste: `tests/integracao/lancar.test.ts`, `tests/e2e/lancar.spec.ts`

**Interfaces:**
- Consome: `parseValor`, `hojeSP`, `gerarParcelas`, `faturaDaCompra`, `saldoConta`, `obter_ou_criar_fatura`, `listarCadastros`.
- Produz:
  - `criarLancamento(entrada: { valorTexto: string; forma: 'dinheiro'|'pix'|'debito'|'credito'; cartaoId?: string; contaId?: string; categoriaId: string; data?: DataISO; parcelas?: number; descricao?: string; terceiroId?: string; membroId?: string; tipo?: 'despesa'|'receita' }): Promise<{ ok: true; mensagem: string } | { ok: false; erro: string }>`
  - `contaPadrao(forma, membroId, contas): string`: Pix e débito usam a conta `principal` do membro; dinheiro usa a Carteira do membro
  - `categoriasMaisUsadas(membroId, n=8): Promise<string[]>`

- [ ] **Passo 1:** testes de integração.
  - Crédito no Nubank, R$ 250 em 3x, data `2026-12-28` → 3 linhas no mesmo `grupo_parcelas_id`, com as faturas `2027-01-03`, `2027-02-03` e `2027-03-03` e a mensagem "Salvo. 3 parcelas, a primeira na fatura Nubank que vence 10/jan.".
  - Pix sem `contaId` → usa a conta principal do membro logado. A mensagem é "Salvo. Saiu de <conta>.".
  - `valorTexto: "0"` → `{ok:false, erro:'Digite o valor do gasto.'}`, sem nenhuma linha criada.
  - Sem categoria → `{ok:false, erro:'Escolha uma categoria.'}`.
  - Com terceiro → a mensagem termina com `Fica em "A receber" de <nome>.`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar a ação, inserindo todas as parcelas numa única transação (RPC `inserir_lancamentos(jsonb)` em uma nova migration `0004`). A tela reproduz a de "Novo gasto" do protótipo:
  - valor grande com gradiente (`inputmode="decimal"`);
  - chips de forma (Dinheiro, Pix, Débito e um por cartão, com a cor);
  - grade das 8 categorias mais usadas e "Mais categorias";
  - aviso ao vivo com a linha do tempo compra → fecha → vence no crédito, ou "Sai agora de X. Saldo depois: Y";
  - parcelas (stepper de 1 a 24, só no crédito);
  - opcionais (data, descrição, terceiro com "+ nova pessoa…", que chama `criarTerceiro` com o nome digitado num campo inline);
  - botão "Lançando como" para o outro membro;
  - "✓ Salvo" e um toast ao salvar.
  O aviso ao vivo usa `faturaDaCompra` no cliente, sem ir ao servidor.
- [ ] **Passo 4:** e2e em 390px: digitar "87,50", tocar em Nubank e em Mercado, e ver no aviso "fecha" e "vence". Salvar e ver o toast "Salvo.". O valor é limpo e a forma de pagamento continua selecionada.
- [ ] **Passo 5:** rodar os testes. Esperado: PASS.
- [ ] **Passo 6:** Commit `feat: lançamento rápido com fatura e parcelas`.

---

### Tarefa 11: Extrato

**Arquivos:**
- Criar: `src/app/(app)/extrato/page.tsx`, `src/app/(app)/extrato/acoes.ts`, `src/componentes/SeletorMes.tsx`, `src/componentes/FiltroPessoa.tsx`
- Teste: `tests/integracao/extrato.test.ts`

**Interfaces:**
- Consome: `Lancamento`, `linhaParaLancamento`.
- Produz:
  - `listarLancamentos(args: { mes: number; membroId?: string; forma?: string; busca?: string }): Promise<Lancamento[]>`, ordenado por data decrescente
  - `editarLancamento(id, mudancas, escopo: 'esta'|'todas')`
  - `excluirLancamento(id, escopo: 'esta'|'todas')`
  - `<SeletorMes mes />` e `<FiltroPessoa />` guardam o estado na URL (`?mes=24323&quem=<membroId>`) e são reaproveitados no Painel.

- [ ] **Passo 1:** teste de integração. Numa compra de 3 parcelas, `excluirLancamento(parcela2,'esta')` deixa 2 linhas e `excluirLancamento(parcela1,'todas')` não deixa nenhuma. Editar a categoria com 'todas' muda as 3 linhas.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar a tela como no protótipo:
  - cabeçalho com a contagem e "entradas X · saídas Y";
  - chips de forma e busca;
  - linhas com o ponto da categoria e as etiquetas "parcela" e "de <terceiro>";
  - meta "data · categoria · meio · pessoa · fatura vence dd/mmm".
  Tocar numa linha abre uma folha de edição com "Só esta parcela" e "Todas as parcelas" quando houver parcela.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat: extrato com filtros, edição e exclusão de parcelas`.

---

### Tarefa 12: Componentes visuais e Painel

**Arquivos:**
- Criar em `src/componentes/`: `Vidro.tsx`, `ContaAnimada.tsx`, `Anel.tsx`, `Sparkline.tsx`, `Rosca.tsx`, `GraficoEntradasSaidas.tsx`, `MapaCalor.tsx`, `Barra.tsx`, `Semaforo.tsx`
- Criar: `src/app/(app)/painel/page.tsx`, `src/dados/painel.ts`
- Teste: `tests/unidade/componentes.test.tsx` (Vitest + `@testing-library/react`, ambiente jsdom), `tests/e2e/painel.spec.ts`

**Interfaces:**
- Consome: todas as funções de `indicadores.ts`, `saldoConta`, `saldoTerceiro`, `faturaDaCompra`, `SeletorMes`, `FiltroPessoa`.
- Produz:
  - `dadosDoPainel(mes: number, membroId?: string): Promise<DadosPainel>`: um objeto com tudo que a página desenha, já calculado no servidor
  - Componentes:
    - `<ContaAnimada centavos formato="brl"|"curto" />`: conta de 0 até o valor em 1,1 s com easing cúbico, ou mostra direto com movimento reduzido
    - `<Anel fracao cor tamanho />`
    - `<Sparkline valores cor />`
    - `<Rosca fatias={{rotulo, valor, cor}[]} centro />`
    - `<GraficoEntradasSaidas serie />`: SVG com ResizeObserver, curvas suaves e área de sobra, como no `drawArea` do protótipo
    - `<MapaCalor porDia mes hoje />`
    - `<Barra fracao tom="normal"|"alerta"|"estourou" />`

- [ ] **Passo 1:** testes de componentes.
  - `<Anel fracao={0.26}/>` renderiza um `circle.arc` com `data-off` igual a `C*(1-0.26)`.
  - `<Rosca>` com 3 fatias renderiza 3 `circle.sl`.
  - `<Sparkline valores={[1,2,3]}/>` renderiza um `polyline` com 3 pontos.
  - `<ContaAnimada centavos={123456}/>` com `matchMedia` de movimento reduzido mostra "R$ 1.234,56" na hora.
  - `<MapaCalor>` de dezembro de 2026 tem 31 células `.d`, e o dia 28 tem a classe `today`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar os componentes portando as funções do protótipo (`ringSvg`, `spark`, `kpi`, a rosca de `painel()`, `drawArea` e o calendário). Depois montar a página na mesma ordem e grade do protótipo:
  1. título por nível ("Mês no azul", "Mês pede atenção" ou "Mês no vermelho"), seletor de mês e filtro Casal, Você ou Cônjuge;
  2. bloco principal com anel de poupança, status pulsante, sobra animada, motivos, "Para onde foi a renda", entrou/saiu e a frase "Comparado a <mês>, vocês gastaram … O que mais pesou: <categoria>.";
  3. maiores gastos (6, com barra);
  4. nove indicadores na ordem do spec 9.1;
  5. entrou × saiu (6 meses);
  6. rosca por categoria (7 fatias + "Demais") com variação ≥ 8%;
  7. limites;
  8. mapa de calor;
  9. quem gastou e "a receber de terceiros";
  10. objetivos e dívidas;
  11. próximas faturas e saldo das contas.
  Os painéis entram em sequência (`.in`). Quando não há dados, cada painel mostra uma frase curta, por exemplo "Nenhum gasto neste mês.".
- [ ] **Passo 4:** e2e com dados semeados por um script de setup (`tests/e2e/semente.ts`, que reproduz os dados do protótipo).
  - O título é "Mês pede atenção" e o motivo é "Mercado passou do limite".
  - Existem 9 `.kpi`.
  - `scrollWidth ≤ 390` em 390px.
  - Trocar para "Você" muda o valor de "Saiu".
- [ ] **Passo 5:** rodar os testes. Esperado: PASS.
- [ ] **Passo 6:** Commit `feat: painel com indicadores, gráficos e animações`.

---

### Tarefa 13: Faturas — ver, pagar, mover lançamento

**Arquivos:**
- Criar: `src/app/(app)/faturas/page.tsx`, `src/app/(app)/faturas/acoes.ts`, `src/componentes/CartaoVisual.tsx`, `src/dados/faturas.ts`
- Teste: `tests/integracao/faturas.test.ts`

**Interfaces:**
- Consome: `faturaDaCompra`, `obter_ou_criar_fatura`, `Lancamento`.
- Produz:
  - `resumoCartoes(hoje: DataISO): Promise<{ cartao: Cartao; aberta: ResumoFatura; fechadaAPagar: ResumoFatura | null; proximas: ResumoFatura[] /* 4 */; limiteUsado: number }[]>`, com `ResumoFatura = { id; fechamento; vencimento; total; pago; status }`
  - `pagarFatura(faturaId: string, valor: number, contaId: string)`: cria uma `transferencia` da conta para o cartão. A fatura fica `paga` se `pago ≥ total`, ou `fechada` com saldo restante (seção 8.4.1).
  - `moverParaFatura(lancamentoId: string, deslocamento: -1|1)`
  - `saldoFaturasParciais(mes): Promise<number>`, usado no comprometimento da Tarefa 12

- [ ] **Passo 1:** testes.
  - Pagar R$ 300 de uma fatura de R$ 500 → status `fechada` e a fatura entra em `saldoFaturasParciais` com R$ 200. Pagar mais R$ 200 → `paga`.
  - O pagamento não aparece em `gastosDoMes`.
  - `moverParaFatura(id, 1)` passa o lançamento para a fatura seguinte do mesmo cartão (criada se não existir).
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar a tela como no protótipo:
  - cartão visual com gradiente da cor, reflexo e inclinação no hover;
  - aviso "Fatura fechada em … vence …" com o botão "Pagar com <conta pagadora>", que pede o valor com o total como padrão;
  - limite usado;
  - barras das próximas 4 faturas;
  - `<details>` com as compras da fatura aberta, cada uma com o menu "Mover para a próxima/anterior";
  - botão "Importar fatura".
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat: faturas, pagamento como transferência e mover lançamento`.

---

### Tarefa 14: Contas e conferir saldo

**Arquivos:**
- Criar: `src/app/(app)/contas/page.tsx`, `src/app/(app)/contas/acoes.ts`
- Modificar: `src/componentes/Navegacao.tsx` (link "Contas" no menu lateral do computador; no celular, entra num menu "Mais" junto com Planejamento e Configurações)
- Teste: `tests/integracao/contas.test.ts`

**Interfaces:**
- Consome: `saldoConta`, `ajusteParaConferir`.
- Produz:
  - `saldosDasContas(hoje): Promise<{ conta: Conta; saldo: number }[]>`
  - `conferirSaldo(contaId: string, saldoRealTexto: string)`: cria um `ajuste` com a diferença, descrição "Ajuste de saldo" e o membro logado, ou não cria nada se a diferença for zero
  - `transferir(origemId, destinoId, valorTexto)`

- [ ] **Passo 1:** teste. A conta com saldo calculado de R$ 1.200 conferida com "1.180,00" ganha um ajuste de −2000, o saldo passa a ser R$ 1.180 e `gastosDoMes` não muda.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar a tela: lista de contas com o saldo (animado), o botão "Conferir saldo" (folha com o campo do saldo real e a diferença mostrada antes de confirmar) e "Transferir".
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat: contas, conferir saldo e transferências`.

---

### Tarefa 15: Planejamento — limites, objetivos, dívidas, recorrências

**Arquivos:**
- Criar: `src/app/(app)/planejamento/page.tsx`, `src/app/(app)/planejamento/acoes.ts`, `src/dominio/recorrencias.ts`, `src/dados/recorrencias.ts`
- Modificar: `src/app/(app)/layout.tsx` (chamar `gerarRecorrenciasPendentes` ao abrir)
- Teste: `tests/unidade/recorrencias.test.ts`, `tests/integracao/planejamento.test.ts`

**Interfaces:**
- Produz:
  - `lancamentosDevidos(rec: { dia: number; ultimoMesGerado: number | null; criadaEm: DataISO }, hoje: DataISO): DataISO[]`: as datas de geração pendentes até hoje, uma por mês, limitando o dia ao fim do mês
  - `gerarRecorrenciasPendentes(casaId): Promise<number>`: idempotente, atualiza `ultimo_mes_gerado`. Receitas recorrentes nascem com `descricao` + " (confirmar valor)" e aparecem em destaque no painel até o membro tocar em "Confirmar".
  - Ações `salvarLimite`, `salvarObjetivo`, `aportarObjetivo`, `salvarDivida` e `pagarParcelaDivida(dividaId, contaId)`. Esta última cria uma despesa na categoria "Dívidas" com `divida_id` e reduz `saldo_devedor`.

- [ ] **Passo 1:** testes.
  - Recorrência no dia 31 criada em 15/01, com hoje em 05/03 → `['2027-01-31','2027-02-28']`.
  - Chamar `gerarRecorrenciasPendentes` duas vezes gera os lançamentos uma única vez.
  - `pagarParcelaDivida` reduz o saldo devedor de R$ 18.690 para R$ 17.800.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar a tela com quatro seções de vidro:
  - limites por categoria (com barra do mês);
  - objetivos (anel, "guardar X/mês até <prazo>" = falta ÷ meses restantes);
  - dívidas;
  - recorrências (lista com ativar/pausar).
  A renda base para os indicadores passa a vir da soma das receitas recorrentes ativas.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat: planejamento com limites, objetivos, dívidas e recorrências`.

---

### Tarefa 16: A receber (terceiros)

**Arquivos:**
- Criar: `src/app/(app)/receber/page.tsx`, `src/app/(app)/receber/acoes.ts`
- Teste: `tests/integracao/receber.test.ts`

**Interfaces:**
- Consome: `saldoTerceiro`, `criarTerceiro`.
- Produz: `registrarRecebimento(terceiroId, valorTexto, contaId)`, que cria um `recebimento_terceiro` com `terceiro_id` e `conta_destino_id`. Recebimento parcial é permitido.

- [ ] **Passo 1:** teste. Depois de receber R$ 130 da Mãe, `saldoTerceiro().emAberto` cai em 13000, o saldo da conta sobe R$ 130 e `receitasDoMes` não muda.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar a tela como no protótipo: um painel por pessoa com o valor em aberto animado, "mais X em parcelas futuras", a lista de compras, a conta de destino e o botão "Recebi R$ X", com o valor editável. No topo, "Nova pessoa".
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat: valores a receber de terceiros`.

---

### Tarefa 17: Importar fatura (PDF com Claude, CSV, OFX)

**Arquivos:**
- Criar: `src/lib/anthropic/ler-fatura.ts`, `src/app/api/importar/route.ts`, `src/app/(app)/faturas/importar/page.tsx`, `src/app/(app)/faturas/importar/Revisao.tsx`, `src/app/(app)/faturas/importar/acoes.ts`
- Teste: `tests/unidade/ler-fatura.test.ts` (com o cliente Anthropic simulado), `tests/integracao/importar.test.ts`

**Pré-requisito do usuário:** `ANTHROPIC_API_KEY` nas variáveis do servidor (local e Vercel).

**Interfaces:**
- Consome: `lerCSV`, `lerOFX`, `extrairParcelaDaDescricao`, `classificarLinhas`, `sugerirCategoria`, `normalizarDescricao`, `gerarParcelas`, `obter_ou_criar_fatura`.
- Produz:
  - `lerFaturaPDF(pdf: Buffer, cliente?: Anthropic): Promise<FaturaLida>`. Usa `client.messages.parse` com `output_config: { format: zodOutputFormat(EsquemaFatura), effort: 'low' }`, um bloco `document` base64 (`media_type: 'application/pdf'`) antes do texto e o modelo `process.env.MODELO_IMPORTACAO ?? 'claude-opus-5-5'`. Se `stop_reason === 'refusal'` ou `parsed_output === null`, lança `Error('Não foi possível ler esta fatura. Tente o arquivo CSV ou OFX.')`. Liga o fallback no servidor (`fallbacks: "default"` com o beta `server-side-fallback-2026-07-01`) se o SDK instalado aceitar `parse` no endpoint beta; caso contrário, fica só o tratamento de recusa acima.
  - `EsquemaFatura` (zod): `{ fechamento: string|null, vencimento: string|null, total_centavos: number|null, linhas: { data: string /*YYYY-MM-DD*/, descricao: string, valor_centavos: number /* estorno negativo */, parcela_atual: number|null, parcela_total: number|null }[] }`
  - `POST /api/importar` (multipart: `cartaoId`, `arquivo`): escolhe o leitor pela extensão (.pdf, .csv ou .ofx), classifica as linhas e devolve `{ fatura: FaturaLida; linhas: { linha; status; lancamentoId; categoriaSugerida; membroSugerido }[] }`. Não guarda o arquivo. O membro sugerido é o dono do cartão.
  - `confirmarImportacao(cartaoId, linhas: { linha; incluir; categoriaId; membroId; terceiroId|null; status }[])`. As `nova` viram 1 lançamento. As `parcelamento_em_andamento` usam `gerarParcelas` com `primeiraParcela = atual` e `valorTotal = valor × total` (seção 8.7). Todas recebem `origem='importacao'` e o mesmo `lote_importacao_id`. Grava `aprendizado_categoria` para cada descrição normalizada com a categoria escolhida.

- [ ] **Passo 1:** testes.
  - `lerFaturaPDF` com o cliente simulado devolvendo `parsed_output` converte para `FaturaLida`, com o "3/10" em `parcela`.
  - Com `stop_reason:'refusal'`, lança a mensagem acima.
  - Integração: depois de `confirmarImportacao` com uma linha `parcelamento_em_andamento` 3/10 de R$ 189, existem 8 lançamentos no grupo e a parcela 3 está na fatura que fecha `2027-01-03`.
  - Ao repetir a classificação da mesma fatura, não há nenhuma linha `nova` (Foco de revisão 4, agora com o banco).
  - Escolher "Transporte" para "Aplicativo de transporte" faz a próxima sugestão para essa descrição ser "Transporte".
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar. A tela de envio reproduz o protótipo: escolha do cartão, área de soltar o arquivo, barra de progresso real ("Lendo a fatura…" e depois "Separando parcelas e conferindo o que já foi lançado…") e erro amigável se a leitura falhar. A revisão também reproduz o protótipo:
  - o aviso "Total da fatura X · soma das linhas Y" com ✓ quando batem, ou a diferença em vermelho;
  - as linhas com status ("Já lançada", desmarcada e bloqueada; "Nova"; "Parcelada", com "cria as parcelas a a b");
  - selects de categoria, pessoa e terceiro;
  - o botão "Salvar N lançamentos".
  Nada é salvo antes desse botão.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** Commit `feat: importação de faturas em PDF, CSV e OFX com revisão`.

---

### Tarefa 18: Site instalável, teste de fumaça e publicação

**Arquivos:**
- Criar: `src/app/manifest.ts`, `public/icone-192.png`, `public/icone-512.png`, `public/icone-maskable-512.png`, `tests/e2e/fumaca.spec.ts`
- Modificar: `src/app/layout.tsx` (`themeColor`, `appleWebApp`)

**Pré-requisito do usuário:** uma conta na Vercel e a autorização para publicar. As variáveis `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `ANTHROPIC_API_KEY` ficam configuradas no projeto da Vercel. O Supabase de produção pode ser o mesmo projeto ou um novo, conforme a escolha do usuário.

- [ ] **Passo 1:** escrever `fumaca.spec.ts`, que percorre todo o fluxo: entrar, lançar um Pix e um crédito parcelado, ver os dois no extrato, ver o painel atualizado, pagar uma fatura, conferir um saldo, registrar um recebimento de terceiro e importar o CSV do fixture com revisão. Também checa a ausência de rolagem lateral em 390px em todas as rotas e a ausência de erros no console.
- [ ] **Passo 2:** rodar `npm run e2e -- --trace off`. Esperado: PASS.
- [ ] **Passo 3:** `manifest.ts`: `name: 'Finanças do Casal'`, `short_name: 'Finanças'`, `lang: 'pt-BR'`, `start_url: '/lancar'` (abrir direto no lançamento), `display: 'standalone'`, cores do tema do protótipo e os ícones (o gradiente cônico do logo do protótipo).
- [ ] **Passo 4:** `npm run build`. Esperado: o build termina sem erros e sem avisos de tipos.
- [ ] **Passo 5:** publicar na Vercel com a aprovação do usuário e abrir a URL em um celular simulado (Playwright `devices['iPhone 13']`) para checar o login e o lançamento.
- [ ] **Passo 6:** Commit `feat: site instalável e teste de fumaça completo`.
