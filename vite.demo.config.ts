import { copyFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const rootDir = import.meta.dirname;
const outDir = resolve(rootDir, "dist-demo");
const fromRoot = (path: string) => resolve(rootDir, path);

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' blob: 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const COPY_CHANGES: readonly { file: string; from: RegExp; to: string }[] = [
  {
    file: "src/web/components/Masthead.tsx",
    from: /No Azure key is set, so the scores are samples[^<]+score your own voice\./,
    to: "This demo has no speech engine, so the scores are samples and do not measure your voice. Your readings and the ledger stay in this browser.",
  },
  {
    file: "src/web/views/StudioView.tsx",
    from: /Sample scores\. Add an Azure key to score your own voice\./,
    to: "Sample scores. This demo does not measure your voice.",
  },
];

function replaceOnce(source: string, from: RegExp | string, to: string): string {
  const result = source.replace(from, to);
  if (result === source) throw new Error(`Texte introuvable pour la démo : ${from}`);
  return result;
}

function demoPage(): Plugin {
  return {
    name: "paragraffe-demo-page",
    transformIndexHtml: {
      order: "pre",
      handler: (html, { server }) => {
        const page = replaceOnce(html, 'src="/main.tsx"', 'src="../../demo/main.ts"');
        if (server) return page;
        const charset = '<meta charset="UTF-8" />';
        const policy = `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`;
        return replaceOnce(page, charset, `${charset}\n    ${policy}`);
      },
    },
  };
}

function demoCopy(): Plugin {
  const changes = COPY_CHANGES.map((change) => ({
    ...change,
    file: fromRoot(change.file).replaceAll("\\", "/"),
  }));
  return {
    name: "paragraffe-demo-copy",
    enforce: "pre",
    transform(code, id) {
      const change = changes.find(({ file }) => file === id);
      return change ? { code: replaceOnce(code, change.from, change.to), map: null } : undefined;
    },
  };
}

function staticHosting(): Plugin {
  return {
    name: "paragraffe-demo-hosting",
    apply: "build",
    async generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "licenses/cmudict.txt",
        source: await readFile(fromRoot("src/server/speech/data/cmudict-LICENSE.txt")),
      });
    },
    async closeBundle(error) {
      if (!error) await copyFile(resolve(outDir, "index.html"), resolve(outDir, "404.html"));
    },
  };
}

export default defineConfig({
  root: fromRoot("src/web"),
  base: process.env.DEMO_BASE ?? "/",
  plugins: [demoPage(), demoCopy(), staticHosting(), react(), tailwindcss()],
  define: { "import.meta.dir": JSON.stringify("/") },
  resolve: {
    alias: {
      "bun:sqlite": fromRoot("demo/kit/sqlite.ts"),
      "node:fs": fromRoot("demo/stubs/node-fs.ts"),
      "node:path": fromRoot("demo/stubs/node-path.ts"),
      "node:crypto": fromRoot("demo/stubs/node-crypto.ts"),
    },
  },
  build: {
    outDir,
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      transform: { inject: { "Bun.hash": [fromRoot("demo/stubs/bun-hash.ts"), "hash"] } },
    },
  },
});
