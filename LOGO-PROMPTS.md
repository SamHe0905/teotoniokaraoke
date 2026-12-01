# Logo do Karaokê do Teotônio — prompts para Google Flow

## Antes de colar: o problema do texto

Geradores de imagem erram letra, e erram muito mais com acento — o **ô** de Teotônio
quase certamente vai sair torto, virar "Teotonio", "Teotõnio" ou um borrão. Então o
caminho que funciona é:

1. Gere o **símbolo** (o microfone, o emblema, o letreiro) com `no text, no letters`.
2. Coloque o nome depois no Canva/Figma, com fonte de verdade.

Se quiser tentar o texto direto na imagem, use as variações marcadas com **[COM TEXTO]**
e espere gerar 6–10 vezes até sair uma legível. Nomes curtos saem melhor.

Prompts em inglês de propósito: o Imagen/Veo responde melhor assim. Use proporção **1:1**.

---

## Direção 1 — Letreiro neon de bar de karaokê (a mais "festa")

```
A glowing neon sign of a vintage vocal microphone with a curved cable, mounted on a
dark midnight-blue brick wall. The microphone is outlined in bright magenta neon tubing,
with a halo of cyan neon light radiating behind it in three concentric arcs like sound
waves. Realistic neon glass tubes with visible filament glow, soft bloom, subtle
reflection on the wall, tiny dust particles in the light. Centered composition, square
format, generous empty space below the microphone for a logotype. Moody nightclub
lighting, deep shadows, rich saturated color. No text, no letters, no words.
```

**Negativos (se o Flow tiver campo separado):** `text, letters, words, watermark, people, blurry, cluttered background`

---

## Direção 2 — Emblema vintage de clube (a mais "elegante")

```
A vintage circular emblem badge in flat vector style, cream and deep navy palette with
a single warm gold accent. At the center, a 1950s ribbon microphone drawn in clean
monoline strokes, flanked by two small five-pointed stars. A thin double ring forms the
border of the badge, with a banner ribbon crossing the bottom third, left intentionally
blank. Classic letterpress aesthetic, slight paper grain texture, crisp geometric
symmetry, no gradients. Centered, square format, isolated on a flat cream background.
No text, no letters, no words.
```

Essa é a que fica melhor impressa em camiseta e em copo.

---

## Direção 3 — Mark moderno chapado (a melhor pra ícone do app)

```
A bold modern logo mark: a stylized microphone silhouette whose grille is formed by a
sound-wave equalizer pattern of five vertical rounded bars of increasing height. Thick
confident shapes, geometric construction, flat design with zero gradients, limited
palette of vibrant violet, electric cyan and off-white. Strong negative space, sharp
clean edges, sticker-ready, high contrast. Perfectly centered, square format, isolated
on a plain white background, generous margins. Vector logo design, no text, no letters.
```

Pega bem como favicon e como ícone na tela do app em 32px.

---

## Direção 4 — Mascote/carimbo divertido (a mais "confra de escola")

```
A playful retro mascot badge: a cheerful cartoon microphone character with simple dot
eyes and a wide confident smile, holding a tiny music note, drawn in bold black outlines
with flat color fills of coral red, mustard yellow and teal. Mid-century cartoon style,
slight offset-print misregistration and visible paper texture, like a 1960s matchbook
illustration. Centered on a cream background inside a soft rounded-square frame, square
format. No text, no letters, no words.
```

---

## Nome definido: **Karaokê do Teotônio**

São 19 caracteres e **dois acentos** (Ê e Ô) — ou seja, é o pior caso possível para
gerador de imagem. Reforçando: gere o símbolo sem texto e componha o nome na edição.
Não vale a pena brigar com isso.

### Lockup (como arranjar o nome ao lado do símbolo)

O nome é comprido, então não jogue tudo em uma linha só — some na TV e vira um fio
fino no ícone. Três arranjos que funcionam:

**A. Hierarquia (recomendado)** — "KARAOKÊ" grande e pesado, "DO TEOTÔNIO" menor logo
abaixo, alinhado pela largura do primeiro. O olho lê "Karaokê" de longe e o resto chega
depois. É o que escala melhor de pôster a cabeçalho.

```
   [símbolo]
   KARAOKÊ
  do Teotônio
```

**B. Duas linhas iguais** — "KARAOKÊ DO" / "TEOTÔNIO" no mesmo corpo, caixa alta,
entrelinha apertada (0.9). Bloco compacto e sólido, bom pra camiseta e emblema.

**C. Símbolo à esquerda** — microfone à esquerda, nome em duas linhas à direita.
Esse é o formato pro cabeçalho do app, onde a faixa é larga e baixa.

### No ícone do app, não use o nome

Em 32px nenhuma dessas opções é legível. Use **só o símbolo**, ou o monograma **KT**.
Deixe o nome completo pro cabeçalho, pôster e camiseta.

### Fontes que combinam

- **Archivo Black** ou **Anton** — para "KARAOKÊ". Pesada, condensada, acento desenhado
  direito (muita display gringa estraga o Ê e o Ô).
- **Bebas Neue** — alternativa mais estreita, boa pra opção B.
- **Inter** ou **Archivo** no peso Medium — para "do Teotônio" e para o app.

Confira o Ê e o Ô em caixa alta antes de fechar a fonte: é onde as display tropeçam.

---

## [COM TEXTO] Se quiser tentar o nome na imagem

Vale no pôster, onde um errinho passa; não vale no logo final. Gere umas 8 vezes.

```
A glowing neon sign on a dark midnight-blue brick wall. The word "KARAOKE" in bold
condensed uppercase letters made of bright magenta neon tubing, with the smaller words
"DO TEOTONIO" in cyan neon directly below it, centered and aligned to the same width.
A small neon microphone icon sits centered above the text. Realistic neon glass tubes
with visible filament, warm bloom, soft reflection on the wall. Centered composition,
square format, perfectly legible lettering, correct spelling, high contrast.
```

Escrevi **KARAOKE** e **TEOTONIO** sem acento de propósito. Pedir Ê e Ô ao modelo é
pedir borrão; os acentos entram depois, na edição — são dois traços no Figma.

---

## Pôster da confra (bônus)

```
A vintage karaoke night poster illustration, portrait format. A retro vocal microphone
on a stand at the center, lit by a single warm spotlight from above, with a dark teal
background and radiating sunburst rays in mustard yellow. Confetti and small music notes
scattered in the air. 1960s offset-print aesthetic with visible paper grain, limited
four-color palette, slight misregistration. Large empty area in the lower third for text.
No text, no letters, no words.
```

O espaço vazio no terço inferior é onde você joga "Karaokê do Teotônio · Confra 2026".
