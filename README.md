# FlyBye

Widget da scrivania, trascinabile, per seguire un volo:
scrivi il codice (es. `AZ610`, `FR1234`, `U2 3842`) e vedi

- aeroporto di **partenza** e di **arrivo**
- **orario di partenza** e **di arrivo** così come li dà la fonte, senza ricalcoli (nel fuso orario del tuo PC, con sotto in blu l'ora locale dell'aeroporto e l'orario previsto se c'è ritardo)
- **durata** del volo e, quando è in aria, quanto manca
- una **notifica sul desktop** se il volo accumula ritardo (dai 15 minuti in su, poi ogni 15 minuti in più) o viene cancellato
- una **mappa** con la rotta e, appena l'aereo decolla, con la posizione in tempo reale, la traccia percorsa, quota e velocità

Interfaccia in stile Apple "Liquid Glass" (pannello pieno e ben leggibile, angoli arrotondati), con tema chiaro/scuro automatico. L'interfaccia è in italiano o in inglese secondo la lingua del sistema, e i nomi delle città sono nella lingua del posto (Roma, München, Lisboa).

| Chiaro | Scuro |
| --- | --- |
| ![chiaro](docs/screenshot-light.jpg) | ![scuro](docs/screenshot-dark.jpg) |

## Installazione (Linux)

Due pacchetti, entrambi per Linux x86_64:

- **`.deb`** (Ubuntu, Debian, Mint, Pop!_OS): `sudo apt install ./FlyBye-0.1.13-amd64.deb`, poi cerca *FlyBye* tra le applicazioni.
- **`.AppImage`** (qualsiasi distribuzione): `chmod +x FlyBye-0.1.13-x86_64.AppImage && ./FlyBye-0.1.13-x86_64.AppImage --no-sandbox`

I pacchetti si scaricano dalla pagina *Releases* del repository, oppure dagli artifact dell'azione
*Build Linux* su GitHub, oppure si compilano da soli con `npm run dist` (finiscono in `dist/`).

## Avvio dai sorgenti (Linux, Ubuntu)

Serve Node.js 18 o più recente (`node -v` per controllare). Il pacchetto `nodejs` di Ubuntu 22.04 è troppo vecchio,
quindi installalo così:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git
git clone https://github.com/Micionero997/FlyBye.git
cd FlyBye
npm install
npm start
```

Per provarlo senza rete, con un volo finto Roma → Londra già in aria:

```bash
npm run demo
```

### Uso

- Scrivi il codice volo e premi **Invio**.
- Trascina il widget prendendolo dalla barra in alto (dove c'è scritto *FlyBye*). La posizione viene ricordata.
- Pallini in alto a sinistra: rosso chiude, giallo riduce a icona, verde attiva/disattiva il *sempre in primo piano* (spento all'inizio; la scelta viene ricordata).
- All'avvio riapre l'ultimo volo cercato. I dati si aggiornano da soli (stato ogni minuto, posizione ogni 15 secondi).

### Creare i pacchetti

```bash
npm run dist     # crea dist/FlyBye-*.AppImage e dist/FlyBye-*.deb
```

Per pubblicare una release con i pacchetti allegati basta creare un tag: `git tag v0.1.0 && git push --tags`.

Per farlo partire all'accensione, aggiungi *FlyBye* in *Applicazioni d'avvio* (Startup Applications).

### Se non si apre (Ubuntu 24.04)

Se `npm start` si chiude con un errore su *chrome-sandbox* / *SUID sandbox*, è il blocco AppArmor di Ubuntu 24.04
per le app Electron scaricate con npm. Avvialo così:

```bash
npm start -- --no-sandbox
```

### Se gli angoli appaiono neri

Gli angoli arrotondati usano una finestra trasparente, che su Linux richiede un compositor (GNOME e KDE lo hanno già).
Se gli angoli appaiono neri, avvialo con una finestra rettangolare:

```bash
npm start -- --opaque
```

## Da dove arrivano i dati

Non serve nessuna chiave API.

1. **Flightradar24** (endpoint pubblici non ufficiali): orari programmati, reali e stimati, aeroporti, gate, traccia GPS.
2. Se Flightradar24 non risponde, **[adsbdb.com](https://www.adsbdb.com)** per la rotta e **[adsb.lol](https://adsb.lol)**
   per la posizione ADS-B in tempo reale. Questa fonte non ha gli orari, quindi la durata viene stimata dalla distanza.

Mappa: Esri World Street Map (senza chiave), con OpenStreetMap come riserva, disegnata con [Leaflet](https://leafletjs.com).

Gli endpoint di Flightradar24 non sono un'API ufficiale e possono cambiare: l'app è pensata per uso personale.

## Sviluppo

```bash
npm test         # test delle fonti dati e dei calcoli
```

- `src/main.js`: finestra Electron (senza bordi, primo piano a richiesta, una sola copia aperta) e richieste di rete
- `src/providers/`: fonti dati (`fr24.js`, `adsb.js`, `mock.js` per la demo)
- `src/renderer/`: interfaccia (HTML, CSS Liquid Glass, mappa)
