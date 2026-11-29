'use strict';

// Nomi delle città nella lingua del posto (endonimi), a partire dal nome
// inglese che danno le fonti dati. Per le lingue che non usano l'alfabeto
// latino resta il nome inglese, così si legge comunque.
(function (root) {
  const LOCAL = {
    // Italia
    Rome: 'Roma', Milan: 'Milano', Naples: 'Napoli', Turin: 'Torino', Venice: 'Venezia',
    Florence: 'Firenze', Genoa: 'Genova', Bologna: 'Bologna', Palermo: 'Palermo', Catania: 'Catania',
    Bari: 'Bari', Brindisi: 'Brindisi', Cagliari: 'Cagliari', Olbia: 'Olbia', Alghero: 'Alghero',
    Pisa: 'Pisa', Verona: 'Verona', Bergamo: 'Bergamo', Treviso: 'Treviso', Trieste: 'Trieste',
    'Lamezia Terme': 'Lamezia Terme', 'Reggio Calabria': 'Reggio Calabria', Pescara: 'Pescara',
    Ancona: 'Ancona', Perugia: 'Perugia', Trapani: 'Trapani', Comiso: 'Comiso', Cuneo: 'Cuneo',
    // Spagna e Portogallo
    Seville: 'Sevilla', Saragossa: 'Zaragoza', Zaragoza: 'Zaragoza', Corunna: 'A Coruña',
    'A Coruna': 'A Coruña', Majorca: 'Mallorca', Palma: 'Palma', 'Palma de Mallorca': 'Palma',
    Malaga: 'Málaga', Almeria: 'Almería', Cadiz: 'Cádiz', Leon: 'León', Cordoba: 'Córdoba',
    'San Sebastian': 'Donostia / San Sebastián', Ibiza: 'Eivissa', Lisbon: 'Lisboa', Oporto: 'Porto',
    // Francia, Belgio, Svizzera
    Marseilles: 'Marseille', Lyons: 'Lyon', Brussels: 'Bruxelles / Brussel', Antwerp: 'Antwerpen',
    Ghent: 'Gent', Geneva: 'Genève', Zurich: 'Zürich', Basel: 'Basel', Lucerne: 'Luzern',
    // Germania e Austria
    Munich: 'München', Cologne: 'Köln', Nuremberg: 'Nürnberg', Dusseldorf: 'Düsseldorf',
    Duesseldorf: 'Düsseldorf', Hanover: 'Hannover', Brunswick: 'Braunschweig', Vienna: 'Wien',
    Muenster: 'Münster', Munster: 'Münster', Saarbrucken: 'Saarbrücken', Friedrichshafen: 'Friedrichshafen',
    'Frankfurt': 'Frankfurt am Main', 'Frankfurt am Main': 'Frankfurt am Main', Salzburg: 'Salzburg',
    // Paesi Bassi e Nord Europa
    'The Hague': 'Den Haag', Copenhagen: 'København', Gothenburg: 'Göteborg', Malmo: 'Malmö',
    Helsinki: 'Helsinki', Reykjavik: 'Reykjavík', Bergen: 'Bergen', Tromso: 'Tromsø',
    // Europa centrale e orientale (alfabeto latino)
    Warsaw: 'Warszawa', Krakow: 'Kraków', Cracow: 'Kraków', Gdansk: 'Gdańsk', Wroclaw: 'Wrocław',
    Poznan: 'Poznań', Katowice: 'Katowice', Lodz: 'Łódź', Prague: 'Praha', Brno: 'Brno',
    Bratislava: 'Bratislava', Kosice: 'Košice', Budapest: 'Budapest', Bucharest: 'București',
    'Cluj-Napoca': 'Cluj-Napoca', Iasi: 'Iași', Timisoara: 'Timișoara', Ljubljana: 'Ljubljana',
    Zagreb: 'Zagreb', Split: 'Split', Dubrovnik: 'Dubrovnik', Vilnius: 'Vilnius', Riga: 'Rīga',
    Tallinn: 'Tallinn', Tirana: 'Tiranë', Valletta: 'Valletta', Luqa: 'Luqa',
    // Turchia
    Istanbul: 'İstanbul', Izmir: 'İzmir', Antalya: 'Antalya', Ankara: 'Ankara', Dalaman: 'Dalaman',
    // America Latina
    'Mexico City': 'Ciudad de México', 'Sao Paulo': 'São Paulo', Brasilia: 'Brasília',
    Bogota: 'Bogotá', Asuncion: 'Asunción', Cancun: 'Cancún', Havana: 'La Habana',
    'Panama City': 'Ciudad de Panamá', 'Rio de Janeiro': 'Rio de Janeiro',
    // Africa e Medio Oriente (alfabeto latino)
    Marrakesh: 'Marrakech', Fez: 'Fès',
  };

  function localCity(name) {
    if (!name) return name;
    return LOCAL[name] || name;
  }

  const api = { localCity, LOCAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlyCities = api;
})(typeof window !== 'undefined' ? window : globalThis);
