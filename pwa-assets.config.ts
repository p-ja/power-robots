import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Icons for the PWA, generated from public/icon.svg by `npm run icons`; the PNGs are committed.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    // The icon already has a full-bleed background; no extra padding or white behind it.
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: '#8fd3ff' } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#8fd3ff' } },
  },
  images: ['public/icon.svg'],
});
