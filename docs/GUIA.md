# Guia de instalação da assistente (tudo grátis)

São 6 partes. Faça uma de cada vez e teste antes de passar pra próxima.
Tempo total: umas 2 horas, de preferência no computador.

Arquivos:
- `apps-script/Code.gs`, `Prompt.gs` e `appsscript.json` vão pro Google Apps Script (o cérebro)
- `alexa-skill/lambda/index.js` e `alexa-skill/interaction-model/pt-BR.json` vão pra skill da Alexa

---

## Parte 1: celular recebendo notificações (ntfy) - 5 min

1. Instale o app **ntfy** (Android ou iPhone, é grátis).
2. Toque em **+** e assine um tópico com um nome grande e difícil de adivinhar, tipo `meu-nome-lembretes-x7k2q9`. Quem souber esse nome consegue te mandar mensagem, então não use nada óbvio.
3. Guarde esse nome: ele vai no `NTFY_TOPICO`.

## Parte 2: chave grátis da IA (Gemini) - 5 min

1. Entre em **aistudio.google.com** com sua conta Google.
2. Clique em **Get API key → Create API key**.
3. Copie a chave: ela vai no `GEMINI_KEY`.
4. Na lista de modelos, confira se existe `gemini-flash-lite-latest`. Se não existir, copie o nome de um modelo **Flash-Lite** ou **Flash** e coloque no `GEMINI_MODEL`. Prefira os mais rápidos, porque a Alexa só espera uns 8 segundos pela resposta.

Lembrete: no plano grátis, o Google usa as conversas pra melhorar os produtos. Não fale senhas nem coisas muito pessoais pra ela.

## Parte 3: o cérebro (Google Apps Script) - 20 min

1. Entre em **script.google.com → Novo projeto**. Dê o nome "Assistente".
2. Apague o que tiver no `Código.gs` e cole todo o `Code.gs`.
3. Clique em **+ → Script**, chame de `Prompt` e cole todo o `Prompt.gs`.
4. Em **Configurações do projeto** (engrenagem), marque **"Mostrar arquivo de manifesto appsscript.json"**. Volte no editor, abra o `appsscript.json` e troque tudo pelo conteúdo do arquivo `appsscript.json`.
5. No começo do `Code.gs`, preencha o bloco **CONFIGURAÇÃO**:
   - `NOME`, `USUARIO` e `INVOCACAO`
   - `SENHA`: invente uma senha grande, sem espaço
   - `GEMINI_KEY` e `NTFY_TOPICO` (das partes 1 e 2)
   - `LAT` e `LON` da sua cidade (pesquise "latitude longitude [sua cidade]")
   - Live, limite de jogo e horário de silêncio
   - Os campos do Voice Monkey ficam pra parte 5
6. Salve. No menu de funções lá em cima, escolha **testarCelular** e clique em **Executar**. O Google vai pedir permissão: clique em **Revisar permissões → sua conta → Avançado → Acessar Assistente (não seguro) → Permitir**. Isso aparece porque o script é seu e não foi verificado pelo Google, é normal.
   - Chegou notificação no celular? Parte 1 ok.
7. Rode **testarIA**. Em **Registro de execução** deve aparecer um JSON com `"fala"`. Parte 2 ok.
8. Rode **instalar**. Isso liga o relógio que roda a cada 5 minutos.
9. Clique em **Implantar → Nova implantação → engrenagem → App da Web**:
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   - Clique em **Implantar** e copie a **URL do app da Web** (termina em `/exec`).

Importante: toda vez que você mudar o código depois, vá em **Implantar → Gerenciar implantações → editar (lápis) → Versão: Nova versão → Implantar**. Se não fizer isso, a mudança não vale pra Alexa.

## Parte 4: a skill da Alexa - 30 min

1. Entre em **developer.amazon.com/alexa/console/ask** com a **mesma conta Amazon da sua Alexa**.
2. **Create Skill**:
   - Nome: o nome da assistente
   - Idioma: **Portuguese (BR)**
   - Tipo: **Other → Custom**
   - Hospedagem: **Alexa-hosted (Node.js)** (é a grátis)
   - Template: **Start from Scratch**
3. No menu da esquerda, abra **Interaction Model → JSON Editor**. Apague tudo, cole o `alexa-skill/interaction-model/pt-BR.json` e troque `"minha assistente"` pelo nome que você vai falar (minúsculas, pelo menos 2 palavras). Clique em **Save** e depois em **Build Skill**.
4. Aba **Code**: abra `lambda/index.js`, apague tudo e cole o `alexa-skill/lambda/index.js`. Preencha `URL_CEREBRO` (da parte 3) e `SENHA` (a mesma do Code.gs). Clique em **Save** e depois em **Deploy**.
5. Aba **Test**: mude de "Off" pra **Development**. Digite "abrir minha assistente" e depois "oi, tudo bem?". Se ela responder, funcionou.
6. Agora teste na Alexa do quarto: **"Alexa, abrir minha assistente"**. Ela funciona na sua conta sem precisar publicar.

## Parte 5: a Alexa falando sozinha (Voice Monkey) - 20 min

1. Entre em **voicemonkey.io**, crie a conta grátis e ative a skill **Voice Monkey** no app Alexa.
2. No console do Voice Monkey, crie:
   - um device do tipo **Speaker** (pra ela falar avisos). Copie o ID no `VM_SPEAKER`.
   - um device do tipo **Routine Trigger** (pra abrir a skill). Copie o ID no `VM_ABRIR`.
3. Copie o **token da API** no `VM_TOKEN`.
4. No **app Alexa → Mais → Rotinas → +**:
   - Quando: **Casa inteligente** → escolha o Routine Trigger que você criou
   - Ação: **Personalizado** → digite `abrir minha assistente` (com o nome que você escolheu)
   - Dispositivo: a Alexa do quarto
   - Salve.
5. No Apps Script, atualize os campos do Voice Monkey, salve e rode:
   - **testarAlexaFalar**: a Alexa tem que falar o teste.
   - **testarAbrirSkill**: a Alexa tem que abrir a skill sozinha e falar o teste. Responda alguma coisa pra ver se o microfone ficou aberto.
6. Faça a reimplantação (Implantar → Gerenciar implantações → Nova versão).

## Parte 6: saber se você está em casa - 15 min

Nas duas opções abaixo, troque `URL_DO_APP` e `SUA_SENHA` pelos seus.

**Android (MacroDroid, grátis):**
1. Instale o MacroDroid e dê permissão de localização "o tempo todo".
2. Macro 1: Gatilho **Localização → Área geográfica → Entrar** (marque sua casa, raio de uns 100 m). Ação **Conectividade → Requisição HTTP** com:
   - Método: **POST**
   - URL: `URL_DO_APP`
   - Corpo (application/json): `{"senha":"SUA_SENHA","tipo":"local","emCasa":true}`
   - Marque pra seguir redirecionamentos.
3. Macro 2: a mesma coisa com **Sair** e `"emCasa":false`.

**iPhone (app Atalhos):**
1. **Automação → + → Chegar** (sua casa) → **Executar imediatamente**.
2. Ação **Obter conteúdo do URL**: URL `URL_DO_APP`, Método **POST**, Corpo da solicitação **JSON** com os campos `senha` = SUA_SENHA, `tipo` = local, `emCasa` = verdadeiro (booleano).
3. Outra automação com **Sair** e `emCasa` = falso.

Teste: saia de casa e volte. Ao chegar, a Alexa deve te dar as boas-vindas.

---

## Como usar no dia a dia

- **"Alexa, abrir [nome]"** pra conversar sobre qualquer coisa.
- **Às 17h** ela pergunta da escala sozinha. Responda do seu jeito: "vou às 21h", "amanhã às 6", "folga".
- **Fora de casa**: as perguntas chegam no ntfy. Pra responder, abra o **app Alexa no celular** e fale com ela por lá.
- **Modos**: "modo silêncio", "modo visita", "tô sem energia hoje", "pode voltar ao normal".

## Se der problema

- **Ela não responde ou fala "demorei pra pensar"**: troque o `GEMINI_MODEL` por um modelo mais rápido (Flash-Lite).
- **Mudei o código e nada mudou**: faltou reimplantar (Parte 3, passo final).
- **Ver erros**: no Apps Script, menu **Execuções** mostra cada execução e o erro, se tiver.
- **Começar do zero**: rode **zerarMemoria** (apaga a escala, as tarefas e tudo que ela guardou).
- **A IA caiu**: os avisos de trabalho e a pergunta da escala continuam funcionando, e ela entende frases simples como "vou às 21h" ou "folga".
