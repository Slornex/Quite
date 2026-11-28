import sharp from 'sharp';
import toIco from 'to-ico';
import fs from 'fs';
import path from 'path';

async function generateIcons() {
  const svgPath = path.resolve('public/logo.svg');
  const buildDir = path.resolve('build');

  if (!fs.existsSync(buildDir)) {
    fs.mkdirSync(buildDir, { recursive: true });
  }

  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const pngBuffers = [];

  for (const size of sizes) {
    const buf = await sharp(svgPath, { density: 300 })
      .resize(size, size)
      .png()
      .toBuffer();
    pngBuffers.push(buf);
  }

  // 256x256 PNG for high-res logo
  await sharp(svgPath, { density: 300 })
    .resize(256, 256)
    .png()
    .toFile(path.join(buildDir, 'icon.png'));

  // Multi-resolution Windows .ico
  const icoBuffer = await toIco(pngBuffers);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuffer);

  console.log('Successfully generated build/icon.png and build/icon.ico');
}

generateIcons().catch(err => {
  console.error(err);
  process.exit(1);
});
