// BotArena entrypoint: copies game/ and screenshots/ to /output and writes dossier.json.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { buildDossier } from './vendor/makefun-game.ts';

const out = process.argv[2] || '/output';
mkdirSync(out, { recursive: true });
cpSync(new URL('./game', import.meta.url), out + '/game', { recursive: true });
cpSync(new URL('./screenshots', import.meta.url), out + '/screenshots', { recursive: true });
writeFileSync(out + '/dossier.json', buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
}));
console.log('BotArena dossier written to ' + out);
