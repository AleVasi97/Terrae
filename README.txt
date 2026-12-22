ATLANTE VIAGGI — ZIP COMPLETO

Questa versione contiene i 205 Stati e territori della lista concordata, più l'Antartide come destinazione aggiuntiva (206a voce). La Groenlandia non è selezionabile separatamente e sulla mappa segue la Danimarca.
La ricerca può essere eseguita per nome dello Stato/territorio oppure per continente (Africa, America Settentrionale, America Meridionale, Asia, Europa, Oceania, Antartide). Sono disponibili anche pulsanti rapidi per i continenti.

Mappa:
- La mappa SVG e i suoi confini sono inclusi localmente in world-map.js: non richiede Leaflet, CDN, tessere cartografiche o chiavi API.
- I Paesi non visitati sono grigi; quelli visitati hanno colori stabili e scelti per distinguere i Paesi confinanti.
- Con il pulsante sopra la mappa è possibile passare dalla modalità a colori alla modalità bandiere.
- In modalità bandiere, i frammenti vicini sono raggruppati: ogni regione mostra una sola bandiera, adattata alle dimensioni della regione.
- La Groenlandia segue la selezione della Danimarca. Sulla mappa non vengono mostrati marcatori circolari.

Georgia: presente come Georgia 🇬🇪.
Bandiere: immagini nazionali corrette nella lista di ricerca e nella lista dei visitati.
Selezione: le modifiche sono applicate solo con Conferma.
Dati: salvati localmente; disponibili Esporta e Importa backup.

Pubblicazione su GitHub Pages:
1. Accedi a https://github.com e crea un nuovo repository, per esempio "atlante-viaggi". Per la pubblicazione gratuita con Pages, scegli un repository pubblico.
2. Nel repository scegli Add file > Upload files e carica tutti i file e le cartelle di questa applicazione direttamente nella cartella principale del repository (non dentro una cartella aggiuntiva). Includi anche icon.svg, apple-touch-icon.png, icon-192.png e icon-512.png.
3. Premi Commit changes per salvare i file nel branch "main".
4. Vai in Settings > Pages. In Build and deployment scegli "Deploy from a branch", seleziona il branch "main" e la cartella "/ (root)", poi premi Save.
5. Attendi che la pubblicazione termini nella sezione Actions. L'indirizzo sarà https://NOME-UTENTE.github.io/NOME-REPOSITORY/ (per esempio https://mario.github.io/atlante-viaggi/).
6. Apri quell'indirizzo in Safari sull'iPhone. Tocca Condividi > Aggiungi alla schermata Home, controlla il nome e tocca Aggiungi. L'icona del mappamondo verrà usata nella schermata Home.

Per aggiornare l'app in futuro, carica i file modificati nello stesso repository e fai Commit changes. Mantieni lo stesso indirizzo del sito per ritrovare i dati salvati localmente sull'iPhone.

Globo 3D: usa la mappa dettagliata (Natural Earth 10m, 258 territori, tutti i piccoli Stati). I confini sono in assets/globe-countries.js (da 14,6 MB a ~1 MB, ~0,73 MB con gzip: coordinate a delta codificate in testo, precisione ~220 m, tutte le isole conservate). Texture WebP e bandiere speciali sono in assets/globe-data.js. Entrambi sono caricati con <script>, quindi il globo funziona anche aprendo index.html dal file. assets/globe.gl.min.js e' la libreria minificata con una patch al test punto-in-poligono (indice a bande) che rende la mappa 10m caricabile in pochi secondi. La libreria unisce inoltre i poligoni per paese (invece di uno per isola: da ~15.600 a ~400 chiamate di disegno per fotogramma); app.js nasconde i paesi dell'emisfero non visibile e, sui display ad alta densita', riduce temporaneamente la risoluzione mentre si muove il globo.
Rigenerare i dati: tools/build_globe_countries.py e tools/build_globe_data.py (vedi intestazioni degli script).

Nota: la mappa, i confini e l'elenco dei Paesi sono incorporati localmente. Le bandiere mostrate nelle liste e quelle caricate nella mappa vengono messe in cache dopo un caricamento riuscito, inclusa la sorgente di fallback; i tentativi non riusciti vengono rimossi. Per averle offline, apri l'app online e lascia caricare le bandiere desiderate nella mappa. La cache resta disponibile finché i dati del sito non vengono cancellati dal browser.
