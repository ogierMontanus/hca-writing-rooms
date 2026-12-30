import type { Lang } from "../model/manuscript";

const da = {
  language: "Dansk", toDesk: "Gå til skrivebordet", openMs: "Åbn manuskriptet", evidence: "Vis sikkerhed", start: "Tilbage til start", all: "Alle rum",
  loading: "Henter rummet …", error: "Rummet kunne ikke vises. Indlæs siden igen, eller prøv en anden browser.", imageError: "Et af billederne kunne ikke hentes: ",
  hint: "Klik på gulvet for at gå. Træk for at se dig om. Klik på en ting for at læse om den.",
  atDesk: "Klik på manuskriptet for at åbne det.", things: "Ting i rummet", sources: "Kilder", seeThing: "Klik på en ting for at gå hen til den.",
  source: "Vist i kilden", guess: "Skønnet", added: "Tilføjet",
  source1: "Se kilden", photos: (n: number) => n === 1 ? "Se foto af genstanden" : `Se ${n} fotos af genstandene`, close: "Luk", objectPage: "Se genstanden hos Museum Odense", museumPage: "Se siden hos Museum Odense", photoError: "Billedet kunne ikke hentes.", photoCredit: "Fotos: Museum Odense. Billederne hentes fra museets egen server.",
  viewLabel: "Tredimensionelt rum. Piletast op og ned går frem og tilbage, venstre og højre drejer. A og D går til siden.",
  copyright: "© 2026 Holger Berg. Ophavsret og licens til enkelte billeder angives særskilt.",
  title: "H.C. Andersens skrivesteder", lead: "Gå rundt i to rum, og find skrivebordet. På det ligger et manuskript, som kan åbnes og bladres.",
  enter: "Gå ind", manuscripts: "Manuskripter", manuscriptsText: "Åbn et manuskript alene, uden rum omkring.", manuscriptsChoose: "I rummene vælger du manuskriptet ved skrivebordet.", manuscriptOpen: "Åbn manuskriptet",
  chooseMs: "Manuskript på skrivebordet", atDeskChoose: "Klik på manuskriptet for at åbne det, eller vælg et andet under rummet.", msAdded: "Manuskriptet er lagt på bordet til modellen:",
};
const en: typeof da = {
  language: "English", toDesk: "Go to the desk", openMs: "Open the manuscript", evidence: "Show certainty", start: "Back to start", all: "All rooms",
  loading: "Loading the room …", error: "The room could not be shown. Reload the page, or try another browser.", imageError: "One of the images could not be loaded: ",
  hint: "Click the floor to walk. Drag to look around. Click a thing to read about it.",
  atDesk: "Click the manuscript to open it.", things: "Things in the room", sources: "Sources", seeThing: "Click a thing to walk over to it.",
  source: "Shown in the source", guess: "Conjecture", added: "Added",
  source1: "See the source", photos: (n: number) => n === 1 ? "See a photo of the object" : `See ${n} photos of the objects`, close: "Close", objectPage: "See the object at Museum Odense", museumPage: "See the page at Museum Odense", photoError: "The picture could not be loaded.", photoCredit: "Photos: Museum Odense. The pictures are loaded from the museum's own server.",
  viewLabel: "Three-dimensional room. The up and down arrow keys walk forwards and backwards, left and right turn. A and D step sideways.",
  copyright: "© 2026 Holger Berg. Copyright and licences for individual images are stated separately.",
  title: "Hans Christian Andersen's writing rooms", lead: "Walk around two rooms and find the desk. On it lies a manuscript that can be opened and leafed through.",
  enter: "Enter", manuscripts: "Manuscripts", manuscriptsText: "Open a manuscript on its own, without a room around it.", manuscriptsChoose: "In the rooms, you choose the manuscript at the desk.", manuscriptOpen: "Open the manuscript",
  chooseMs: "Manuscript on the desk", atDeskChoose: "Click the manuscript to open it, or choose another below the room.", msAdded: "The manuscript was put on the desk for the model:",
};
export const ROOM_TEXTS: Record<Lang, typeof da> = { da, en };
