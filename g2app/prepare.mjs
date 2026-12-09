// Scrive l'indirizzo del server (config.json) nel manifest del widget e nei permessi di rete di app.json.
import fs from 'node:fs';
const { api } = JSON.parse(fs.readFileSync('config.json', 'utf8'));
if (!/^https:\/\/[^/]+$/.test(api) || api.includes('ESPERIA-URL')) { console.error('Metti in config.json l\'indirizzo del gioco su Cloudflare, es. https://esperia.nome.workers.dev'); process.exit(1); }
const url = api + '/api/g2/widget';
const m = JSON.parse(fs.readFileSync('widget-template/manifest.json', 'utf8'));
m.data.endpoint = m.data.request.url = url;
fs.mkdirSync('public/widget', { recursive: true });
fs.writeFileSync('public/widget/manifest.json', JSON.stringify(m, null, 2));
fs.copyFileSync('widget-template/layout.json', 'public/widget/layout.json');
fs.copyFileSync('widget-template/fixture.json', 'public/widget/fixture.json');
const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
app.permissions = [{ name: 'network', desc: "Legge lo stato della tua base dal server del gioco Esperia.", whitelist: [api] }];
fs.writeFileSync('app.json', JSON.stringify(app, null, 2) + '\n');
fs.writeFileSync('src/config.js', `export const API = ${JSON.stringify(api)};\n`);
console.log('Server:', api);
