/**
 * Die 14 Charaktere von Wurfgewitter – jeder mit eigener Waffe und eigenem Aussehen.
 * Aussehen wird per Code gezeichnet (components/fighter-render.ts).
 */

export type WeaponKind =
  | 'arrow'
  | 'bomb'
  | 'triple'
  | 'grenade'
  | 'boomerang'
  | 'anvil'
  | 'drill'
  | 'cluster'
  | 'star'
  | 'bat'
  | 'flare'
  | 'rocket'
  | 'ball'
  | 'icicle';

export interface WeaponDef {
  name: string;
  /** kurze Beschreibung für die Auswahl */
  desc: string;
  /** Schwerkraft-Faktor und Tempo-Faktor der Flugbahn */
  gravity: number;
  speed: number;
  /** sprengt Löcher ins Gelände */
  explosive: boolean;
  icon: string;
}

export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  arrow: { name: 'Pfeil', desc: 'Kopftreffer machen fast doppelten Schaden.', gravity: 1, speed: 1.05, explosive: false, icon: '🏹' },
  bomb: { name: 'Bombe', desc: 'Große Explosion, sprengt Krater.', gravity: 1, speed: 0.95, explosive: true, icon: '💣' },
  triple: { name: 'Stachel-Trio', desc: 'Teilt sich am höchsten Punkt in drei Stacheln.', gravity: 1, speed: 1, explosive: false, icon: '🌵' },
  grenade: { name: 'Hüpfgranate', desc: 'Hüpft herum und explodiert nach 2,4 s.', gravity: 1, speed: 0.9, explosive: true, icon: '🧶' },
  boomerang: { name: 'Bumerang', desc: 'Fliegt hin und kommt zurück – trifft unterwegs alle.', gravity: 0.28, speed: 0.9, explosive: false, icon: '🪃' },
  anvil: { name: 'Amboss', desc: 'Schwer, fällt steil – riesiger Schaden bei direktem Treffer.', gravity: 1.55, speed: 1.05, explosive: true, icon: '⚒️' },
  drill: { name: 'Bohrer', desc: 'Bohrt sich durchs Gelände und explodiert dann.', gravity: 1, speed: 1, explosive: true, icon: '🔩' },
  cluster: { name: 'Konfetti-Bombe', desc: 'Platzt in fünf kleine Bomben.', gravity: 1, speed: 0.95, explosive: true, icon: '🎉' },
  star: { name: 'Teleport-Stern', desc: 'Wo der Stern landet, landest du auch.', gravity: 1, speed: 1.05, explosive: false, icon: '✴️' },
  bat: { name: 'Fledermaus', desc: 'Saugt Leben: Schaden heilt dich.', gravity: 0.8, speed: 0.95, explosive: false, icon: '🦇' },
  flare: { name: 'Luftschlag', desc: 'Markiert das Ziel – drei Bomben fallen vom Himmel.', gravity: 1, speed: 1, explosive: true, icon: '📡' },
  rocket: { name: 'Rakete', desc: 'Schnell und flach, explodiert beim Aufprall.', gravity: 0.4, speed: 1.05, explosive: true, icon: '🚀' },
  ball: { name: 'Flummi', desc: 'Springt bis zu sechsmal ab und trifft jedes Mal.', gravity: 1, speed: 0.95, explosive: false, icon: '🟣' },
  icicle: { name: 'Eiszapfen', desc: 'Friert ein: Getroffene setzen eine Runde aus.', gravity: 1, speed: 1.05, explosive: false, icon: '🧊' },
};

/** einmalige Bewegungs-Fähigkeit pro Runde */
export type MoveKind =
  | 'grapple'
  | 'rocketjump'
  | 'tumble'
  | 'umbrella'
  | 'boomride'
  | 'stomp'
  | 'tunnel'
  | 'cannon'
  | 'blink'
  | 'batflight'
  | 'parachute'
  | 'jetpack'
  | 'superbounce'
  | 'iceslide';

export interface MoveDef {
  name: string;
  desc: string;
  icon: string;
}

export const MOVES: Record<MoveKind, MoveDef> = {
  grapple: { name: 'Seilpfeil', desc: 'Schießt einen Enterhaken ins Gelände und zieht sich hin.', icon: '🪝' },
  rocketjump: { name: 'Bombensprung', desc: 'Sprengt sich selbst in die Luft – ohne Schaden, aber mit Krater.', icon: '💥' },
  tumble: { name: 'Steppenroller', desc: 'Rollt als Dornenknäuel übers Land und hüpft über alles drüber.', icon: '🌾' },
  umbrella: { name: 'Schirmflug', desc: 'Hüpft ab und segelt am Regenschirm gemütlich davon.', icon: '☂️' },
  boomride: { name: 'Bumerang-Ritt', desc: 'Surft auf dem Riesenbumerang eine Kurve und springt am Wendepunkt ab.', icon: '🛹' },
  stomp: { name: 'Amboss-Stampfer', desc: 'Riesensprung – bei der Landung bebt der Boden und alle daneben kriegen was ab.', icon: '🔨' },
  tunnel: { name: 'Tunnelblitz', desc: 'Gräbt sich blitzschnell quer durch Erde und Fels.', icon: '⛏️' },
  cannon: { name: 'Menschenkanone', desc: 'Lässt sich aus der Konfetti-Kanone schießen – weit und hoch.', icon: '🎪' },
  blink: { name: 'Schattenschritt', desc: 'Verpufft in Rauch und taucht ein Stück weiter wieder auf.', icon: '💨' },
  batflight: { name: 'Fledermausschwarm', desc: 'Zerfällt in Fledermäuse und fliegt schnurgerade – auch nach oben.', icon: '🦇' },
  parachute: { name: 'Fallschirm-Abwurf', desc: 'Ein Flugzeug holt Fritz ab und wirft ihn über dem Ziel ab.', icon: '🪂' },
  jetpack: { name: 'Düsenrucksack', desc: 'Anderthalb Sekunden Schub in jede Richtung.', icon: '🔥' },
  superbounce: { name: 'Gummisprung', desc: 'Springt ab und federt immer weiter wie ein Flummi.', icon: '🏀' },
  iceslide: { name: 'Eisrutsche', desc: 'Legt eine Eisbahn und rutscht übers Gelände – über Lücken mit Schwung.', icon: '⛸️' },
};

export type HatKind = 'hood' | 'bald' | 'cowboy' | 'bun' | 'sunhat' | 'beard' | 'hardhat' | 'clown' | 'ninja' | 'vampire' | 'helmet' | 'astro' | 'headband' | 'witch';

export interface CharLook {
  skin: string;
  outfit: string;
  accent: string;
  hair: string;
  hat: HatKind;
  /** 0.85 (klein) … 1.15 (groß) */
  size: number;
  glasses?: boolean;
  beard?: string;
  mustache?: string;
  nose?: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  weapon: WeaponKind;
  /** einmalige Fortbewegung pro Runde */
  move: MoveKind;
  look: CharLook;
  /** Spruch beim Treffer */
  taunt: string;
}

export const CHARACTERS: CharacterDef[] = [
  { id: 'pia', name: 'Pia Pfeilspitz', title: 'Waldläuferin', weapon: 'arrow', move: 'grapple', taunt: 'Volltreffer!', look: { skin: '#f2c9a0', outfit: '#2d6a4f', accent: '#95d5b2', hair: '#8d5524', hat: 'hood', size: 1 } },
  { id: 'bumm', name: 'Opa Bumm', title: 'Sprengmeister a. D.', weapon: 'bomb', move: 'rocketjump', taunt: 'Früher war mehr Lametta!', look: { skin: '#f1c6a6', outfit: '#e76f51', accent: '#264653', hair: '#e9ecef', hat: 'bald', size: 0.95, glasses: true, beard: '#f8f9fa' } },
  { id: 'kurt', name: 'Kaktus-Kurt', title: 'Stacheliger Revolverheld', weapon: 'triple', move: 'tumble', taunt: 'Das piekst, Partner.', look: { skin: '#52b788', outfit: '#40916c', accent: '#ffd166', hair: '#2d6a4f', hat: 'cowboy', size: 1.1 } },
  { id: 'oma', name: 'Oma Krawumm', title: 'Strickt Granaten', weapon: 'grenade', move: 'umbrella', taunt: 'Iss was, Kind!', look: { skin: '#f3d2b3', outfit: '#9d4edd', accent: '#e0aaff', hair: '#ced4da', hat: 'bun', size: 0.88, glasses: true } },
  { id: 'bea', name: 'Bumerang-Bea', title: 'Kommt immer zurück', weapon: 'boomerang', move: 'boomride', taunt: 'Bis gleich!', look: { skin: '#d4a373', outfit: '#f4a261', accent: '#e9c46a', hair: '#ffb703', hat: 'sunhat', size: 1 } },
  { id: 'anton', name: 'Amboss-Anton', title: 'Dorfschmied', weapon: 'anvil', move: 'stomp', taunt: 'Schwer verdaulich!', look: { skin: '#e0ac69', outfit: '#6c584c', accent: '#a98467', hair: '#bc4749', hat: 'beard', size: 1.15, beard: '#bc4749' } },
  { id: 'moe', name: 'Maulwurf Moe', title: 'Tunnelbauer', weapon: 'drill', move: 'tunnel', taunt: 'Ich grab dich aus!', look: { skin: '#8d7b68', outfit: '#577590', accent: '#ffd60a', hair: '#5e503f', hat: 'hardhat', size: 0.9, nose: '#ff8fab' } },
  { id: 'coco', name: 'Konfetti-Coco', title: 'Clown mit Knall', weapon: 'cluster', move: 'cannon', taunt: 'Überraschung!', look: { skin: '#fff1e6', outfit: '#ef476f', accent: '#06d6a0', hair: '#ffd166', hat: 'clown', size: 1, nose: '#e63946' } },
  { id: 'nori', name: 'Nori Nachtschatten', title: 'Lautloser Ninja', weapon: 'star', move: 'blink', taunt: '…', look: { skin: '#f1c27d', outfit: '#212529', accent: '#e63946', hair: '#212529', hat: 'ninja', size: 0.95 } },
  { id: 'graf', name: 'Graf Zahnlos', title: 'Vampir ohne Biss', weapon: 'bat', move: 'batflight', taunt: 'Danke für die Spende!', look: { skin: '#dee2e6', outfit: '#3c096c', accent: '#d00000', hair: '#10002b', hat: 'vampire', size: 1.05 } },
  { id: 'fritz', name: 'Funker Fritz', title: 'Hat immer Empfang', weapon: 'flare', move: 'parachute', taunt: 'Bitte kommen!', look: { skin: '#f1c6a6', outfit: '#606c38', accent: '#dda15e', hair: '#432818', hat: 'helmet', size: 1, mustache: '#432818' } },
  { id: 'rita', name: 'Rakete Rita', title: 'Astronautin', weapon: 'rocket', move: 'jetpack', taunt: 'Abheben!', look: { skin: '#c68642', outfit: '#e9ecef', accent: '#4361ee', hair: '#1b1b1b', hat: 'astro', size: 1 } },
  { id: 'gustav', name: 'Gummi-Gustav', title: 'Fitness-Influencer', weapon: 'ball', move: 'superbounce', taunt: 'Noch ein Satz!', look: { skin: '#e8b48a', outfit: '#ff006e', accent: '#3a86ff', hair: '#fb8500', hat: 'headband', size: 1.12 } },
  { id: 'frieda', name: 'Frost-Frieda', title: 'Eishexe', weapon: 'icicle', move: 'iceslide', taunt: 'Bleib cool.', look: { skin: '#caf0f8', outfit: '#0077b6', accent: '#90e0ef', hair: '#ffffff', hat: 'witch', size: 0.95 } },
];

export const CHARACTER_IDS = CHARACTERS.map((c) => c.id);

export function getCharacter(id: string | null | undefined): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0]!;
}
