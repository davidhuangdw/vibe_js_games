import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        abyssal_rush: resolve(__dirname, 'abyssal_rush/index.html'),
        aegis_protocol: resolve(__dirname, 'aegis_protocol/index.html'),
        moto_hero: resolve(__dirname, 'moto_hero/index.html'),
        zenith_shift: resolve(__dirname, 'zenith_shift/index.html')
      }
    }
  }
});
