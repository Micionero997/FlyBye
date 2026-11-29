# FlyBye

Widget da scrivania, sempre in primo piano e trascinabile, per seguire un volo:
scrivi il codice (es. `AZ610`, `FR1234`, `U2 3842`) e vedi

- aeroporto di **partenza** e di **arrivo**
- **orario di partenza** e **di arrivo** (in ora locale dell'aeroporto, con l'orario previsto se c'è ritardo)
- **durata** del volo e, quando è in aria, quanto manca
- appena l'aereo decolla, una **mappa** con la posizione in tempo reale, la traccia percorsa, quota e velocità

Interfaccia in stile Apple "Liquid Glass", con tema chiaro/scuro automatico.

| Chiaro | Scuro |
| --- | --- |
| ![chiaro](docs/screenshot-light.jpg) | ![scuro](docs/screenshot-dark.jpg) |

## Avvio (Linux, Ubuntu)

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
- Pallini in alto a sinistra: rosso chiude, giallo riduce a icona, verde attiva/disattiva il *sempre in primo piano*.
- All'avvio riapre l'ultimo volo cercato. I dati si aggiornano da soli (stato ogni minuto, posizione ogni 15 secondi).

### Creare un'app installabile

```bash
npm run dist     # crea dist/FlyBye-*.AppImage e un pacchetto .deb
```

Per farlo partire all'accensione, aggiungi l'AppImage in *Applicazioni d'avvio* (Startup Applications).

### Se non si apre (Ubuntu 24.04)

Se `npm start` si chiude con un errore su *chrome-sandbox* / *SUID sandbox*, è il blocco AppArmor di Ubuntu 24.04
per le app Electron scaricate con npm. Avvialo così:

```bash
npm start -- --no-sandbox
```

### Se lo sfondo appare nero

La trasparenza su Linux richiede un compositor (GNOME e KDE lo hanno già). Se lo sfondo del widget
appare nero o non trasparente, avvialo in modalità opaca:

```bash
npm start -- --opaque
```

Su Linux il sistema non sfoca le finestre dietro al widget: il vetro è semi-trasparente e colorato.
Su macOS viene usato il vero effetto vetro del sistema (vibrancy), su Windows l'effetto acrilico.

## Da dove arrivano i dati

Non serve nessuna chiave API.

1. **Flightradar24** (endpoint pubblici non ufficiali): orari programmati, reali e stimati, aeroporti, gate, traccia GPS.
2. Se Flightradar24 non risponde, **[adsbdb.com](https://www.adsbdb.com)** per la rotta e **[adsb.lol](https://adsb.lol)**
   per la posizione ADS-B in tempo reale. Questa fonte non ha gli orari, quindi la durata viene stimata dalla distanza.

Mappa: © OpenStreetMap, stile CARTO, con [Leaflet](https://leafletjs.com).

Gli endpoint di Flightradar24 non sono un'API ufficiale e possono cambiare: l'app è pensata per uso personale.

## Sviluppo

```bash
npm test         # test delle fonti dati e dei calcoli
```

- `src/main.js`: finestra Electron (senza bordi, trasparente, sempre in primo piano) e richieste di rete
- `src/providers/`: fonti dati (`fr24.js`, `adsb.js`, `mock.js` per la demo)
- `src/renderer/`: interfaccia (HTML, CSS Liquid Glass, mappa)
