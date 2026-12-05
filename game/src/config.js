// Game constants: sector size, site types, upgrade lines, contract templates.
export const SYSTEM_COUNT = 28;
export const MAP_W = 880;
export const MAP_H = 800;
export const HOME_ID = 0;
export const FUEL_PER_UNIT = 0.11;      // fuel burned per map unit, direct flight
export const SLINGSHOT_SAVE = 0.22;     // fuel fraction saved per chained star
export const CHAIN_SCAN_BONUS = 0.35;   // extra discovery value per chain step

export const SITE_TYPES = [
  { kind: "trade",  icon: "⚖", label: "Trade Port",  color: "#ffd75e" },
  { kind: "fuel",   icon: "⛽", label: "Fuel Depot",  color: "#57d977" },
  { kind: "ruins",  icon: "🏛", label: "Ancient Ruins", color: "#c99aff" },
  { kind: "colony", icon: "🏠", label: "Colony",      color: "#7fd4ff" },
  { kind: "wonder", icon: "✦", label: "Wonder",      color: "#ff9ad5" },
  { kind: "mine",   icon: "⛏", label: "Ore Mine",    color: "#ffb35e" },
];

export const UPGRADE_LINES = [
  { id: "engine",  icon: "🚀", name: "Engine",  desc: "-12% fuel per tier",     costs: [60, 140, 300] },
  { id: "hull",    icon: "🛡", name: "Hull",    desc: "+25 max hull per tier",  costs: [50, 120, 260] },
  { id: "scanner", icon: "🔭", name: "Scanner", desc: "+30% scan finds / tier", costs: [55, 130, 280] },
  { id: "cargo",   icon: "📦", name: "Cargo",   desc: "+4 cargo slots / tier",  costs: [45, 110, 240] },
];

export const STAR_NAMES = [
  "Homeport", "Vela", "Kestrel", "Ondine", "Brass", "Halcyon", "Marrow", "Tessell",
  "Umbra", "Cinder", "Lumen", "Saltwind", "Emberdeep", "Veridia", "Sao Mai", "Kestrel Reach",
  "Aurelia", "Driftwood", "Palefire", "Gloaming", "Ironveil", "Solace", "Threnody", "Vigil",
  "Wanderer", "Yonder", "Zephyr", "Lastlight",
];

export const WONDER_NAMES = [
  "Glass Reef of Vela", "Singing Monolith", "Frozen Aurora", "Twin Eclipse Gate",
  "Garden of Comets", "Obsidian Choir", "Mirror Nebula", "Sunken Starforge",
  "Velvet Void Bloom", "Clockwork Asteroid", "Whispering Ring", "Amber Leviathan Bones",
];

export const GOODS = ["spice", "ore", "medicine", "antiques", "fuel cells", "star charts"];
