// Esperia per Even G2: pagina sul telefono per il codice + schermata negli occhiali con lo stato della base.
import { waitForEvenAppBridge, TextContainerProperty, CreateStartUpPageContainer, TextContainerUpgrade, OsEventTypeList } from '@evenrealities/even_hub_sdk';
import { API } from './config.js';

const $ = id => document.getElementById(id);
const KEY = 'esperiaCode';
const valid = c => /^[A-Z2-9]{6}$/.test(c);
let bridge = null, code = '', shown = false;

async function fetchStatus() {
  if (!valid(code)) return null;
  try { const r = await fetch(`${API}/api/g2/widget?code=${code}`, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; }
}

async function refresh() {
  const d = await fetchStatus();
  const txt = d ? d.exp : (valid(code) ? 'ESPERIA\nNessun collegamento al server.' : 'ESPERIA\nInserisci il codice sul telefono.');
  $('prev').textContent = txt;
  if (!bridge) return;
  if (!shown) {
    const main = new TextContainerProperty({ xPosition: 0, yPosition: 0, width: 576, height: 288, borderWidth: 0, borderColor: 5, paddingLength: 8, containerID: 1, containerName: 'main', content: txt.slice(0, 900), isEventCapture: 1 });
    shown = (await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({ containerTotalNum: 1, textObject: [main] }))) === 0;
  } else {
    bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, containerName: 'main', content: txt.slice(0, 900) }));
  }
}

function evType(e) { if (!e) return null; return e.eventType ?? OsEventTypeList.CLICK_EVENT; }

$('code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('save').addEventListener('click', async () => {
  const c = $('code').value.trim().toUpperCase();
  if (!valid(c)) { $('msg').textContent = 'Il codice è di 6 caratteri, lettere e numeri.'; return; }
  code = c;
  const ok = bridge ? await bridge.setLocalStorage(KEY, c) : (localStorage.setItem(KEY, c), true);
  $('msg').textContent = ok ? 'Codice salvato. Il widget si aggiorna entro un minuto.' : 'Non sono riuscito a salvare il codice: riprova.';
  refresh();
});

(async () => {
  try { bridge = await Promise.race([waitForEvenAppBridge(), new Promise((_, no) => setTimeout(() => no(new Error('no bridge')), 4000))]); } catch { bridge = null; }
  code = (bridge ? await bridge.getLocalStorage(KEY) : localStorage.getItem(KEY)) || '';
  $('code').value = code;
  await refresh();
  setInterval(refresh, 60000);
  if (bridge) {
    const off = bridge.onEvenHubEvent(ev => {
      const a = evType(ev.sysEvent), b = evType(ev.textEvent);
      if (a === OsEventTypeList.DOUBLE_CLICK_EVENT || b === OsEventTypeList.DOUBLE_CLICK_EVENT) { bridge.shutDownPageContainer(1); return; }
      if (a === OsEventTypeList.CLICK_EVENT || b === OsEventTypeList.CLICK_EVENT) { refresh(); return; }
      if (a === OsEventTypeList.SYSTEM_EXIT_EVENT || a === OsEventTypeList.ABNORMAL_EXIT_EVENT) off();
    });
  }
})();
