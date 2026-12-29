// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://mcp-tool-shop-org.github.io',
  base: '/vocal-synth-engine',
  integrations: [
    starlight({
      title: 'Vocal Synth Engine',
      description: 'Vocal Synth Engine handbook',
      head: [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content:
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'self';",
          },
        },
      ],
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/mcp-tool-shop-org/vocal-synth-engine',
        },
      ],
      expressiveCode: {
        styleOverrides: {
          borderRadius: '8px',
          borderColor: '#2d333b',
          codeBackground: '#1e2328',
        },
      },
      sidebar: [
        {
          label: 'Interactive Vowel Instrument',
          link: '/#vowel-instrument',
        },
        {
          label: 'Handbook',
          items: [{ autogenerate: { directory: 'handbook' } }],
        },
      ],
      customCss: ['./src/styles/starlight-custom.css'],
      disable404Route: true,
    }),
  ],
  vite: { plugins: [tailwindcss()] },
});
