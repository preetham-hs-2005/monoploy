type StreetPhoto = {
  file: string;
  credit?: { author: string; source: string; license: string; licenseUrl: string };
};

export const STREET_PHOTOS: Record<string, StreetPhoto> = {
  "bangalore.jpg": { file: "bangalore.png" },
  "auckland.jpg": {
    file: "auckland.jpg",
    credit: {
      author: "Chiara Coetzee",
      source: "https://commons.wikimedia.org/wiki/File:Sailboat_flying_Red_Ensign_docked_at_Auckland_Harbour.jpg",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
    },
  },
  "barcelona.jpg": {
    file: "barcelona.jpg",
    credit: {
      author: "Jinx Vilhas",
      source: "https://commons.wikimedia.org/wiki/File:Carrer_La_Rambla%2C_Barcelona.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "berlin.jpg": {
    file: "berlin.jpg",
    credit: {
      author: "GodeNehler",
      source: "https://commons.wikimedia.org/wiki/File:Stra%C3%9Fenbahn_Haltestelle_Wilhelminenhofstra%C3%9Fe-Edisonstra%C3%9Fe-1.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "buenos-aires.jpg": {
    file: "buenos-aires.jpg",
    credit: {
      author: "Fernanda de Leon",
      source: "https://commons.wikimedia.org/wiki/File:Caminito_-_La_Boca_-_Buenos_Aires.JPG",
      license: "CC BY-SA 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    },
  },
  "cairo.jpg": {
    file: "cairo.jpg",
    credit: {
      author: "Slyronit",
      source: "https://commons.wikimedia.org/wiki/File:Felucca_on_the_Nile_in_Cairo.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "hong-kong.jpg": {
    file: "hong-kong.jpg",
    credit: {
      author: "Chainwit.",
      source: "https://commons.wikimedia.org/wiki/File:Hong_Kong_red_taxi_from_back-above_%282026%29.jpg",
      license: "CC BY 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0",
    },
  },
  "london.jpg": {
    file: "london.jpg",
    credit: {
      author: "Dmarcovitz",
      source: "https://commons.wikimedia.org/wiki/File:Double_decker_bus_in_London.jpg",
      license: "CC0 1.0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
    },
  },
  "los-angeles.jpg": {
    file: "los-angeles.jpg",
    credit: {
      author: "Joseph Plotz",
      source: "https://commons.wikimedia.org/wiki/File:Hancock_Park_Street.JPG",
      license: "CC BY-SA 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    },
  },
  "maldives.jpg": {
    file: "maldives.jpg",
    credit: {
      author: "Tetiana Stepanets",
      source: "https://commons.wikimedia.org/wiki/File:Maldives_resort_beach%2C_water_villas_and_lagoon%2C_Maldives_%28Radisson_resort%29_%28DSC05647%29.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "melbourne.jpg": {
    file: "melbourne.jpg",
    credit: {
      author: "Bhullargraphic",
      source: "https://commons.wikimedia.org/wiki/File:PTV_Tram_2018_outside_St_Paul%27s_Cathedral_Melbourne.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "mexico-city.jpg": {
    file: "mexico-city.jpg",
    credit: {
      author: "ProtoplasmaKid",
      source: "https://commons.wikimedia.org/wiki/File:Canales_de_Xochimilco_enero_de_2024_-_1.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "mumbai.jpg": {
    file: "mumbai.jpg",
    credit: {
      author: "Vyacheslav Argenberg",
      source: "https://commons.wikimedia.org/wiki/File:Mumbai%2C_India%2C_Mumbai_taxi_%28taxicab%29.jpg",
      license: "CC BY 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0",
    },
  },
  "new-york.jpg": {
    file: "new-york.jpg",
    credit: {
      author: "Matt Kieffer",
      source: "https://commons.wikimedia.org/wiki/File:Yellow_Taxi_Cabs%2C_New_York.jpg",
      license: "CC BY-SA 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    },
  },
  "paris.jpg": {
    file: "paris.jpg",
    credit: {
      author: "DiscoA340",
      source: "https://commons.wikimedia.org/wiki/File:Paris_City_Street_from_a_Caf%C3%A9.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "rio.jpg": {
    file: "rio.jpg",
    credit: {
      author: "Luca Gebara",
      source: "https://commons.wikimedia.org/wiki/File:Copacabana_beach.jpg",
      license: "CC BY-SA 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    },
  },
  "rome.jpg": {
    file: "rome.jpg",
    credit: {
      author: "Livioandronico2013",
      source: "https://commons.wikimedia.org/wiki/File:Vespa_In_Rome.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "seoul.jpg": {
    file: "seoul.jpg",
    credit: {
      author: "Adbar",
      source: "https://commons.wikimedia.org/wiki/File:Myeong-dong_street_by_night.JPG",
      license: "CC BY-SA 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    },
  },
  "sydney.jpg": {
    file: "sydney.jpg",
    credit: {
      author: "Merbabu",
      source: "https://commons.wikimedia.org/wiki/File:Sydney_Ferry.jpg",
      license: "CC BY 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by/3.0",
    },
  },
  "tokyo.jpg": {
    file: "tokyo.jpg",
    credit: {
      author: "Joli Rumi",
      source: "https://commons.wikimedia.org/wiki/File:Shibuya_crossing%2C_Tokyo%2C_Japan.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "toronto.jpg": {
    file: "toronto.jpg",
    credit: {
      author: "Mufin777",
      source: "https://commons.wikimedia.org/wiki/File:StreetcarToronto.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "tunis.jpg": {
    file: "tunis.jpg",
    credit: {
      author: "Ali bannour",
      source: "https://commons.wikimedia.org/wiki/File:Sidi_Bou_Sa%C3%AFd_-_%D8%B3%D9%8A%D8%AF%D9%8A_%D8%A8%D9%88%D8%B3%D8%B9%D9%8A%D8%AF.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
};
