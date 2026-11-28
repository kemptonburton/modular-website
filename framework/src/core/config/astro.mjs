import {defineConfig, mergeConfig} from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import {markdownConfig} from '../content/markdownConfig.mjs';
import {watchAreaCategories} from '../content/watchAreaCategories.mjs';

/** Shared Astro setup; a site can supply ordinary Astro/Vite overrides. */
export function createWebsiteConfig(overrides = {}) {
  return defineConfig(mergeConfig({
    integrations: [react(), mdx()],
    markdown: markdownConfig,
    vite: {
      plugins: [tailwindcss(), watchAreaCategories(), {
        name: 'isolate-dependency-cache-by-mode',
        config(_config, {command, mode}) {
          return {cacheDir: `node_modules/.vite/${command}-${mode}`};
        },
      }],
      optimizeDeps: {include: ['react', 'react-dom/client', '@radix-ui/react-dialog', '@radix-ui/react-slot', 'class-variance-authority', 'lucide-react', 'clsx', 'tailwind-merge']},
      resolve: {dedupe: ['react', 'react-dom']},
      server: {allowedHosts: ['.loca.lt']},
    },
  }, overrides));
}
