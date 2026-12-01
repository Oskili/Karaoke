import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const assetsDir = path.join(distDir, 'assets');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(assetsDir, { recursive: true });

// 1. Compile Tailwind CSS
const cssInputPath = path.join(rootDir, 'src', 'index.css');
const cssInput = fs.readFileSync(cssInputPath, 'utf-8');
const cssResult = await postcss([
  tailwindcss(path.join(rootDir, 'tailwind.config.js')),
  autoprefixer(),
]).process(cssInput, {
  from: cssInputPath,
  to: path.join(assetsDir, 'index.css'),
});
fs.writeFileSync(path.join(assetsDir, 'index.css'), cssResult.css, 'utf-8');

// 2. Bundle React/TS renderer with esbuild
await esbuild.build({
  entryPoints: [path.join(rootDir, 'src', 'main.tsx')],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'esm',
  target: ['chrome130', 'es2022'],
  jsx: 'automatic',
  outfile: path.join(assetsDir, 'index.js'),
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [
    {
      name: 'ignore-css-imports',
      setup(build) {
        build.onResolve({ filter: /\.css$/ }, (args) => ({
          path: args.path,
          namespace: 'ignore-css',
        }));
        build.onLoad({ filter: /.*/, namespace: 'ignore-css' }, () => ({
          contents: '',
          loader: 'js',
        }));
      },
    },
  ],
});

// 3. Emit dist/index.html
const html = `<!doctype html>
<html lang="es" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AuraSing — Karaoke</title>
    <link rel="stylesheet" href="./assets/index.css" />
  </head>
  <body class="bg-[#09090d] text-white antialiased overflow-hidden select-none">
    <div id="root"></div>
    <script type="module" src="./assets/index.js"></script>
  </body>
</html>
`;
fs.writeFileSync(path.join(distDir, 'index.html'), html, 'utf-8');

console.log('[build-renderer] Compilación completada en dist/');
