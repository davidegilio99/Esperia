# Esperia — Sopravvivenza su Marte

Gioco gestionale di sopravvivenza in italiano, ispirato a *The Martian*. Un solo astronauta, una nave spezzata in due su Marte e la scienza vera spiegata semplice: sigillare la cabina, togliere la CO₂, recuperare acqua, energia e cibo, fino al razzo per tornare a casa.

- Vista isometrica in 3D (Three.js) con relitto, rottami da recuperare e astronauta animato.
- Il tempo scorre anche a gioco chiuso (1 sol ≈ 2 ore reali); mentre sei via l'astronauta è in modalità sicura.
- Funziona da browser, anche su telefono, e si può installare come app (PWA).

## Avviarlo in locale

Serve solo un server statico (i moduli JavaScript non partono da `file://`):

```bash
python3 -m http.server 8080
# poi apri http://localhost:8080
```

## Pubblicarlo su Cloudflare

È un sito statico: nessuna compilazione.

1. Metti questa cartella in un repository GitHub.
2. Su Cloudflare: **Workers & Pages → Create → Import a repository** (o *Connect to Git*), scegli il repository.
3. Impostazioni: *Build command* vuoto; *Deploy command* `npx wrangler deploy` (è già il valore predefinito).
   Il file `wrangler.jsonc` dice a Cloudflare di pubblicare la cartella così com'è.
4. **Deploy**. Ogni push su `main` ripubblica il sito.

Se invece usi il vecchio flusso **Pages**: *Framework preset* **None**, *Build command* vuoto, *Build output directory* `/`.

In alternativa, da terminale: `npx wrangler deploy`.

Il file `_headers` imposta la cache per modelli, texture e librerie.

## Prototipo e occhiali

- La versione guidata (ex `/prototipo/`) ora è il gioco principale; il vecchio indirizzo `/prototipo/` reindirizza alla home.
- `worker.js` serve i file e una piccola API per gli occhiali Even Realities G2 (dati in Cloudflare KV, binding `G2`). L'app per gli occhiali è in `g2app/`.

## Gestione della base

- **Rottami → componenti**: oltre a metallo ed elettronica, i rottami danno tubi, LED, filtri e imbottitura; il riciclo dà compost.
- **Serra**: umidità (va annaffiata, 0,5 L) e fertilità (cala a ogni raccolto; si ripristina con compost o lavando la regolite).
- **Macchine dell'acqua e dell'ossigeno**: si usurano e rendono meno; la manutenzione le riporta al 100%.
- **Migliorie** con i componenti: irrigazione a goccia, luci LED, letti nuovi, filtri/elettrodi, serbatoi più grandi, spazzole per i pannelli.
- **Zona riposo**: le forze dell'astronauta calano lavorando; dorme in cabina (di notte da solo). Cuccetta, luce calda e pannelli fonoassorbenti migliorano sonno e morale.
- **Imprevisti** ogni 3-7 minuti: perdite, elettrodi bruciati, polvere, crepe nella cupola, corto circuiti, ventole inceppate. Si riparano con un tocco sull'icona 🔧.
- **Autonomia**: dorme se stanco, ripara, annaffia, raccoglie, concima, fa manutenzione e di giorno va a recuperare rottami.

## Salvataggi

La partita è salvata nel browser (`localStorage`). Quando il gioco è aperto come artifact su claude.ai, il salvataggio si sincronizza anche con l'account Claude; sul sito pubblicato questa funzione non c'è e il salvataggio resta sul dispositivo.

## Struttura

- `index.html` — simulazione, interfaccia, salvataggi
- `js/view3d.js` — scena 3D, relitto, astronauta, effetti
- `js/music.js` — musica generativa
- `models/` — modelli glTF codificati in base64 (`.b64.txt`)
- `tex/`, `sprites/`, `icons/` — texture e immagini
- `vendor/` — Three.js r170 e decoder Draco

## Crediti

Vedi [CREDITS.md](CREDITS.md). Il modello dell'astronauta è sotto licenza CC-BY 4.0: se pubblichi il gioco, lascia visibile l'attribuzione (è già nella schermata iniziale).
