import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import renderer from 'vite-plugin-electron-renderer';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { version: appVersion } = require('./package.json') as { version: string };

/**
 * vite-plugin-electron injects `platform: "node"` (a Rolldown-only option)
 * into the electron sub-builds. On rollup-based Vite it is forwarded into
 * `build.rollupOptions`, where Vite warns "Unknown input options: platform".
 * The key is meaningless to Rollup, so strip it during config resolution.
 */
function stripRolldownPlatform(): Plugin {
  return {
    name: 'quite-strip-rolldown-platform',
    config(config) {
      const rollupOptions = (config.build as { rollupOptions?: Record<string, unknown> })
        ?.rollupOptions;
      if (rollupOptions && 'platform' in rollupOptions) {
        delete rollupOptions.platform;
      }
    },
  };
}

/**
 * Dev-only same-origin proxy for AI endpoints. Browser previews are subject to
 * CORS, and local OpenAI-compatible servers commonly reject the preflight, so
 * the dev server forwards requests from Node instead. Electron uses its own
 * main-process proxy and never hits this route.
 */
function localAiProxy(): Plugin {
  return {
    name: 'quite-local-ai-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__quite_proxy', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }

        try {
          let raw = '';
          for await (const chunk of req) raw += chunk;

          const { url, headers, body } = JSON.parse(raw) as {
            url: string;
            headers: Record<string, string>;
            body: string;
          };

          const upstream = await fetch(url, { method: 'POST', headers, body });
          res.statusCode = upstream.status;
          res.setHeader(
            'Content-Type',
            upstream.headers.get('content-type') || 'application/json'
          );
          res.setHeader('Cache-Control', 'no-cache');

          if (!upstream.body) {
            res.end(await upstream.text());
            return;
          }

          const reader = upstream.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(Buffer.from(value));
          }
          res.end();
        } catch (err: any) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err?.message || 'Proxy request failed' }));
        }
      });
    },
  };
}

/**
 * Content-Security-Policy for the packaged renderer. Injected only at build
 * time: `vite dev` needs inline refresh scripts and ws:// HMR, which a strict
 * script-src 'self' policy would break.
 */
const PROD_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // AI endpoints are user-configured and may be http:// on localhost/LAN.
  "connect-src 'self' http: https: ws: wss:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
].join('; ');

function prodCsp(): Plugin {
  return {
    name: 'quite-prod-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        `    <meta http-equiv="Content-Security-Policy" content="${PROD_CSP}" />\n  </head>`
      );
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    prodCsp(),
    electron([
      {
        entry: 'electron/main.ts',
        vite: {
          plugins: [stripRolldownPlatform()],
          build: {
            outDir: 'dist-electron',
          },
        },
      },
      {
        entry: 'electron/preload.ts',
        onstart(options) {
          options.reload();
        },
        vite: {
          plugins: [stripRolldownPlatform()],
          build: {
            outDir: 'dist-electron',
            // Sandboxed preload scripts cannot use ES modules, so emit CJS
            // with a .cjs extension (package.json has "type": "module").
            lib: {
              entry: 'electron/preload.ts',
              formats: ['cjs'],
              fileName: () => 'preload.cjs',
            },
          },
        },
      },
    ]),
    renderer(),
    localAiProxy(),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
});
