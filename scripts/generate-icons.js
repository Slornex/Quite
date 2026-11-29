import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

function createIco(pngBuffers, sizes) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirSize = count * 16;
  const dir = Buffer.alloc(dirSize);
  let offset = 6 + dirSize;

  for (let i = 0; i < count; i++) {
    const size = sizes[i] >= 256 ? 0 : sizes[i];
    const buf = pngBuffers[i];
    const entryOffset = i * 16;
    dir.writeUInt8(size, entryOffset);
    dir.writeUInt8(size, entryOffset + 1);
    dir.writeUInt8(0, entryOffset + 2); // color palette
    dir.writeUInt8(0, entryOffset + 3); // reserved
    dir.writeUInt16LE(1, entryOffset + 4); // color planes
    dir.writeUInt16LE(32, entryOffset + 6); // bits per pixel
    dir.writeUInt32LE(buf.length, entryOffset + 8);
    dir.writeUInt32LE(offset, entryOffset + 12);
    offset += buf.length;
  }

  return Buffer.concat([header, dir, ...pngBuffers]);
}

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
  const icoBuffer = createIco(pngBuffers, sizes);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuffer);

  console.log('Successfully generated build/icon.png and build/icon.ico');
}

generateIcons().catch(err => {
  console.error(err);
  process.exit(1);
});
