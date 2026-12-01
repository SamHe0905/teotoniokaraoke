# Karaokê do Teotônio

Web app estático de karaokê feito para a **Confra 2026** (TV ou projetor vistos a 4–6 metros), usando o player oficial embutido do YouTube e pontuação divertida por análise de microfone direto no navegador.

Sem backend, sem login e com persistência local em `localStorage` (um `F5` no meio da festa não zera a fila nem o ranking).

---

## Como rodar localmente

Requisitos: **Node.js 18+**.

```bash
npm install
cp .env.example .env
npm run dev
```

Para regerar os assets otimizados de marca (`public/brand/` e vídeos de abertura em `public/`) a partir dos originais em `Assets/`:

```bash
npm run brand
```

Para testar o build de produção:

```bash
npm run build
npm run preview
```

> **Sem chave da API do YouTube?** O app funciona normalmente usando o **Catálogo Local** (pré-validado com ~40 músicas embutíveis) e **Colar Link / ID do YouTube**.

---

## Como publicar na Vercel

O projeto já está configurado para deploy estático na Vercel ([`vercel.json`](./vercel.json)).

1. Suba esta pasta para um repositório no GitHub, GitLab ou Bitbucket (ou use a CLI da Vercel).
2. Na [Vercel](https://vercel.com), clique em **Add New → Project** e importe o repositório.
3. Confirme as configurações (detectadas automaticamente):
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Em **Environment Variables**, adicione (opcional, para habilitar a busca):
   - Nome: `VITE_YT_API_KEY`
   - Valor: sua chave da YouTube Data API v3
5. Clique em **Deploy**.

> **Por que Vercel é ótimo para este app?** A Vercel entrega HTTPS automaticamente, que é obrigatório nos navegadores para liberar a permissão de microfone (`getUserMedia`).

Também é possível publicar direto pelo terminal com a CLI da Vercel:

```bash
npx vercel --prod
```

---

## Como obter e restringir a chave da YouTube Data API v3

1. Acesse o [Google Cloud Console](https://console.cloud.google.com/) e crie um projeto (ex: `confra-karaoke`).
2. Vá em **APIs e Serviços → Biblioteca**, procure por **YouTube Data API v3** e clique em **Ativar**.
3. Vá em **APIs e Serviços → Credenciais → Criar credenciais → Chave de API**.
4. Clique na chave criada e configure **Restrições de aplicativo → Websites (referrers HTTP)** adicionando:
   - `https://SEU-PROJETO.vercel.app/*`
   - `http://localhost:5173/*` (para testes locais)
5. Em **Restrições de API**, selecione **Restringir chave** e marque apenas **YouTube Data API v3**.
6. Salve e cole a chave em `VITE_YT_API_KEY` (no `.env` local e nas Environment Variables da Vercel).

**Sobre a cota grátis:** o YouTube libera 10.000 unidades/dia (~100 buscas). O app salva automaticamente os resultados de busca em cache no `localStorage` por 24h e, caso a cota acabe ou a internet oscile, o catálogo local e o campo de colar link continuam funcionando sem interrupção.

---

## Como montar o som da festa

Por limitações do player oficial do YouTube, o áudio do vídeo não pode ser mixado com o microfone dentro do navegador. A montagem recomendada é:

1. **Notebook → TV / Projetor (HDMI):** leva imagem em 1080p e o áudio do karaokê (ou envie a saída de fone do notebook para a caixa de som da sala).
2. **Microfone → Caixa de som da sala (mesa/mixer ou entrada P10 da caixa):** para o pessoal ouvir a voz ao vivo sem atraso.
3. **Microfone para o navegador (pontuação):** pode ser o microfone do próprio notebook voltado para quem canta, ou um **microfone USB / headset / direcional** ligado ao notebook.
   - **Dica:** um **headset ou microfone direcional** próximo à boca dá uma nota bem mais fiel, pois reduz o vazamento da caixa de som.
   - Se o som estiver em caixa aberta, mantenha o botão no topo em **`Som: Caixa aberta`** (modo *leniente*, padrão), que usa limiares mais rígidos e calibra o ruído ambiente nos 3 primeiros segundos com a música já tocando.
4. **Sem microfone?** Se o navegador negar o microfone ou não houver microfone conectado, todas as músicas tocam normalmente e entram no histórico marcadas como *"Sem microfone"*.

---

## Atalhos de teclado

| Tecla | Ação |
|---|---|
| `Espaço` | Play / Pause no Palco |
| `N` | Próxima música da fila |
| `F` | Entrar / sair do modo Tela Cheia |
| `Esc` | Sair da Tela Cheia |
| `R` | Abrir / fechar o Ranking |

---

## Como funciona a pontuação (nota honesta)

> *A nota avalia presença, estabilidade e energia da voz — não compara com a melodia original. É para diversão.*

O app não tem acesso à faixa de áudio do YouTube nem à melodia oficial da música; por isso ele **não mede se você acertou as notas exatas da música original**. Em vez disso, analisa o microfone localmente no navegador (via Web Audio API + autocorrelação NSDF em 70–1100 Hz) e combina cinco métricas:

- **Presença (30%):** quanto você cantou nos 85% centrais da música.
- **Estabilidade (25%):** notas sustentadas com firmeza (dentro de ±50 cents por ≥ 150 ms).
- **Alcance (20%):** variação melódica real em semitons.
- **Constância (15%):** regularidade da voz ao longo de toda a música.
- **Energia (10%):** entrega e variação dinâmica do volume.

A curva é propositalmente generosa (típico entre 70 e 96) para manter o clima animado na festa, com teto de 70 caso alguém tente burlar segurando um grito ou nota única constante.
