type Landmark = {
  asset: string;
  landmark: string;
  author: string;
  source: string;
  license: string;
  licenseUrl?: string;
  focus?: string;
  nightFilter?: "moonlight" | "floodlit";
  night?: Pick<Landmark, "author" | "source" | "license" | "licenseUrl">;
};

export const LANDMARKS: Record<string, Landmark> = {
  "Cairo": {
    asset: "cairo.jpg",
    landmark: "Pyramids of Giza",
    author: "KennyOMG",
    source: "https://commons.wikimedia.org/wiki/File:Pyramids_of_the_Giza_Necropolis.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    focus: "50% 51%",
  },
  "Tunis": {
    asset: "tunis.jpg",
    landmark: "Sidi Bou Said",
    author: "Zinneke",
    source: "https://commons.wikimedia.org/wiki/File:Sidi_Bou_Said_Blo_Dier.jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
    focus: "31% 50%",
    nightFilter: "moonlight"
  },
  "Bangalore": {
    asset: "bangalore.jpg",
    landmark: "Vidhana Soudha",
    author: "iMahesh",
    source: "https://commons.wikimedia.org/wiki/File:Vidhana_Soudha_%28Bengaluru%29_-_View_of_the_central_dome_and_front_portico_with_the_motto_inscription.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    nightFilter: "floodlit",
  },
  "Maldives": {
    asset: "maldives.jpg",
    landmark: "Kihavah Island",
    author: "Matheenfaiz",
    source: "https://commons.wikimedia.org/wiki/File:Anantara_Kihavah_-_Aerial_Hero_Shot_2024.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    nightFilter: "moonlight"
  },
  "Berlin": {
    asset: "berlin.jpg",
    landmark: "Brandenburg Gate",
    author: "Roy Zuo",
    source: "https://commons.wikimedia.org/wiki/File:%2820250604%29_Berlin_Brandenburg_Gate_from_east.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    night: {
      author: "KK nationsonline",
      source: "https://commons.wikimedia.org/wiki/File:Brandenburg-Gate-Berlin-at-night.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
    }
  },
  "Toronto": {
    asset: "toronto.jpg",
    landmark: "CN Tower",
    author: "Daynarama",
    source: "https://commons.wikimedia.org/wiki/File:Toronto-skyline.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    focus: "37% 50%",
    night: {
      author: "David Sky",
      source: "https://commons.wikimedia.org/wiki/File:Toronto-Canada-skyline-night.jpg",
      license: "CC BY-SA 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/"
    }
  },
  "Los Angeles": {
    asset: "los-angeles.jpg",
    landmark: "Downtown Los Angeles",
    author: "Basil D Soufi",
    source: "https://commons.wikimedia.org/wiki/File:Downtown_Los_Angeles_Skyline.jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
    night: {
      author: "Camiloarenivar",
      source: "https://commons.wikimedia.org/wiki/File:Downtown_Los_Angeles_at_Night.jpg",
      license: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
    }
  },
  // Older rooms keep their original board until the game ends.
  "Marrakesh": {
    asset: "marrakesh.jpg",
    landmark: "Koutoubia Mosque",
    author: "Rol1000",
    source: "https://commons.wikimedia.org/wiki/File:Marokko0112_(retouched).jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    focus: "50% 42%",
  },
  "Mumbai": {
    asset: "mumbai.jpg",
    landmark: "Gateway of India",
    author: "Apurba003",
    source: "https://commons.wikimedia.org/wiki/File:Gateway_of_India,_Mumbai_%E2%80%93_Front_View_in_Daylight.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  "Delhi": {
    asset: "delhi.jpg",
    landmark: "India Gate",
    author: "AKS.9955",
    source: "https://commons.wikimedia.org/wiki/File:India_Gate_front.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    focus: "50% 40%",
  },
  "Bangkok": {
    asset: "bangkok.jpg",
    landmark: "Wat Arun",
    author: "Mastertongapollo",
    source: "https://commons.wikimedia.org/wiki/File:%E0%B9%80%E0%B8%88%E0%B8%94%E0%B8%B5%E0%B8%A2%E0%B9%8C%E0%B8%9B%E0%B8%A3%E0%B8%B0%E0%B8%98%E0%B8%B2%E0%B8%99%E0%B8%97%E0%B8%A3%E0%B8%87%E0%B8%9B%E0%B8%A3%E0%B8%B2%E0%B8%87%E0%B8%84%E0%B9%8C%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%AD%E0%B8%A3%E0%B8%B8%E0%B8%932.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  "Seoul": {
    asset: "seoul.jpg",
    landmark: "Gyeongbokgung Palace",
    author: "Ethan Doyle White",
    source: "https://commons.wikimedia.org/wiki/File:Geunjeongjeon_Hall.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  "Singapore": {
    asset: "singapore.jpg",
    landmark: "Marina Bay Sands",
    author: "Supanut Arunoprayote",
    source: "https://commons.wikimedia.org/wiki/File:Marina_Bay_Sands_(I).jpg",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0",
  },
  "Hong Kong": {
    asset: "hong-kong.jpg",
    landmark: "Victoria Harbour",
    author: "Benlisquare",
    source: "https://commons.wikimedia.org/wiki/File:View_of_Victoria_Harbour_from_Tsim_Sha_Tsui.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  "Rio de Janeiro": {
    asset: "rio.jpg",
    landmark: "Christ the Redeemer",
    author: "Arne Müseler",
    source: "https://commons.wikimedia.org/wiki/File:Christ_the_Redeemer_-_Cristo_Redentor.jpg",
    license: "CC BY-SA 3.0 de",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/de/deed.en",
    focus: "50% 8%",
  },
  "Buenos Aires": {
    asset: "buenos-aires.jpg",
    landmark: "Obelisk of Buenos Aires",
    author: "Luis Santos",
    source: "https://commons.wikimedia.org/wiki/File:Panorama_Obelisco_de_Buenos_Aires_2019.jpg",
    license: "CC BY-SA 2.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0",
  },
  "Mexico City": {
    asset: "mexico-city.jpg",
    landmark: "Palacio de Bellas Artes",
    author: "Xavier Quetzalcoatl Contreras Castillo",
    source: "https://commons.wikimedia.org/wiki/File:Bellas_Artes_01.jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
  },
  "Barcelona": {
    asset: "barcelona.jpg",
    landmark: "Sagrada Família",
    author: "Canaan",
    source: "https://commons.wikimedia.org/wiki/File:SF_maig_2_cropped.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    focus: "50% 36%",
  },
  "Rome": {
    asset: "rome.jpg",
    landmark: "Colosseum",
    author: "FeaturedPics",
    source: "https://commons.wikimedia.org/wiki/File:Colosseo_2020.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  "Amsterdam": {
    asset: "amsterdam.jpg",
    landmark: "Rijksmuseum",
    author: "Trougnouf (Benoit Brummer)",
    source: "https://commons.wikimedia.org/wiki/File:South_facade_of_the_Rijksmuseum_Amsterdam_(DSCF0528).jpg",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0",
  },
  "Sydney": {
    asset: "sydney.jpg",
    landmark: "Sydney Opera House",
    author: "Matthew Field (Mfield)",
    source: "https://commons.wikimedia.org/wiki/File:Sydney_opera_house_side_view.jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
  },
  "Melbourne": {
    asset: "melbourne.jpg",
    landmark: "Flinders Street Station",
    author: "Philip Mallis, crop by HappyWaldo",
    source: "https://commons.wikimedia.org/wiki/File:Flinders_Station_and_trams.jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
  },
  "Auckland": {
    asset: "auckland.jpg",
    landmark: "Sky Tower",
    author: "Jorge Royan",
    source: "https://commons.wikimedia.org/wiki/File:Sky_Tower,_Auckland_-_0206_(cropped).jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    focus: "50% 34%",
  },
  "Tokyo": {
    asset: "tokyo.jpg",
    landmark: "Tokyo Tower",
    author: "Akonnchiroll",
    source: "https://commons.wikimedia.org/wiki/File:Tokyo_Tower_2023.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    focus: "50% 36%",
  },
  "Dubai": {
    asset: "dubai.jpg",
    landmark: "Burj Khalifa",
    author: "Nihad Nitz",
    source: "https://commons.wikimedia.org/wiki/File:Burj_Khalifa_-_Dubai.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    focus: "50% 20%",
  },
  "New York": {
    asset: "new-york.jpg",
    landmark: "Statue of Liberty",
    author: "AskALotl",
    source: "https://commons.wikimedia.org/wiki/File:Front_view_of_Statue_of_Liberty_(cropped).jpg",
    license: "CC0",
    licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    focus: "50% 12%",
  },
  "London": {
    asset: "london.jpg",
    landmark: "Big Ben",
    author: "Christian David",
    source: "https://commons.wikimedia.org/wiki/File:Elizabeth_Tower_and_the_north_front_of_the_Palace_of_Westminster,_London.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    focus: "50% 18%",
  },
  "Paris": {
    asset: "paris.jpg",
    landmark: "Eiffel Tower",
    author: "Benh LIEU SONG",
    source: "https://commons.wikimedia.org/wiki/File:Tour_Eiffel_Wikimedia_Commons.jpg",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
    focus: "50% 7%",
  },
};

export function landmarkPhotoUrl(landmark: Landmark, dark: boolean) {
  return `${import.meta.env.BASE_URL}landmarks/${dark && !landmark.nightFilter ? "night/" : ""}${landmark.asset}`;
}
