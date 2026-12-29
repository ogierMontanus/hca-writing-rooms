import type { Text } from "../model/manuscript";
import type { Photo } from "./types";

/*
 * The museum's photographs of the objects, by thing in the room: inventory number, image file, and a name where a
 * thing shows several objects. The images stay on the museum's server and are fetched only when a visitor asks.
 * Numbers and files are from https://hcax.dk/nyhavnsstuen.
 */
type Row = [no: string, file: number, da?: string, en?: string];
const OBJECTS: Record<string, Row[]> = {
  englebarn: [["XV-17", 31003]], torre: [["XV-4", 33049]], strandparti: [["XV-7", 33558]], bruehl: [["XV-1", 33572]], vandfald: [["XV-2", 33563]],
  schiller: [["XVI-22", 33601]], goethe: [["XVI-23", 32909]], barndomshjem: [["XII-20", 33040]], engelen: [["1969/327", 25417]], maxen: [["XII-9", 28991]],
  goetzloff: [["XV-15", 33605]], barberini: [["XV-6", 33603]], soderkoping: [["XV-3", 33047]], rolighed1: [["XII-13", 33036]], rolighed2: [["XII-14", 33038]],
  malmstrom: [["A-235", 28978]], ingemann: [["XI-25", 33610]], storke: [["1959/23", 34722]], collin: [["1985/301", 33615]], moscher: [["XV-13", 35006]],
  medaljoner: [["XIII-63", 33569, "Dante", "Dante"], ["1961/35", 33594, "Petrarca", "Petrarch"], ["1957/16", 33595, "Ariosto", "Ariosto"], ["XIII-64", 33567, "Tasso", "Tasso"]],
  desk: [["XIII-10", 34938]], deskchair: [["XIII-11", 34929]], krans: [["XVI-2", 31242]],
  stager: [["XIII-86", 31232, "Trælysestage", "Wooden candlestick"], ["XIII-87", 31233, "Trælysestage", "Wooden candlestick"]],
  skrivetoej: [["XIII-85", 31240]],
  smaating: [["XIII-90", 31215, "Brillefoderal", "Spectacle case"], ["XIII-39", 31223, "Forstørrelsesglas", "Magnifying glass"], ["XIII-38-B", 31213, "Lysesaks", "Candle snuffers"], ["XIII-67", 31185, "Papirkniv af elfenben", "Ivory paper knife"], ["XIII-68", 31004, "Pen", "Pen"]],
  baeger: [["XIII-109", 31239]], papirkurv: [["XIII-46", 34995]], spejl: [["XIII-9", 34936]],
  buste1838: [["X-B-4", 31237, "Buste, 1838", "Bust, 1838"], ["XIII-77-A-B", 31230, "Glaslysestage", "Glass candlestick"]],
  sofa: [["XIII-74", 34943, "Sofa", "Sofa"], ["XIII-55", 34996, "Sofapude med svanemotiv", "Cushion with a swan"]],
  fodskammel: [["XIII-103", 34932]], bord: [["XIII-3", 34934]], opsats: [["1948/35", 35003]], brevmappe: [["XIII-26", 161793]],
  stol1: [["XIII-75", 34922, "Stol", "Chair"], ["XIII-76", 34923, "Stol", "Chair"]], stol2: [["XIII-75", 34922, "Stol", "Chair"], ["XIII-76", 34923, "Stol", "Chair"]],
  stol3: [["XIII-4", 34925, "Stol", "Chair"], ["XIII-5", 34926, "Stol", "Chair"], ["XIII-6", 34924, "Stol", "Chair"], ["XIII-7", 34928, "Stol", "Chair"]],
  reol: [["XIII-13", 34931]],
  storkestage: [["XIII-92", 31224, "Cigarbæger", "Cigar cup"], ["XIII-37", 31234, "Jernlysestage", "Iron candlestick"]],
  etagere: [["XIII-12", 34933]], goetheschiller: [["1961/36", 35924]], dreng: [["XIII-110", 31227]], gyngestol: [["XIII-14", 34930]],
  buffet: [["XIII-1", 34939]], durham: [["X-B-1", 28414]],
  glas: [["XIII-105", 35923, "Glasbakke med karaffel, glas og skål", "Glass tray with carafe, glasses and bowl"], ["XIII-98-A", 35010, "Porcelænsvase", "Porcelain vase"], ["XIII-98-B", 35011, "Porcelænsvase", "Porcelain vase"], ["XIII-41", 35007, "Læsepult", "Reading stand"], ["1951/87", 35012, "Tepotte", "Teapot"]],
  loevpult: [["XIII-40", 35008, "Læsepult udskåret som egeløv", "Reading stand carved as oak leaves"], ["XIII-99", 35015, "Kop med Kongens Nytorv", "Cup with Kongens Nytorv"]],
  klokkestreng: [["XIII-101", 35005, "Klokkestreng", "Bell pull"], ["XIII-69", 35004, "Broderet termometer", "Embroidered thermometer"]],
  karm: [["1970/339", 31235, "Porcelænsvase i græsk stil", "Porcelain vase in Greek style"], ["A-240", 31238, "Sekskantet glasvase", "Hexagonal glass vase"]],
};
const HCAX = "https://stmuseumwebdata.blob.core.windows.net/hcax/nyhavnsstuen/", PAGE = "https://hcax.dk/nyhavnsstuen";
const view = (file: string, da: string, en: string): Photo => ({ src: HCAX + file, title: { da, en }, link: PAGE });

/** Photographs of a thing; `label` names it when it is a single object. */
export function photosOf(id: string, label: Text): Photo[] {
  if (id === "skaerm") return [view("snyhavn.jpg", label.da, label.en)];
  return (OBJECTS[id] ?? []).map(([no, file, da, en]) => ({ src: `${HCAX}objects/${file}w.jpg`, title: da && en ? { da, en } : label, no: `HCA/${no}`, link: `https://samlinger.museumodense.dk/HCA/${no}` }));
}
export const photographed = Object.keys(OBJECTS);
export const roomPhotos: Photo[] = [
  view("total_red_lille.jpg", "Stuen set mod vinduerne", "The room towards the windows"), view("Modsatdoor_red.jpg", "Sofavæggen", "The sofa wall"),
  view("Endev%C3%A6g_red.jpg", "Vinduesvæggen", "The window wall"), view("Vaegmdoor_red.jpg", "Væggen med døren", "The wall with the door"), view("Skrivebord_red.jpg", "Skrivebordet", "The desk"),
];
