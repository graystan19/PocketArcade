import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      // Copies static assets, games.json, and games/ into dist/ so both
      // direct GitHub Pages hosting and Vite dist/ builds resolve cleanly.
      {
        name: 'copy-static-arcade-files',
        apply: 'build',
        closeBundle(error) {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const gamesDir = path.resolve(__dirname, 'games');
          const distGamesDir = path.resolve(distDir, 'games');
          if (fs.existsSync(distDir) && fs.existsSync(gamesDir)) {
            fs.cpSync(gamesDir, distGamesDir, { recursive: true, force: true });
          }
          const gamesJson = path.resolve(__dirname, 'games.json');
          const distGamesJson = path.resolve(distDir, 'games.json');
          if (fs.existsSync(distDir) && fs.existsSync(gamesJson)) {
            fs.copyFileSync(gamesJson, distGamesJson);
          }
          const nojekyll = path.resolve(__dirname, '.nojekyll');
          const distNojekyll = path.resolve(distDir, '.nojekyll');
          if (fs.existsSync(distDir) && fs.existsSync(nojekyll)) {
            fs.copyFileSync(nojekyll, distNojekyll);
          }
          const firebaseConfig = path.resolve(__dirname, 'firebase-applet-config.json');
          const distFirebaseConfig = path.resolve(distDir, 'firebase-applet-config.json');
          if (fs.existsSync(distDir) && fs.existsSync(firebaseConfig)) {
            fs.copyFileSync(firebaseConfig, distFirebaseConfig);
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
