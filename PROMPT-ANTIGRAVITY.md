# Prompt de construção — "Karaokê do Teotônio"

> Cole este documento inteiro como prompt inicial. Ele é a especificação completa:
> siga as fases na ordem e não invente requisitos fora do escopo.

---

## 1. Contexto e objetivo

Construa um **web app de karaokê para uso interno e não comercial**, usado em uma
confraternização de escola. Roda em um notebook ligado numa TV/projetor, com som
na caixa da sala. Os convidados escolhem músicas, cantam, e o app dá uma **nota de
0 a 100** no fim de cada música, montando um ranking da festa.

O vídeo vem do **YouTube embutido** (player oficial). A nota vem da **análise do
microfone** no navegador.

Prioridades, nesta ordem:

1. **Não travar na festa.** Nenhum fluxo pode depender de rede instável, de cota de
   API ou de permissão que falhe silenciosamente. Todo caminho crítico tem fallback.
2. **Legível de longe.** A tela é vista a 4–6 metros. Tipografia grande, contraste alto.
3. **Diversão > precisão.** A nota precisa ser plausível, consistente e divertida —
   não é um avaliador musical sério (ver seção 6).
4. Código limpo e tipado, mas sem over-engineering. É um projeto de uma festa.

---

## 2. Stack

- **Vite + React 18 + TypeScript** (strict).
- **Tailwind CSS** para estilo. Sem biblioteca de componentes.
- **Zustand** para estado global (fila, sessão, ranking).
- **Framer Motion** para as animações de nota/pódio.
- **Sem backend** no MVP. Persistência em `localStorage`.
- Deploy final: build estático (`vite build`), servido local ou em Vercel.

Não adicione nenhuma dependência além dessas sem necessidade real.

---

## 3. Arquitetura de telas

Rota única com três "modos" (sem react-router, basta estado):

### 3.1 Palco (tela principal)
- Player do YouTube em 16:9, ocupando o máximo da tela.
- Overlay inferior: nome do cantor atual + título da música.
- Overlay lateral direito (colapsável): próximos 3 da fila.
- Overlay de **nota ao vivo**: barra/medidor discreto que sobe e desce enquanto a
  pessoa canta (feedback imediato, sem número — o número só aparece no fim).
- Ao terminar o vídeo (`onStateChange` → `ENDED`): animação de revelação da nota,
  3 segundos, e então avança automaticamente para o próximo da fila.

### 3.2 Fila / Buscar
- Campo "Quem vai cantar?" (nome) + campo de busca da música.
- Resultados em grid de cards com thumbnail, título, canal e duração.
- Botão "Adicionar à fila". A fila é reordenável (drag) e cada item tem remover.
- Três formas de adicionar uma música, todas sempre disponíveis:
  1. Busca via YouTube Data API.
  2. **Colar URL ou ID do YouTube** direto (funciona com cota esgotada ou API fora).
  3. **Catálogo curado local** (`src/data/catalog.json`): ~40 músicas de karaokê
     pré-validadas, com `videoId`, título, artista e tags. É o fallback que garante
     que a festa acontece mesmo sem API nenhuma.

### 3.3 Ranking
- Pódio animado (1º, 2º, 3º) + tabela completa da sessão.
- Cada linha: cantor, música, nota, selo de destaque (ver 6.5).
- Botões: "Exportar resultados (JSON)" e "Encerrar sessão".

Atalhos de teclado globais: `Espaço` play/pause, `N` próxima, `F` fullscreen,
`Esc` sai do fullscreen, `R` abre ranking.

---

## 4. Integração com o YouTube — regras obrigatórias

### 4.1 Player
- Carregue a **IFrame Player API** (`https://www.youtube.com/iframe_api`) uma única
  vez, num hook `useYouTubePlayer` que encapsula criação, destruição e eventos.
- `playerVars`: `controls: 0`, `disablekb: 1`, `modestbranding: 1`, `rel: 0`,
  `playsinline: 1`, `iv_load_policy: 3`. Os controles são do nosso app.
- Trate explicitamente o evento `onError` (códigos 2, 5, 100, 101, 150). Em qualquer
  erro: mostrar aviso curto na tela, **pular automaticamente** para o próximo da fila
  em 5 segundos e marcar o item como "não embutível" no histórico. Nunca deixar a
  tela parada num player morto.

### 4.2 Busca (YouTube Data API v3)
- Endpoint `search.list` com, obrigatoriamente:
  `type=video`, `videoEmbeddable=true`, `videoSyndicated=true`,
  `maxResults=12`, `regionCode=BR`, `relevanceLanguage=pt`, `safeSearch=moderate`.
  Sem `videoEmbeddable` + `videoSyndicated`, metade dos resultados falha na hora de
  cantar — e esse é o pior momento possível pra descobrir.
- A query enviada é `"<termo do usuário> karaoke"` (o app acrescenta a palavra).
- Chave em `.env` como `VITE_YT_API_KEY`, restrita por referrer HTTP no Google Cloud.
- **Cache obrigatório**: cada busca é guardada em `localStorage` com TTL de 24h.
  A cota grátis é de 10.000 unidades/dia e cada busca custa 100 → ~100 buscas/dia.
  Sem cache, uma festa movimentada estoura isso.
- Se a API retornar 403/quota ou falhar: mostrar mensagem clara ("busca indisponível,
  use o catálogo ou cole o link") e manter os outros dois caminhos de adição vivos.

### 4.3 Limites que o projeto respeita (não tente contornar)
- Nada de baixar vídeo, extrair áudio ou remover anúncios.
- Sem mudança de tom (o player não expõe pitch shift; `setPlaybackRate` altera
  velocidade e tom juntos e soa mal — não use como "mudar tom").
- O áudio do vídeo não passa pelo nosso grafo de áudio; não há como mixar o
  microfone com ele no navegador. Microfone vai na caixa de som, por fora.

---

## 5. Modelo de dados

```ts
type Singer = { id: string; name: string };

type Track = {
  videoId: string;
  title: string;
  channel?: string;
  durationSec?: number;
  source: 'search' | 'url' | 'catalog';
};

type QueueItem = {
  id: string;
  singer: Singer;
  track: Track;
  addedAt: number;
};

type Performance = {
  id: string;
  singer: Singer;
  track: Track;
  score: number;              // 0–100
  breakdown: ScoreBreakdown;  // ver 6.3
  badge?: Badge;
  playedAt: number;
};

type Session = {
  id: string;
  startedAt: number;
  queue: QueueItem[];
  history: Performance[];
  strictness: 'leniente' | 'normal';  // ver 6.4
};
```

Persistir `Session` inteira em `localStorage` a cada mudança, com recuperação no
boot ("retomar sessão de hoje?"). Um F5 no meio da festa não pode zerar o ranking.

---

## 6. Motor de pontuação — leia com atenção

Esta é a parte que diferencia o projeto. Implemente exatamente como descrito.

### 6.1 O que é possível e o que não é (seja honesto na UI)
Não temos acesso ao áudio do YouTube nem à melodia original da música. Logo **não é
possível comparar o que a pessoa cantou com o que ela deveria cantar**. A nota mede
**como a pessoa cantou**: se cantou de verdade, se sustentou notas, se variou de
altura, se manteve energia e constância.

Mostre isso na UI, uma vez, em texto pequeno:
*"A nota avalia presença, estabilidade e energia da voz — não compara com a melodia
original. É para diversão."*

Não finja precisão que não existe; isso também evita discussão na festa.

### 6.2 Captura e detecção de pitch
- `getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false,
  autoGainControl: false, channelCount: 1 } })`. Esses três `false` são essenciais:
  o processamento padrão do navegador destrói a análise de pitch.
- `AudioContext` → `MediaStreamSource` → filtro passa-altas (80 Hz, remove ronco) →
  `AnalyserNode` com `fftSize = 2048`.
- Loop de análise a cada ~23ms (um frame por buffer), via `requestAnimationFrame`
  ou `AudioWorklet`.
- Detecção de pitch por **autocorrelação normalizada (NSDF, estilo YIN simplificado)**
  sobre o buffer de domínio do tempo. Faixa útil: 70–1100 Hz. Cada frame produz
  `{ hz, clarity (0–1), rms }`.
- Um frame conta como **voz** se `rms > noiseFloor * 3` **e** `clarity > 0.9`.
- **Calibração**: nos primeiros 3 segundos de cada música, não pontue — meça o
  `noiseFloor` ambiente. Mostre "calibrando..." no medidor.

### 6.3 Métricas (as cinco, com estes pesos)
Calculadas sobre todos os frames da música:

| Métrica | O que mede | Como calcular | Peso |
|---|---|---|---|
| **Presença** | se a pessoa realmente cantou | % de frames de voz dentro da janela de performance (descontando intro/instrumental: use os 85% centrais do vídeo como janela) | 30% |
| **Estabilidade** | notas sustentadas, sem tremer | fração dos frames de voz que ficam dentro de ±50 cents de um centro local estável por ≥150ms | 25% |
| **Alcance** | variação melódica real | span em semitons entre os percentis 5 e 95 da distribuição de pitch; normalizado: 0 semitom = 0, 12+ semitons = 1 | 20% |
| **Constância** | cantou do começo ao fim | desvio padrão da taxa de frames de voz por janelas de 5s (menor desvio = melhor) | 15% |
| **Energia** | entrega, dinâmica | diferença entre percentis 90 e 20 do RMS, normalizada | 10% |

`raw = Σ(métrica × peso)` → `score = clamp(round(55 + 40 × raw), 0, 100)`.

A curva é deliberadamente generosa: numa festa, nota 34 mata o clima. O resultado
típico deve cair entre **70 e 96**, com 97+ sendo difícil.

### 6.4 Antifraude e o problema do vazamento de áudio
- **Monotonia**: se `Alcance < 0.1` e `Presença > 0.9` (alguém segurando um grito ou
  um apito constante), aplique teto de 70 na nota.
- **Vazamento**: o som do vídeo entra no microfone. Isso é inevitável com caixa aberta
  e infla a Presença. Mitigação: o limiar de voz usa `noiseFloor` medido **com o vídeo
  já tocando** (daí a calibração nos 3s iniciais, que devem acontecer com o áudio no ar),
  e o modo `leniente` (padrão) usa limiares mais altos para voz. Documente no README
  que headset ou microfone direcional dá nota mais fiel.
- Se o microfone for negado ou não existir: a música toca normalmente, o medidor some,
  e a performance entra no histórico **sem nota** (marcada "sem microfone"). Nunca
  bloqueie a música por causa do microfone.

### 6.5 Selos (um por performance, o primeiro que se aplicar)
- `AFINADÍSSIMO` — Estabilidade > 0.85
- `FOLE DE GAITA` — Alcance > 0.8
- `MARATONISTA` — Presença > 0.9 e duração > 4min
- `ALMA DA FESTA` — Energia > 0.85
- `CORAGEM` — nota < 60 (sempre positivo, nunca zoeira pesada)

---

## 7. Direção visual

- Tema escuro. Fundo `#0a0a0f` com gradiente radial sutil roxo/azul.
- Acentos: um roxo vibrante e um ciano, usados com parcimônia.
- Tipografia: uma display pesada para títulos e números de nota (ex. Archivo Black
  ou similar via Google Fonts) e uma neutra para o resto (Inter).
- **Escala para TV**: nenhum texto abaixo de 18px; números de nota em 120px+;
  margens de segurança de 5% nas bordas; alvos de toque ≥ 44px.
- A revelação da nota é o momento de clímax: contagem animada de 0 até a nota,
  easing desacelerando, selo entrando depois, confete apenas acima de 90.
- Zero scroll na tela Palco. Tudo cabe em 1080p.

---

## 8. Ordem de construção (não pule etapas)

**Fase 1 — Esqueleto jogável**
Projeto Vite + Tailwind + Zustand. Tela Palco com player funcionando a partir de um
`videoId` fixo. Controles por teclado. Fullscreen.

**Fase 2 — Fila**
Store da fila, tela Buscar com catálogo local e colar URL (ainda sem API). Avanço
automático no fim do vídeo. Persistência em localStorage.

**Fase 3 — Busca na API**
`search.list` com todos os parâmetros da seção 4.2, cache de 24h, tratamento de
quota e de erro do player.

**Fase 4 — Motor de pontuação**
Captura de microfone, detector de pitch, as cinco métricas, calibração, antifraude.
Medidor ao vivo no Palco. Revelação da nota no fim.

**Fase 5 — Ranking e acabamento**
Pódio, tabela, selos, exportar JSON, retomar sessão, animações, polimento visual.

Ao fim de cada fase: o app precisa estar **utilizável**. Não comece a seguinte com a
anterior quebrada.

---

## 9. Critérios de aceite

- [ ] Adiciono 3 músicas com nomes diferentes, dou play, e as três tocam em sequência
      sem nenhum clique extra.
- [ ] Um vídeo não embutível pula sozinho em 5s com aviso, sem travar a fila.
- [ ] Com a chave da API removida do `.env`, ainda consigo montar e rodar a fila
      inteira (catálogo + URL colada).
- [ ] Cantar normal dá nota entre 70 e 96. Ficar em silêncio dá nota baixa. Gritar
      uma nota só não passa de 70.
- [ ] Negar a permissão de microfone não impede nenhuma música de tocar.
- [ ] F5 no meio da festa recupera fila e ranking.
- [ ] Legível a 5 metros de uma TV de 50".
- [ ] `npm run build` sem erros de TypeScript.

## 10. Fora de escopo (não implemente)

Login, contas, backend, controle pelo celular, mudança de tom, gravação de áudio,
mixagem de microfone no áudio do vídeo, qualquer download de mídia, monetização.

## 11. Entregáveis

- Código-fonte organizado (`src/components`, `src/hooks`, `src/store`, `src/lib/audio`,
  `src/lib/youtube`, `src/data`).
- `.env.example` com `VITE_YT_API_KEY=`.
- `README.md` com: como rodar, como obter e restringir a chave da API, como montar o
  som da festa (microfone na caixa, headset dá nota melhor), e a nota honesta sobre o
  que a pontuação mede e o que não mede.
- `src/data/catalog.json` populado com ~40 músicas de karaokê em português e inglês,
  de canais de karaokê estabelecidos, todas verificadas como embutíveis.

---

## 12. Identidade visual e logo — construir em código

O app se chama **Karaokê do Teotônio**. O logo **não é um arquivo de imagem**: é um
componente React desenhado com CSS e SVG. Nada de PNG, nada de asset externo, nada de
Figma. Motivo prático: assim o nome sai com os acentos corretos (Ê e Ô), escala de
favicon a tela cheia sem perder nitidez, e anima de graça.

### 12.1 Paleta (defina como CSS custom properties no `:root`)

```css
--bg:        #0A0A0F;   /* fundo base */
--bg-glow:   #140B2E;   /* centro do gradiente radial */
--neon-pink: #FF2BD6;   /* acento primário */
--neon-cyan: #22E8F5;   /* acento secundário */
--ink:       #FFF0FB;   /* preenchimento das letras de neon */
--text:      #E8E6F0;   /* texto comum */
--muted:     #8B88A0;   /* texto secundário */
```

### 12.2 Tipografia (Google Fonts)

- **Anton** — "KARAOKÊ". Condensada, pesada, e desenha o Ê corretamente.
- **Inter** (400/500/700) — todo o resto da interface.

Carregue apenas os pesos usados, com `display=swap`.

### 12.3 Componente `<NeonLogo />`

Props: `size: 'hero' | 'header' | 'mark'`, `animated?: boolean` (padrão `true`).

Estrutura do lockup — duas linhas, hierarquia, centralizado:

```
      [ícone do microfone em SVG]
          K A R A O K Ê           ← Anton, magenta, grande
         DO  TEOTÔNIO             ← Anton, ciano, ~38% do tamanho acima
```

Regras de composição:
- `text-transform: uppercase`, `line-height: 0.85` entre as duas linhas.
- A segunda linha usa `letter-spacing` aberto o suficiente para que sua largura
  renderizada case com a da primeira. Não deixe desalinhado — é o detalhe que separa
  "parece logo" de "parece texto".
- `size="hero"`: primeira linha em `clamp(64px, 11vw, 180px)`.
- `size="header"`: primeira linha em 28px.
- `size="mark"`: **só o ícone SVG**, sem texto (ver 12.5).

### 12.4 O efeito neon em CSS

Preenchimento quase branco com pilha de `text-shadow` de blur crescente na cor do neon.
A camada branca estreita no início é o que cria o núcleo quente do tubo — sem ela o
texto parece apenas colorido e borrado, não aceso:

```css
.neon-pink {
  color: var(--ink);
  text-shadow:
    0 0 2px #fff,
    0 0 8px var(--neon-pink),
    0 0 20px var(--neon-pink),
    0 0 42px var(--neon-pink),
    0 0 80px rgba(255, 43, 214, 0.55);
}
```

Mesma estrutura para `.neon-cyan` trocando a cor. Nos tamanhos `header` e `mark`,
reduza os blurs pela metade — brilho grande em texto pequeno vira borrão.

### 12.5 Ícone / favicon

SVG inline, desenhado no componente (não importado de arquivo): um microfone de
contorno simples com duas arcas concêntricas atrás, `stroke` de largura uniforme,
`stroke-linecap: round`, magenta no microfone e ciano nas arcas, `fill: none`.
Geometria mínima: precisa ser reconhecível a 16px. Sem texto no ícone.

Gere também `public/favicon.svg` com esse mesmo desenho.

### 12.6 Animação

Duas animações, ambas em CSS:

1. **Acender** — ao montar a tela de abertura: opacidade pulsando em dois falsos
   contatos rápidos (como neon velho ligando) e então estabiliza. Duração total 1.2s,
   roda uma vez. Primeiro o texto magenta, depois o ciano com 200ms de atraso.
2. **Respirar** — loop infinito de 4s, `ease-in-out`, variando `filter: brightness()`
   entre 0.95 e 1.05. Quase imperceptível, mas é o que faz a tela parada parecer viva.

Envolva as duas em `@media (prefers-reduced-motion: reduce)` desativando tudo e
deixando o logo estático e aceso.

### 12.7 Onde o logo aparece

- **Tela de abertura do Palco** (quando a fila está vazia ou antes do primeiro play):
  `size="hero"` centralizado, sobre o fundo escuro com gradiente radial, com a chamada
  "Confra 2026" em Inter `--muted` abaixo.
- **Cabeçalho** das telas Fila e Ranking: `size="header"`, alinhado à esquerda.
- **Favicon e título da aba**: ícone + "Karaokê do Teotônio".

### 12.8 O que não fazer

- Não use imagem de parede de tijolo, nem textura fotográfica, nem PNG de logo.
- Não use `box-shadow` para o brilho do texto (é `text-shadow`); no SVG, use
  `filter: drop-shadow()` em camadas.
- Não anime `text-shadow` diretamente — é caro e engasga em notebook fraco. Anime
  `opacity` e `filter: brightness()`.

### 12.9 Critérios de aceite da identidade

- [ ] O nome aparece escrito **Karaokê do Teotônio**, com os dois acentos.
- [ ] O logo hero é legível a 5 metros de uma TV de 50".
- [ ] O favicon é reconhecível a 16px na aba do navegador.
- [ ] Nenhum arquivo de imagem raster no projeto para o logo.
- [ ] Com `prefers-reduced-motion`, nada pisca e nada pulsa.
