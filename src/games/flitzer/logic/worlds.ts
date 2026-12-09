/**
 * Welten (Levelarten) für Hügelflitzer: jede mit eigenem Look, eigener Physik und eigenen Hindernissen.
 */

export const WORLD_IDS = ['wiese', 'strand', 'vulkan', 'wolken', 'gletscher', 'mond', 'bonbon', 'baustelle'] as const;
export type WorldId = (typeof WORLD_IDS)[number];

/** Bodenbelag – bestimmt Grip, Rollwiderstand und Sonderwirkungen */
export type Material = 'normal' | 'mud' | 'sand' | 'snow' | 'ice' | 'caramel' | 'boost' | 'pad' | 'cloud';

/** was auf der Strecke vorkommen kann */
export type FeatureKind =
  | 'log' // runder Buckel (Baumstamm, Treibholz, Lolli …)
  | 'rock' // spitzer Buckel
  | 'ramp' // Sprungschanze
  | 'crate' // Kiste / Sandburg (kantiger Buckel)
  | 'crater' // Mulde (Mond)
  | 'mud' // Schlamm
  | 'sand'
  | 'snow'
  | 'ice'
  | 'caramel'
  | 'boost' // Beschleunigungsstreifen / Förderband / Regenbogen
  | 'pad' // Trampolin / Sprungfeder / Pilz
  | 'water' // Wasserbecken
  | 'lava' // Lavabecken mit schwimmenden Steinen
  | 'choc' // Schokoladensee
  | 'pit' // Baugrube mit Stahlträger-Brücke
  | 'floes' // Eisschollen über eiskaltem Wasser
  | 'clouds' // Wolkenbrücke zum Drauffahren
  | 'girder' // Stahlträger-Hochbahn
  | 'asteroids' // schwebende Felsbrocken (Mond)
  | 'geyser' // spritzt in Abständen nach oben
  | 'wind'; // Windböen

export interface World {
  id: WorldId;
  name: string;
  emoji: string;
  /** kurze Beschreibung für Werkstatt und Einstellungen */
  blurb: string;
  gravity: number;
  /** Faktor auf den Grip */
  grip: number;
  /** Faktor auf die Hügel */
  hills: number;
  /** Boden-Material ohne Zone */
  ground: Material;
  /** Häufigkeit der Hindernisse */
  features: Partial<Record<FeatureKind, number>>;
  colors: {
    sky: [string, string, string];
    far: string;
    near: string;
    top: string;
    topLight: string;
    dirt: [string, string];
  };
}

export const WORLDS: Record<WorldId, World> = {
  wiese: {
    id: 'wiese',
    name: 'Blumenwiese',
    emoji: '🌼',
    blurb: 'Baumstämme, Teiche, Pilz-Trampoline und Wolken zum Drauffahren.',
    gravity: 1,
    grip: 1,
    hills: 1,
    ground: 'normal',
    features: { log: 3, rock: 2, ramp: 3, mud: 2, water: 2, pad: 2, clouds: 2 },
    colors: { sky: ['#38bdf8', '#7dd3fc', '#e0f2fe'], far: 'rgba(34,94,64,0.4)', near: 'rgba(22,101,52,0.6)', top: '#16a34a', topLight: '#4ade80', dirt: ['#92400e', '#451a03'] },
  },
  strand: {
    id: 'strand',
    name: 'Sonnenstrand',
    emoji: '🏖️',
    blurb: 'Weicher Sand, Meerwasser-Becken, Sandburgen und Luftmatratzen-Sprünge.',
    gravity: 1,
    grip: 0.95,
    hills: 0.8,
    ground: 'normal',
    features: { sand: 3, water: 4, crate: 2, log: 2, pad: 2, ramp: 2 },
    colors: { sky: ['#0ea5e9', '#67e8f9', '#fef9c3'], far: 'rgba(14,116,144,0.45)', near: 'rgba(250,204,21,0.45)', top: '#fde68a', topLight: '#fef3c7', dirt: ['#eab308', '#a16207'] },
  },
  vulkan: {
    id: 'vulkan',
    name: 'Feuervulkan',
    emoji: '🌋',
    blurb: 'Lavaseen mit schwimmenden Steinen, Geysire, die dich hochschiessen, scharfe Felsen.',
    gravity: 1,
    grip: 1.05,
    hills: 1.15,
    ground: 'normal',
    features: { lava: 4, geyser: 3, rock: 3, ramp: 2 },
    colors: { sky: ['#1c1917', '#7f1d1d', '#f97316'], far: 'rgba(68,20,10,0.7)', near: 'rgba(41,37,36,0.85)', top: '#44403c', topLight: '#f97316', dirt: ['#292524', '#0c0a09'] },
  },
  wolken: {
    id: 'wolken',
    name: 'Wolkenreich',
    emoji: '☁️',
    blurb: 'Federnde Wolken, Wolkenbrücken hoch oben, Windböen und Regenbogen-Turbo.',
    gravity: 0.85,
    grip: 1,
    hills: 0.9,
    ground: 'cloud',
    features: { clouds: 5, wind: 3, boost: 2, pad: 2, ramp: 1 },
    colors: { sky: ['#818cf8', '#c4b5fd', '#fbcfe8'], far: 'rgba(255,255,255,0.35)', near: 'rgba(255,255,255,0.55)', top: '#ffffff', topLight: '#f5f3ff', dirt: ['#e0e7ff', '#a5b4fc'] },
  },
  gletscher: {
    id: 'gletscher',
    name: 'Gletscher',
    emoji: '🧊',
    blurb: 'Rutschiges Blankeis, Tiefschnee und Eisschollen über eiskaltem Wasser.',
    gravity: 1,
    grip: 1,
    hills: 1,
    ground: 'snow',
    features: { ice: 4, floes: 3, ramp: 2, rock: 2, snow: 1 },
    colors: { sky: ['#1e3a8a', '#60a5fa', '#dbeafe'], far: 'rgba(219,234,254,0.55)', near: 'rgba(147,197,253,0.6)', top: '#f8fafc', topLight: '#ffffff', dirt: ['#bfdbfe', '#60a5fa'] },
  },
  mond: {
    id: 'mond',
    name: 'Mondbasis',
    emoji: '🌙',
    blurb: 'Wenig Schwerkraft, riesige Sprünge, Krater und schwebende Felsbrocken.',
    gravity: 0.42,
    grip: 0.9,
    hills: 1.1,
    ground: 'normal',
    features: { crater: 4, asteroids: 3, ramp: 3, rock: 2, boost: 1 },
    colors: { sky: ['#020617', '#0f172a', '#1e293b'], far: 'rgba(100,116,139,0.35)', near: 'rgba(71,85,105,0.55)', top: '#cbd5e1', topLight: '#f1f5f9', dirt: ['#94a3b8', '#475569'] },
  },
  bonbon: {
    id: 'bonbon',
    name: 'Bonbonland',
    emoji: '🍭',
    blurb: 'Wackelpudding-Trampoline, klebriges Karamell, Schokoseen und Zuckerwatte-Wolken.',
    gravity: 1,
    grip: 1,
    hills: 1,
    ground: 'normal',
    features: { pad: 4, caramel: 3, choc: 3, clouds: 2, log: 2, ramp: 1 },
    colors: { sky: ['#f472b6', '#f9a8d4', '#fdf2f8'], far: 'rgba(192,132,252,0.45)', near: 'rgba(244,114,182,0.55)', top: '#f472b6', topLight: '#fbcfe8', dirt: ['#a16207', '#713f12'] },
  },
  baustelle: {
    id: 'baustelle',
    name: 'Baustelle',
    emoji: '🚧',
    blurb: 'Baugruben mit Stahlträger-Brücken, Förderbänder, Kisten und Sprungfedern.',
    gravity: 1,
    grip: 1,
    hills: 0.9,
    ground: 'normal',
    features: { pit: 3, girder: 2, boost: 3, crate: 3, pad: 2, ramp: 2 },
    colors: { sky: ['#0284c7', '#7dd3fc', '#fef3c7'], far: 'rgba(120,113,108,0.45)', near: 'rgba(87,83,78,0.6)', top: '#a8a29e', topLight: '#facc15', dirt: ['#78716c', '#44403c'] },
  },
};

export function isWorldId(v: unknown): v is WorldId {
  return typeof v === 'string' && (WORLD_IDS as readonly string[]).includes(v);
}

/** Grip und Rollwiderstand je Material */
export const MATERIALS: Record<Material, { grip: number; rolling: number }> = {
  normal: { grip: 1, rolling: 0 },
  mud: { grip: 0.63, rolling: 1.6 },
  sand: { grip: 0.8, rolling: 1.1 },
  snow: { grip: 0.85, rolling: 0.35 },
  ice: { grip: 0.28, rolling: 0 },
  caramel: { grip: 1.1, rolling: 2.6 },
  boost: { grip: 1, rolling: 0 },
  pad: { grip: 1, rolling: 0 },
  cloud: { grip: 0.95, rolling: 0.1 },
};
