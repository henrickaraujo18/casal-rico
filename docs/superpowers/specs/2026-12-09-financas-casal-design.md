# Finanças do Casal — Documento de Design

Data: 2026-12-09
Status: aprovado (2026-12-09)

## 1. Intenção e o porquê

Um sistema online (site, usado principalmente pelo celular) para um casal organizar a vida financeira pessoal. Substitui o "Finanças Simples", que foi descontinuado. As tentativas anteriores falharam porque **a operação ficou complexa**: lançar gastos dava trabalho e o hábito morria.

Os dois lançam gastos **na hora**, pelo celular. Em troca desse lançamento rápido, o sistema deve devolver o **máximo de indicadores**: maiores despesas (prioridade número 1), gráficos, saúde financeira, limites, objetivos e dívidas.

Princípio que guia todas as decisões: **o trabalho é do sistema, não do usuário.** O lançamento é mínimo e a inteligência fica na análise.

## 2. Objetivos

1. Lançar um gasto em segundos: valor + forma de pagamento + categoria, numa única tela.
2. Entender corretamente as formas de pagamento:
   - **Dinheiro (espécie), Pix e débito:** saem na hora da carteira ou da conta.
   - **Cartão de crédito:** a compra entra na fatura certa conforme o **dia de fechamento** e sai da conta no **dia de vencimento**. Suporta parcelamento.
3. Funcionar para o casal: dois logins na mesma "casa", visão conjunta com filtro por pessoa, e contas e cartões de cada um ou conjuntos.
4. Painel com:
   - maiores gastos do mês e categorias que mais pesam;
   - comparação com meses anteriores;
   - entradas × saídas, sobra do mês e taxa de poupança;
   - limites por categoria (opcionais), com alerta a partir de 80%;
   - objetivos (valor, prazo, quanto falta por mês);
   - dívidas e parte da renda comprometida;
   - faturas futuras já comprometidas;
   - gastos por pessoa;
   - uma nota de saúde geral (semáforo verde, amarelo ou vermelho).
5. Saldo confiável: um botão "conferir saldo" que ajusta e registra a diferença.
6. **Ler faturas de cartão** (PDF ou CSV/OFX) e cadastrar as compras, inclusive **parcelamentos em andamento**, sem duplicar o que já foi lançado na hora (seção 8.7).
7. **Compras de terceiros:** marcar compras feitas para ou por pessoas de fora da casa, cadastradas conforme a necessidade, e acompanhar quanto cada uma deve (seção 8.8).

## 3. Não-objetivos (fora da v1)

- Sincronização automática com bancos (Open Finance). **Decidido com o usuário.** No lugar dela entra a leitura de faturas enviadas pelo usuário (seção 8.7).
- Funcionar sem internet. **Decidido com o usuário:** sem conexão, o lançamento mostra um aviso para tentar de novo.
- Importar histórico de outros apps. **O usuário não tem histórico.** O sistema começa do zero, e as comparações com meses anteriores ganham dados com o uso.
- Controle de investimentos, rentabilidade e cotações.
- Várias moedas. Só BRL.
- App nativo nas lojas. É um site instalável na tela inicial (PWA).
- Divisão de contas do tipo "quem deve quanto para quem" (estilo Splitwise). Só mostra quem gastou.
- Orçamento base zero obrigatório (estilo YNAB).

## 4. Anti-objetivos (falha mesmo se "funcionar")

- Lançar um gasto exigir mais de uma tela ou mais de ~10 segundos.
- **Dupla contagem:** o pagamento da fatura contado como despesa além das compras.
- Saldo divergente sem explicação.
- Campos obrigatórios além de valor, forma de pagamento e categoria.
- Interface carregada. Referência de estética: o Organizze (enxuto).

## 5. Abordagens consideradas

| # | Abordagem | Trade-off | Decisão |
|---|-----------|-----------|---------|
| 1 | Site próprio + banco de dados na nuvem | Sob medida, rápido no celular, cabe em planos gratuitos; mais trabalho de construção | **Escolhida pelo usuário** |
| 2 | Site sobre Google Planilhas | Dados visíveis na planilha; lento, login frágil, gráficos e lógica de fatura limitados | Descartada |
| 3 | Sistema pronto de código aberto (Actual Budget, Firefly III) num servidor | Já pronto; interface complexa (o problema original), custo de servidor | Descartada |

O usuário pediu para partir de algo sólido, aprendendo com soluções comerciais. Lições incorporadas (pesquisa: Mobills, Organizze, Monarch, Honeydue, YNAB):

- Cartão com limite, fechamento, vencimento e conta pagadora (Mobills/Organizze).
- Uma casa com dois membros, visão conjunta e filtro por pessoa (Monarch).
- Lançamentos recorrentes cadastrados uma vez.
- O atrito no lançamento diário é a principal causa de abandono, por isso a entrada tem padrões inteligentes.
- Pagamento de fatura tratado como transferência (evita dupla contagem).
- "Conferir saldo" com ajuste registrado (a divergência de saldo é a queixa nº 1 do Mobills no Reclame Aqui).
- Sincronização bancária fica fora: é a maior fonte de frustração relatada.

## 6. Decisões de construção (escolhas do Claude, podem ser corrigidas)

- **Stack:** Next.js (App Router, TypeScript), Supabase (Postgres + Auth + Row Level Security) e deploy na Vercel, tudo nos planos gratuitos. Gráficos em SVG próprio, portados do protótipo aprovado (seção 9.1). PWA instalável.
- **Idioma e formatos:** pt-BR, R$ com vírgula decimal, fuso America/Sao_Paulo.
- **Valores em centavos** (inteiros) no banco.
- **Login:** e-mail com link mágico ou senha (Supabase Auth). O primeiro usuário cria a casa e convida o cônjuge por e-mail.
- **Leitura de PDF:** Claude API (Anthropic), chamada a partir do servidor (rota do Next.js).
- **Segurança:** toda tabela tem `household_id`, e uma política RLS garante que cada usuário só vê os dados da própria casa.

## 7. Modelo de domínio

**Casa (household)** → **membros** (usuário, nome de exibição). A v1 é pensada para 2 membros, mas o modelo não limita a quantidade.

**Contas:** tipo `dinheiro` | `corrente` | `poupança`; dono = um membro ou `conjunta`; saldo inicial. Cada membro tem uma "Carteira" (dinheiro) criada automaticamente.

**Cartões de crédito:** nome, dono (membro ou conjunto), limite, dia de fechamento, dia de vencimento e conta pagadora padrão.

**Categorias:** nome, ícone, tipo (`despesa` | `receita`), compartilhadas pela casa. Vêm com uma lista padrão brasileira (Moradia, Mercado, Alimentação fora, Transporte/Carro, Saúde, Educação, Lazer, Assinaturas, Vestuário, Pets, Presentes, Dívidas, Juros e tarifas, Outros; receitas: Salário, Extra, Rendimentos, Outros). Podem ser editadas.

**Lançamentos (transactions):**
- `tipo`: `despesa` | `receita` | `transferencia` | `ajuste`
- `valor`, `data`, `membro` (quem lançou/gastou; padrão = usuário logado), `categoria`, `descrição` (opcional)
- `forma`: `dinheiro` | `pix` | `debito` | `credito` (para despesas)
- origem: `conta_id` (dinheiro/pix/débito) **ou** `cartao_id` + `fatura_id` (crédito)
- parcelamento: `grupo_parcelas_id`, `parcela_n`, `parcelas_total`
- `recorrencia_id` quando gerado por uma regra recorrente
- `terceiro_id` (opcional): compra de terceiro, fora dos indicadores do casal
- `origem`: `manual` | `importacao` (com referência ao lote de importação)

**Terceiros:** nome, por casa. **Recebimentos de terceiros:** terceiro, valor, data e conta de destino.

**Faturas:** cartão, mês de referência, data de fechamento, data de vencimento, status (`aberta` | `fechada` | `paga`), total (calculado) e pagamento vinculado. São criadas sob demanda quando um lançamento cai nelas.

**Pagamento de fatura:** é uma `transferencia` da conta pagadora para o cartão. Reduz o saldo da conta, **não conta como despesa**, e marca a fatura como paga (total ou parcialmente).

**Recorrências:** modelo de lançamento + frequência mensal + dia. Geram lançamentos automaticamente no dia. A receita recorrente (salário) gera o lançamento como "a confirmar valor", e o membro confirma com um toque.

**Limites (budgets):** categoria + valor mensal. Opcionais e permanentes até mudar.

**Objetivos:** nome, valor-alvo, prazo e conta vinculada opcional (ex.: poupança da viagem). O progresso é o saldo da conta vinculada, ou aportes manuais se não houver conta.

**Dívidas:** empréstimos e financiamentos cadastrados (nome, saldo devedor, valor da parcela, data final). As parcelas de cartão de crédito futuras entram automaticamente no cálculo de comprometimento.

## 8. Regras de negócio

### 8.1 Em qual fatura cai uma compra no crédito
- Seja `F` o dia de fechamento do cartão e `d` a data da compra.
- Se o dia de `d` < `F`, a compra cai na fatura que fecha em `F` do mesmo mês de `d`.
- Se o dia de `d` ≥ `F`, cai na fatura que fecha no mês seguinte. A compra no próprio dia do fechamento já vai para a próxima fatura (o "melhor dia de compra", convenção dos bancos brasileiros).
- **Vencimento:** dia `V` do cartão. Se `V` > `F`, vence no mesmo mês do fechamento; se `V` ≤ `F`, no mês seguinte.
- Para meses curtos (dia 29/30/31), usa o último dia do mês.
- O usuário pode **mover** um lançamento manualmente para outra fatura (casos em que o banco diverge).

### 8.2 Parcelamento
- Compra de R$ X em N vezes gera N lançamentos ligados pelo mesmo grupo. A parcela k cai na fatura k−1 meses após a da compra.
- Divisão em centavos: os centavos restantes vão para a primeira parcela.
- Apagar ou editar a compra pergunta se vale "só esta parcela" ou "todas".

### 8.3 Dinheiro, Pix e débito
- Saem da conta escolhida na data do lançamento.
- **Padrões inteligentes:** Pix e débito usam a conta principal do membro logado; dinheiro usa a Carteira do membro. Todos podem ser trocados.

### 8.4 Em que mês um gasto conta (indicadores) — *escolha do Claude*
- **Visão "gastos do mês"** (maiores gastos, categorias, limites, comparação, entrou/saiu/sobrou, taxa de poupança, semáforo): cada despesa conta no **mês da data da compra**. Compra à vista no crédito conta no mês da compra. Na compra parcelada, a parcela 1 conta no mês da compra e a parcela k no mês da compra + (k−1).
- "Entrou" = receitas do mês. "Saiu" = despesas do mês. "Sobrou" = entrou − saiu. Taxa de poupança = sobrou ÷ entrou.
- Transferências (entre contas, para poupança ou objetivos, pagamento de fatura) e ajustes **não** são despesa nem receita.
- **Visão "fluxo de caixa"** (saldo das contas, próximas faturas): conta pela data em que o dinheiro sai, ou seja, pagamento de fatura no vencimento e débito/Pix/dinheiro na data.

### 8.4.1 Fatura paga parcialmente — *escolha do Claude*
- A fatura fica `fechada` com o saldo restante em destaque e é contada como dívida no comprometimento até ser quitada (com novos pagamentos). Os juros e tarifas cobrados pelo banco são lançados pelo usuário como despesa na categoria padrão "Juros e tarifas". Não há cálculo automático de juros nem rolagem automática para a próxima fatura.

### 8.5 Conferir saldo
- O usuário informa o saldo real de uma conta. O sistema cria um lançamento `ajuste` pela diferença, com data e quem fez, visível no extrato. Ajustes não entram nos indicadores de gasto.

### 8.6 Nota de saúde (semáforo) — *escolha do Claude, ajustável*
- 🟢 **Saudável:** sobra ≥ 10% da renda, nenhuma categoria acima de 100% do limite e comprometimento com dívidas/parcelas ≤ 30% da renda.
- 🔴 **Atenção:** gastou mais do que entrou, ou comprometimento > 50%.
- 🟡 **Cuidado:** qualquer outro caso.
- O painel mostra o motivo da cor (ex.: "Mercado passou do limite").
- **Comprometimento da renda** = (parcelas de cartão que caem no mês + parcelas de dívidas do mês + saldo de faturas pagas parcialmente) ÷ renda base.
- **Renda base:** a soma das receitas recorrentes cadastradas. Sem recorrência, usa a média das receitas dos últimos 3 meses.
- **Pagamento de dívida:** é lançado como despesa na categoria "Dívidas", vinculado à dívida, e reduz automaticamente o saldo devedor.

### 8.7 Leitura de faturas — *abordagem C, ver abaixo*
Bancos do casal: **Nubank, Bradesco, Inter e Mercado Pago.** Todos oferecem a fatura em PDF. A exportação em CSV/OFX da fatura de cartão só foi confirmada parcialmente (o Nubank exporta o extrato da conta em CSV/OFX).

Abordagens consideradas:
- **A.** Só PDF, lido por IA (Claude API): funciona com qualquer banco, custa centavos por fatura e o conteúdo passa pela Anthropic.
- **B.** Só OFX/CSV: grátis e local, mas nem todos os bancos exportam a fatura nesses formatos, e a informação "3/10" costuma vir só no texto.
- **C.** As duas (**escolhida**): CSV/OFX lido localmente quando houver, e PDF lido pela Claude API nos demais casos. O PDF será o caminho mais usado.

Fluxo:
1. O usuário escolhe o cartão e envia o arquivo.
2. O sistema extrai, para cada linha: data, descrição, valor, parcela atual/total (ex.: "3/10"), estornos e créditos (valores negativos), e o fechamento e vencimento da fatura quando estiverem no documento. A extração usa saída estruturada (JSON validado com esquema).
3. **Tela de revisão** (nada é salvo antes): lista com sugestão de categoria (pela descrição e pelo histórico da casa), membro (padrão = dono do cartão), marcação de terceiro e status:
   - **Já lançada:** casou com um lançamento existente (mesmo cartão, mesmo valor, data ±3 dias, descrição parecida). Não é criada de novo. O sistema pode corrigir a fatura do lançamento existente, se divergir.
   - **Nova:** será criada.
   - **Parcela de compra já cadastrada:** liga ao grupo de parcelas existente.
4. **Parcelamento em andamento:** uma linha "Geladeira 3/10 R$ 250" cria as parcelas 3 a 10 (3 nesta fatura e 4 a 10 nas faturas seguintes). As parcelas 1 e 2, anteriores ao uso do sistema, **não** são criadas. A compra registra o total original (10 × 250) só como informação.
5. A IA também aprende com as correções: a categoria escolhida para uma descrição vira a sugestão da próxima vez (tabela simples descrição → categoria por casa).
6. O total importado é comparado com o total da fatura, e qualquer diferença aparece na revisão.

Restrições: a chave da Claude API fica só no servidor e nunca no navegador. O PDF é processado e **não fica guardado** depois da importação. Usar o modelo mais barato que extraia bem (escolha de quem constrói).

### 8.8 Compras de terceiros
- **Terceiros:** cadastro simples (nome) por casa, criado na hora, no próprio lançamento ou na revisão da fatura ("+ nova pessoa").
- Qualquer despesa pode ser marcada com um terceiro. Ela continua no cartão ou conta e na fatura (o total da fatura bate), mas **fica fora de todos os indicadores de gasto do casal**: maiores gastos, categorias, limites, saúde, entrou/saiu.
- **Tela "A receber":** por terceiro, o valor em aberto (inclusive parcelas futuras, mostradas à parte), o histórico e o botão **"Recebi"**, que registra uma entrada numa conta escolhida. Esse recebimento abate a dívida do terceiro e **não** conta como receita do casal.
- Recebimento parcial é permitido. O saldo em aberto é a soma das compras menos os recebimentos.
- No painel: um cartão pequeno com "A receber de terceiros: R$ X".

## 9. Telas

1. **Lançar (tela inicial, botão "+" sempre visível):** teclado numérico com o valor em destaque; chips de forma de pagamento (Dinheiro, Pix, Débito, e um chip por cartão de crédito); grade com as 8 categorias mais usadas pelo membro e "mais…"; botão Salvar. Opcionais recolhidos: data (padrão hoje), parcelas (aparece só no crédito), descrição, conta, tipo receita/transferência. Meta: valor → forma → categoria → salvar.
2. **Painel do mês:** seletor de mês; filtro Casal / Eu / Cônjuge; semáforo + motivo; entrou / saiu / sobrou (%); top 5 maiores gastos; pizza ou barras por categoria; comparação com os 3 meses anteriores (setas ▲▼); barras de limites; objetivos; dívidas e % comprometido; próximas faturas.
3. **Extrato:** lista de lançamentos com filtros (mês, pessoa, categoria, forma, conta/cartão) e busca; editar/apagar.
4. **Cartões e faturas:** por cartão, fatura atual, próximas faturas (com parcelas futuras), limite usado e botão "pagar fatura".
5. **Contas:** saldos e "conferir saldo".
5b. **Importar fatura:** envio do arquivo → tela de revisão (seção 8.7).
5c. **A receber (terceiros):** seção 8.8.
6. **Planejamento:** limites por categoria, objetivos, dívidas e recorrências.
7. **Configurações:** membros e convite, categorias, contas e cartões.

### 9.1 Visual e indicadores (aprovados no protótipo)
Referência: `prototipo/index.html` (dados falsos e sem salvar nada). O usuário pediu algo "mais elaborado, com animações, efeitos, vidro, indicadores financeiros" e aprovou o resultado.
- **Estilo:** vidro fosco (backdrop-filter) sobre fundo com luzes coloridas em movimento lento; tema claro e escuro; fonte Plus Jakarta Sans; verde-azulado para entradas, coral para saídas, azul de apoio; verde, amarelo e vermelho só para saúde.
- **Animações:** números que contam até o valor, anéis, barras, rosca e linhas que se desenham, painéis que entram em sequência, cartões de crédito com reflexo, status que pulsa e confirmação "✓ Salvo". Tudo desligado quando o sistema pede menos movimento (prefers-reduced-motion).
- **Painel, além da seção 2:**
  - anel com a taxa de poupança e a sobra em destaque;
  - "para onde foi a renda" (fixos e parcelas, dia a dia, sobra);
  - comparação com o mês anterior e a categoria que mais pesou;
  - nove indicadores com a variação sobre o mês anterior e minilinha de 6 meses: taxa de poupança, gasto médio por dia, projeção do mês, renda comprometida, parte no crédito, custo fixo, reserva de emergência em meses (meta de 6), limite dos cartões em uso e patrimônio líquido (contas + objetivos − dívidas e faturas em aberto);
  - gráfico entrou × saiu dos últimos 6 meses, rosca por categoria com setas de variação, mapa de calor dos gastos por dia, divisão por pessoa, objetivos em anéis, dívidas e parcelas a vencer, próximas faturas e saldo das contas.
- **Faturas:** o cartão desenhado como cartão real, o limite usado e barras das próximas 4 faturas.
- "Custo fixo" = categorias Moradia, Dívidas, Assinaturas, Educação + qualquer parcela. *(Escolha do Claude.)*

## 10. Restrições

- Uso principal no celular, com uma mão e rápido. Deve funcionar bem em telas de 360px.
- Custo zero ou próximo de zero (planos gratuitos). A exceção é a leitura de faturas em PDF pela Claude API: centavos por fatura, ou seja, poucos reais por mês para 4 cartões. Precisa de uma chave da API da Anthropic.
- Dados financeiros privados: acesso só pelos membros da casa.

## 11. Deixado para quem constrói

- Estrutura de pastas, nomes de tabelas e componentes, biblioteca de UI.
- Detalhes visuais dentro do princípio "enxuto".
- Como gerar as recorrências (job agendado ou gerar ao abrir o app).
- Estratégia de testes. As regras da seção 8 (fatura, parcelas, saúde) merecem testes automatizados.
- Exportar dados em CSV (desejável, não obrigatório na v1).
