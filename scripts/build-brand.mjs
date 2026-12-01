import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(rootDir, 'Assets');
const publicDir = path.join(rootDir, 'public');
const brandOutDir = path.join(publicDir, 'brand');

const logoSource = path.join(assetsDir, 'logo.jpg');
const MAX_VIDEO_BYTES = 15 * 1024 * 1024; // 15 MB

function formatKB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function main() {
  if (!fs.existsSync(logoSource)) {
    console.error(`[brand] Arquivo não encontrado: ${logoSource}`);
    process.exit(1);
  }

  fs.mkdirSync(brandOutDir, { recursive: true });

  // 1. Trim da borda preta sólida ao redor do logo neon
  // threshold=24 limpa ruído leve de compressão JPEG no preto sólido
  const trimmedBuffer = await sharp(logoSource)
    .trim({ background: '#000000', threshold: 24 })
    .toBuffer();

  const trimmedMeta = await sharp(trimmedBuffer).metadata();
  console.log(
    `[brand] Logo após trim: ${trimmedMeta.width}x${trimmedMeta.height}px`,
  );

  // logo-full.webp (1200px largura, qualidade 82)
  const fullPath = path.join(brandOutDir, 'logo-full.webp');
  await sharp(trimmedBuffer)
    .resize({ width: 1200, withoutEnlargement: false })
    .webp({ quality: 82 })
    .toFile(fullPath);

  // logo-full@2x.webp (2400px largura, qualidade 80)
  const full2xPath = path.join(brandOutDir, 'logo-full@2x.webp');
  await sharp(trimmedBuffer)
    .resize({ width: 2400, withoutEnlargement: false })
    .webp({ quality: 80 })
    .toFile(full2xPath);

  // logo-header.webp (480px largura)
  const headerPath = path.join(brandOutDir, 'logo-header.webp');
  await sharp(trimmedBuffer)
    .resize({ width: 480 })
    .webp({ quality: 82 })
    .toFile(headerPath);

  // 2. Extração apenas do microfone (região superior central do logo já trimado)
  // Usando o logo trimado garantimos que nunca corte letras de "KARAOKE"
  const trimW = trimmedMeta.width ?? 1463;
  const trimH = trimmedMeta.height ?? 996;

  const cropRegion = {
    left: Math.round(trimW * 0.28),
    top: 0,
    width: Math.round(trimW * 0.44),
    height: Math.round(trimH * 0.45),
  };

  // Trim do próprio microfone e centralização em quadrado com respiro de 16% sobre preto puro
  const micTrimmed = await sharp(trimmedBuffer)
    .extract(cropRegion)
    .trim({ background: '#000000', threshold: 24 })
    .toBuffer();

  const micMeta = await sharp(micTrimmed).metadata();
  const micMax = Math.max(micMeta.width ?? 400, micMeta.height ?? 400);
  const squareSide = Math.round(micMax * 1.28);

  const micSquare = await sharp({
    create: {
      width: squareSide,
      height: squareSide,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 1 },
    },
  })
    .composite([{ input: micTrimmed, gravity: 'center' }])
    .png()
    .toBuffer();

  const icon512Path = path.join(brandOutDir, 'icon-512.png');
  const icon180Path = path.join(brandOutDir, 'icon-180.png');
  const favicon32Path = path.join(brandOutDir, 'favicon-32.png');

  await sharp(micSquare).resize(512, 512).png({ compressionLevel: 9 }).toFile(icon512Path);
  await sharp(micSquare).resize(180, 180).png({ compressionLevel: 9 }).toFile(icon180Path);
  await sharp(micSquare).resize(32, 32).png({ compressionLevel: 9 }).toFile(favicon32Path);

  const outputs = [
    fullPath,
    full2xPath,
    headerPath,
    icon512Path,
    icon180Path,
    favicon32Path,
  ];

  console.log('\n[brand] Arquivos gerados em public/brand/:');
  for (const file of outputs) {
    const stat = fs.statSync(file);
    const meta = await sharp(file).metadata();
    console.log(
      `  - ${path.basename(file).padEnd(20)} ${String(meta.width).padStart(4)}x${String(meta.height).padEnd(4)}  ${formatKB(stat.size)}`,
    );
  }

  const headerSize = fs.statSync(headerPath).size;
  if (headerSize >= 60 * 1024) {
    console.warn(`[brand] AVISO: logo-header.webp passou de 60 KB (${formatKB(headerSize)})!`);
  }

  // 3. Vídeos de abertura em Assets/ -> public/
  const videoCopies = [
    { src: path.join(assetsDir, 'Videod e Loop.mp4'), dest: path.join(publicDir, 'intro.mp4') },
    {
      src: path.join(assetsDir, 'Video de inicio de karaoke.mp4'),
      dest: path.join(publicDir, 'intro-start.mp4'),
    },
  ];

  for (const { src, dest } of videoCopies) {
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
      const size = fs.statSync(dest).size;
      console.log(`[brand] Vídeo copiado: ${path.basename(dest)} (${formatMB(size)})`);
      if (size > MAX_VIDEO_BYTES) {
        console.warn(
          `[brand] AVISO: ${path.basename(dest)} tem ${formatMB(size)} (> 15 MB). Recomenda-se re-encodar em 720p/1080p CRF 26 para não engasgar em notebook de escola.`,
        );
      }
    }
  }

  // Checa também se já existe public/intro.mp4 colocado manualmente
  const manualIntro = path.join(publicDir, 'intro.mp4');
  if (fs.existsSync(manualIntro)) {
    const size = fs.statSync(manualIntro).size;
    if (size > MAX_VIDEO_BYTES) {
      console.warn(
        `[brand] AVISO: public/intro.mp4 tem ${formatMB(size)} (> 15 MB). Considere comprimir o vídeo.`,
      );
    }
  }
}

main().catch((err) => {
  console.error('[brand] Erro ao gerar assets:', err);
  process.exit(1);
});
