import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [
    vue({
      // <xstream-player> is a custom element, not a Vue component.
      template: { compilerOptions: { isCustomElement: (tag) => tag === 'xstream-player' } },
    }),
  ],
});
