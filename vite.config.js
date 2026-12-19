import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relativne putanje, da build radi i kad ga Electron učita sa diska
  // Stalan port: browser pamti rekorde posebno za svaku adresu.
  server: { port: 5280, strictPort: true },
  preview: { port: 5281, strictPort: true },
});
