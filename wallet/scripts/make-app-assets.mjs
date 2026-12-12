// Renders the Android launcher/splash source images from the same artwork the
// PWA icons use (public/icons/icon-source.svg), so the app icon can't drift
// away from the web one. Run via `node scripts/make-app-assets.mjs`, then
// `npx capacitor-assets generate --android` turns these into every density.
import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const OUT = 'assets'
const GRADIENT = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6366F1"/>
      <stop offset="1" stop-color="#22D3EE"/>
    </linearGradient>
  </defs>`

// The three chart bars from the source artwork, in its 512-unit coordinates.
const BARS = `
  <rect x="111" y="240" width="70" height="110" rx="16" fill="#FFFFFF"/>
  <rect x="221" y="170" width="70" height="180" rx="16" fill="#FFFFFF"/>
  <rect x="331" y="90" width="70" height="260" rx="16" fill="#FFFFFF" fill-opacity="0.92"/>`

const fullIcon = (size, radius) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  ${GRADIENT}
  <rect width="512" height="512" rx="${radius}" fill="url(#bg)"/>
  ${BARS}
</svg>`

// Adaptive icons get a full-bleed background plus a foreground inset into the
// safe zone — Android masks the outer ~28%, which would clip the bars.
const adaptiveBackground = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${GRADIENT}
  <rect width="1024" height="1024" fill="url(#bg)"/>
</svg>`

const SCALE = 1.976
const adaptiveForeground = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <g transform="translate(6.1, 77.3) scale(${SCALE})">${BARS}</g>
</svg>`

const splash = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${GRADIENT}
  <rect width="${size}" height="${size}" fill="#0b0f19"/>
  <g transform="translate(${(size - 600) / 2}, ${(size - 600) / 2}) scale(${600 / 512})">
    <rect width="512" height="512" rx="96" fill="url(#bg)"/>
    ${BARS}
  </g>
</svg>`

const renders = [
  ['icon.png', fullIcon(1024, 192)],
  ['icon-background.png', adaptiveBackground],
  ['icon-foreground.png', adaptiveForeground],
  ['splash.png', splash(2732)],
  ['splash-dark.png', splash(2732)],
]

await mkdir(OUT, { recursive: true })

for (const [name, svg] of renders) {
  const png = await sharp(Buffer.from(svg)).png().toBuffer()
  await writeFile(`${OUT}/${name}`, png)
  const { width, height } = await sharp(png).metadata()
  console.log(`${name}  ${width}x${height}`)
}
