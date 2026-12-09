# Esperia per Even Realities G2

App per gli occhiali Even G2: mostra lo stato della base (acqua, cibo, ossigeno, salute, morale, cose da raccogliere) come **widget della Dashboard** e, aperta, a tutto schermo negli occhiali.

## Come funziona
1. Il gioco, aperto dal sito su Cloudflare, manda ogni 3 minuti un'istantanea a `/api/g2/push` (vedi `../worker.js`), con un codice di 6 caratteri.
2. Il telefono chiede ogni minuto `/api/g2/widget?code=…`; il server stima i valori attuali anche a gioco chiuso.

## Preparare il pacchetto
1. Metti in `config.json` l'indirizzo del gioco su Cloudflare, per esempio `https://esperia.nome.workers.dev`.
2. `npm install` e poi `npm run pack`: crea `esperia.ehpk`.
3. Caricalo su [Even Hub](https://hub.evenrealities.com) (Developer portal → nuova app, icona `icon.png`), mettilo in beta e installalo dall'app Even Realities: **Me → Beta tester → Install**.
4. Nel gioco: **Menu → Impostazioni → Occhiali Even G2 → Collega gli occhiali**, poi scrivi il codice nell'app Esperia sul telefono.
5. Aggiungi il widget **Esperia** alla Dashboard degli occhiali.

Richiede l'app Even Realities 2.5.0 o successiva.
