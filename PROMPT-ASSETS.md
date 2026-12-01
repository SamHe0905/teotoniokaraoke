# Tarefa: integrar os assets de marca ao app

> Prompt incremental. O app **já existe** neste repositório (Vite + React + TS).
> Esta tarefa não reescreve nada: ela só integra os arquivos de marca e ajusta
> os pontos onde a identidade aparece.

---

## 1. Inventário

Na pasta `Assets/` na raiz do projeto:

- **`logo.jpg`** — lockup completo do logo: microfone neon ciano/magenta acima,
  "KARAOKE" em magenta, "DO TEOTONIO" em ciano. 2048×2048, fundo preto sólido,
  1,4 MB.

O vídeo ainda **não está** no repositório. Implemente o suporte a ele mesmo assim
(seção 5), de forma que o app funcione perfeitamente sem o arquivo e passe a usá-lo
automaticamente assim que ele for colocado em `public/intro.mp4`.

---

## 2. Primeiro passo obrigatório: `Assets/` não é servida

O Vite só serve estáticos da pasta `public/`. Um diretório `Assets/` na raiz **não é
acessível por URL** — `<img src="/Assets/logo.jpg">` vai dar 404 em dev e sumir no build.

Crie `public/brand/` e trate `Assets/` apenas como pasta-fonte dos originais.
Mantenha os originais onde estão; não os apague.

---

## 3. Pipeline de otimização (script único, roda uma vez)

1,4 MB para um logo de cabeçalho é inaceitável — e 2048px tem uma moldura enorme de
preto vazio em volta do desenho, que faz o logo parecer minúsculo em qualquer caixa.

Adicione `sharp` como `devDependency` e crie `scripts/build-brand.mjs`, registrado
como `npm run brand`, que lê `Assets/logo.jpg` e gera em `public/brand/`:

| Arquivo | Como gerar | Para quê |
|---|---|---|
| `logo-full.webp` | **trim** do preto em volta, depois resize para 1200px de largura, qualidade 82 | tela de abertura |
| `logo-full@2x.webp` | mesmo trim, 2400px, qualidade 80 | telas de alta densidade |
| `logo-header.webp` | mesmo trim, 480px | cabeçalho |
| `icon-512.png` | **extrair apenas o microfone** (região superior central do original, aproximadamente `left: 700, top: 330, width: 620, height: 530` em coordenadas de 2048 — ajuste até enquadrar bem), resize 512×512 | PWA / compartilhamento |
| `icon-180.png` | mesma extração, 180×180 | ícone de atalho iOS |
| `favicon-32.png` | mesma extração, 32×32 | aba do navegador |

O `trim` é o passo que mais importa: sem ele o logo fica cercado de vazio e some
visualmente dentro do container.

Comite os arquivos gerados em `public/brand/` — a festa não pode depender de rodar
build de imagem na hora.

---

## 4. Como usar o logo

### 4.1 O truque do fundo preto (faça exatamente assim)

O arquivo é JPG, logo **não tem transparência**: é um quadrado preto sólido. Sobre o
fundo `#0A0A0F` do app, esse quadrado aparece como um retângulo de preto levemente
diferente, com borda visível e sujeira de compressão JPEG em volta dos tubos de neon.

A solução não é editar imagem, é CSS:

```css
.brand-img { mix-blend-mode: screen; }
```

Com `screen`, todo pixel preto some completamente e só o neon permanece — porque
preto é o elemento neutro dessa operação de blend. Funciona perfeitamente aqui porque
a arte é neon brilhante sobre preto puro, e resolve de quebra os artefatos de JPEG nas
bordas.

Duas condições para não quebrar: o elemento pai precisa ter fundo **escuro** (nunca
claro), e não pode haver `opacity` ou `filter` no meio criando um novo contexto de
empilhamento entre a imagem e o fundo.

### 4.2 Onde cada peça entra

**Tela de abertura do Palco** (fila vazia / antes do primeiro play):
`logo-full.webp` centralizado, largura máxima de 60% da viewport, com
`mix-blend-mode: screen`. Abaixo, em Inter `--muted`, a linha "Confra 2026".
Use `<img>` com `width`/`height` explícitos para não dar salto de layout, e
`fetchpriority="high"`.

**Cabeçalho das telas Fila e Ranking:** `logo-header.webp`, altura fixa de 40px,
alinhado à esquerda, mesmo blend. Substitui o título em texto que estiver ali hoje.

**Favicon e ícones:** referencie `favicon-32.png` e `icon-180.png` no `index.html`.

**Tela de pontuação e pódio:** não coloque o logo. Esses momentos são do cantor;
marca ali só polui.

### 4.3 Acentos — decisão consciente

O logo foi gerado sem acentos ("KARAOKE DO TEOTONIO") porque gerador de imagem
estraga Ê e Ô. Isso fica assim, é a arte da marca.

Mas **todo texto do app usa a grafia correta**: `Karaokê do Teotônio`, com acentos,
no `<title>`, no `<meta description>`, nos cabeçalhos em texto, nos nomes de arquivo
exportados e no README. Logo sem acento e texto com acento é prática normal de marca;
texto errado não é.

---

## 5. Suporte ao vídeo de abertura

Implemente agora, funcionando sem o arquivo:

- Caminho esperado: **`public/intro.mp4`**.
- Usado como plano de fundo da tela de abertura do Palco, atrás do logo.
- Atributos obrigatórios: `muted`, `loop`, `playsInline`, `autoPlay`,
  `preload="metadata"`. Sem `muted` o navegador bloqueia o autoplay — e áudio de
  abertura competindo com a música do karaokê seria péssimo de qualquer forma.
- `poster` apontando para `logo-full.webp`.
- **Detecção em runtime**: faça um `HEAD` em `/intro.mp4` no mount, ou trate o evento
  `onError` do `<video>`. Se o arquivo não existir, renderize só o fundo com gradiente
  radial e o logo. Nenhum erro no console, nenhum buraco na tela.
- O vídeo **pausa** ao sair da tela de abertura (quando uma música começa). Não deixe
  decodificando em segundo plano durante a performance — rouba CPU exatamente de onde
  ela importa, que é a análise de áudio do microfone.
- Em `prefers-reduced-motion: reduce`, não renderize o vídeo; mostre só o logo.
- Se o arquivo passar de 15 MB, registre um aviso no `npm run brand` sugerindo
  re-encodar. Notebook de escola engasga com vídeo pesado.

---

## 6. Critérios de aceite

- [ ] `npm run brand` gera todos os arquivos de `public/brand/` a partir de `Assets/`.
- [ ] O logo na tela de abertura não mostra nenhum retângulo preto nem borda contra
      o fundo do app.
- [ ] O logo do cabeçalho pesa menos de 60 KB.
- [ ] Sem `public/intro.mp4`, a tela de abertura fica correta e o console fica limpo.
- [ ] Com um `intro.mp4` qualquer, ele toca em loop, mudo, e pausa quando a música começa.
- [ ] O título da aba é `Karaokê do Teotônio`, com os dois acentos.
- [ ] `npm run build` sem erros de TypeScript.
