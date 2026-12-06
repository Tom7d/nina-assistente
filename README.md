# Nina, assistente pessoal pra Alexa

Assistente pessoal que conversa pela **Alexa** e manda notificações no **celular**. Ela foi feita pra quem tem rotina corrida, esquece compromissos e trabalha em **escalas que mudam todo dia**.

Diferente dos lembretes comuns da Alexa, a Nina **vai atrás de você**: pergunta a escala do dia, insiste se você não responde, agenda os avisos sozinha e leva em conta o seu cansaço antes de sugerir qualquer coisa.

**Custo: R$ 0.** Tudo roda nos planos grátis do Google, da Amazon e de serviços abertos.

---

## O que ela faz

**Trabalho**
- Todo dia às 17h pergunta se saiu a escala, e repete a cada 30 minutos até você responder.
- Você responde do seu jeito ("vou às 21h", "amanhã às 6", "folga") e ela entende com IA.
- Agenda sozinha o alongamento (2h15 antes), o aviso de 1 hora antes e o aviso de sair (15 min antes), com previsão do tempo e o lembrete do que levar.

**Saúde e energia**
- Rotinas de alongamento guiadas por voz, um exercício por vez.
- Depois de turno pesado, o dia seguinte vira dia de descanso.
- Registra dores e sugere procurar um profissional se elas se repetirem.
- Modo "dia ruim": cancela as cobranças e mantém só o essencial.

**Hábitos e casa**
- Confere o quarto arrumado, a corrida (começando leve), roupas, compras e contas.
- Comemora sequências e acompanha metas do mês.
- Limite de tempo de jogo por lazer (live não conta).

**Contexto**
- Sabe se você está em casa (localização do celular). Em casa ela fala pela Alexa, fora de casa manda pro celular.
- Horário de silêncio, modo visita e anti-chatice (no máximo 3 falas por hora).
- **Plano B:** se a IA cair, os avisos de trabalho continuam funcionando.

---

## Como funciona

```mermaid
flowchart LR
    Voce((Você)) -- fala --> Alexa[Alexa / Echo]
    Alexa --> Skill[Skill Alexa-hosted<br/>Node.js]
    Skill -- HTTPS --> Cerebro[Google Apps Script<br/>o cérebro]
    Celular[Celular<br/>MacroDroid / Atalhos] -- chegou / saiu de casa --> Cerebro
    Cerebro -- conversa --> Gemini[Gemini API]
    Cerebro -- previsão --> Clima[Open-Meteo]
    Cerebro -- fala / abre a skill --> VM[Voice Monkey] --> Alexa
    Cerebro -- notificação --> Ntfy[ntfy] --> Voce
    Relogio[Gatilho a cada 5 min] --> Cerebro
```

| Peça | Função | Custo |
|---|---|---|
| **Google Apps Script** | Cérebro: memória, escala, agenda, regras | Grátis |
| **Gemini API** | Entende o que você fala e responde | Plano gratuito |
| **Skill Alexa-hosted** | Ponte entre a sua voz e o cérebro | Grátis |
| **Voice Monkey** | Faz a Alexa falar e abrir a skill sozinha | Plano gratuito |
| **ntfy** | Notificações no celular | Grátis |
| **Open-Meteo** | Previsão do tempo | Grátis, sem cadastro |

A IA não agenda nada por conta própria. Ela responde em **JSON** com a fala e uma lista de **ações** (`salvar_escala`, `marcar_feito`, `registrar_dor`...), e o código executa essas ações. Assim os avisos importantes não dependem da IA "lembrar" de nada.

---

## Estrutura

```
apps-script/
  Code.gs              cérebro: estado, agenda, relógio, integrações
  Prompt.gs            personalidade e regras da assistente
  appsscript.json      manifesto (fuso horário e web app)
alexa-skill/
  lambda/index.js      código da skill (repassa a fala pro cérebro)
  interaction-model/
    pt-BR.json         modelo de interação em português
docs/
  GUIA.md              instalação passo a passo
```

---

## Instalação

O passo a passo completo está em **[docs/GUIA.md](docs/GUIA.md)**. O resumo:

1. Crie um projeto no **Google Apps Script** e cole `Code.gs`, `Prompt.gs` e `appsscript.json`.
2. Preencha o bloco `CONFIGURAÇÃO` no início do `Code.gs`.
3. Rode `instalar()` e publique como **App da Web**.
4. Crie uma skill **Alexa-hosted (Node.js)** em português, cole o modelo e o `index.js`.
5. Configure o **Voice Monkey** e crie as rotinas no app Alexa.
6. Configure o celular pra avisar quando você chega e sai de casa.

---

## Segurança

Este repositório **não tem nenhuma chave, senha ou dado pessoal**. Todos os campos sensíveis estão como `COLE_...` ou `SEU_...`.

- **Nunca** suba o seu `Code.gs` preenchido. Edite a configuração só no editor do Apps Script.
- A senha (`SENHA`) protege o seu web app, porque a URL é pública.
- No plano gratuito do Gemini, o Google pode usar as conversas pra melhorar os produtos. Não fale senhas nem dados sensíveis pra assistente.

---

## Aviso

As rotinas de alongamento e as sugestões de saúde são cuidados gerais e **não substituem** médico ou fisioterapeuta.

---

Feito por **[Tom7D](https://github.com/Tom7D)** com ajuda de IA (vibe coding). Licença MIT.
