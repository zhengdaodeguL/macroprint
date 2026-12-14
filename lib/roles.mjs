// Curated champion -> primary pro-play role map.
//
// The GRID starter feed carries no explicit role label, and roster order in
// meta/rosters.csv is not a reliable role order (verified 2026-12-14: e.g.
// Azir appears in every roster slot). Role pools for the draft tool therefore
// come from this hand-curated map of standard professional roles — public
// game knowledge, not GRID data. Flex champions list a secondary role.
// Champions missing from the map are treated as 'flex' and can be assigned
// to any open role in the UI. See docs/METHODOLOGY.md.

export const ROLES = ['top', 'jungle', 'mid', 'adc', 'support'];

export const CHAMPION_ROLES = {
  Aatrox: ['top'], Ahri: ['mid'], Akali: ['top', 'mid'], Akshan: ['mid', 'top'],
  Alistar: ['support'], Ambessa: ['top'], Amumu: ['jungle', 'support'],
  Anivia: ['mid'], Annie: ['mid', 'support'], Aphelios: ['adc'],
  Ashe: ['adc', 'support'], Aurelionsol: ['mid'], Aurora: ['mid', 'top'],
  Azir: ['mid'], Bard: ['support'], Belveth: ['jungle'], Blitzcrank: ['support'],
  Brand: ['support', 'jungle'], Braum: ['support'], Briar: ['jungle'],
  Caitlyn: ['adc'], Camille: ['top'], Cassiopeia: ['mid'], Chogath: ['top'],
  Corki: ['mid', 'adc'], Darius: ['top'], Diana: ['jungle', 'mid'],
  Draven: ['adc'], Ekko: ['jungle', 'mid'], Elise: ['jungle'],
  Ezreal: ['adc'], Fiddlesticks: ['jungle'], Fiora: ['top'], Fizz: ['mid'],
  Galio: ['mid', 'support'], Gangplank: ['top'], Garen: ['top'],
  Gnar: ['top'], Gragas: ['top', 'jungle'], Graves: ['jungle'],
  Gwen: ['top'], Hecarim: ['jungle'], Heimerdinger: ['support', 'mid'],
  Hwei: ['mid', 'support'], Illaoi: ['top'], Irelia: ['top', 'mid'],
  Ivern: ['jungle'], Janna: ['support'], Jarvaniv: ['jungle'],
  Jax: ['top', 'jungle'], Jayce: ['top', 'mid'], Jhin: ['adc'],
  Jinx: ['adc'], Kaisa: ['adc'], Kalista: ['adc'], Karma: ['support', 'mid'],
  Karthus: ['jungle'], Kassadin: ['mid'], Katarina: ['mid'],
  Kayle: ['top'], Kayn: ['jungle'], Kennen: ['top'], Khazix: ['jungle'],
  Kindred: ['jungle'], Kled: ['top'], Kogmaw: ['adc'], Ksante: ['top'],
  Leblanc: ['mid'], Leesin: ['jungle'], Leona: ['support'],
  Lillia: ['jungle'], Lissandra: ['mid'], Lucian: ['adc', 'mid'],
  Lulu: ['support'], Lux: ['support', 'mid'], Malphite: ['top'],
  Malzahar: ['mid'], Maokai: ['support', 'jungle', 'top'], Mel: ['mid', 'support'],
  Missfortune: ['adc'], Monkeyking: ['jungle', 'top'], Wukong: ['jungle', 'top'], Mordekaiser: ['top'],
  Morgana: ['support'], Naafiri: ['jungle', 'mid'], Nami: ['support'],
  Nasus: ['top'], Nautilus: ['support'], Neeko: ['mid', 'support'],
  Nidalee: ['jungle'], Nilah: ['adc'], Nocturne: ['jungle'],
  Nunu: ['jungle'], Olaf: ['top', 'jungle'], Orianna: ['mid'],
  Ornn: ['top'], Pantheon: ['support', 'jungle', 'mid'], Poppy: ['top', 'jungle', 'support'],
  Pyke: ['support'], Qiyana: ['jungle', 'mid'], Quinn: ['top'],
  Rakan: ['support'], Rammus: ['jungle'], Reksai: ['jungle'],
  Rell: ['support', 'jungle'], Renata: ['support'], Renataglas: ['support'], Renataglasc: ['support'], Renekton: ['top'],
  Rengar: ['jungle', 'top'], Riven: ['top'], Rumble: ['top'],
  Ryze: ['mid', 'top'], Samira: ['adc'], Sejuani: ['jungle'],
  Senna: ['support', 'adc'], Seraphine: ['support', 'mid', 'adc'],
  Sett: ['top', 'support'], Shaco: ['jungle'], Shen: ['top', 'support'],
  Shyvana: ['jungle'], Singed: ['top'], Sion: ['top'], Sivir: ['adc'],
  Skarner: ['jungle', 'top'], Smolder: ['adc', 'mid'], Sona: ['support'],
  Soraka: ['support'], Swain: ['mid', 'support'], Sylas: ['mid', 'jungle'],
  Syndra: ['mid'], Tahmkench: ['support', 'top'], Taliyah: ['mid', 'jungle'],
  Talon: ['mid', 'jungle'], Taric: ['support'], Teemo: ['top'],
  Thresh: ['support'], Tristana: ['adc', 'mid'], Trundle: ['jungle', 'top'],
  Tryndamere: ['top'], Twistedfate: ['mid'], Twitch: ['adc'],
  Udyr: ['jungle', 'top'], Urgot: ['top'], Varus: ['adc', 'mid'],
  Vayne: ['adc', 'top'], Veigar: ['mid'], Velkoz: ['support', 'mid'],
  Vex: ['mid'], Vi: ['jungle'], Viego: ['jungle'], Viktor: ['mid'],
  Vladimir: ['top', 'mid'], Volibear: ['top', 'jungle'], Warwick: ['jungle', 'top'],
  Xayah: ['adc'], Xerath: ['support', 'mid'], Xinzhao: ['jungle'],
  Yasuo: ['mid', 'top'], Yone: ['mid', 'top'], Yorick: ['top'],
  Yuumi: ['support'], Yunara: ['adc'], Zac: ['jungle'], Zed: ['mid'],
  Zeri: ['adc'], Ziggs: ['mid', 'adc'], Zilean: ['support', 'mid'],
  Zoe: ['mid'], Zyra: ['support'], Milio: ['support'], Drmundo: ['top', 'jungle'], Zaahen: ['top', 'jungle'], Locke: ['mid'],
};

/** Normalize a GRID champion name ("Kai'Sa", "Lee Sin", "K'Sante") to a map key. */
export function championKey(name) {
  return String(name ?? '').replace(/[^A-Za-z]/g, '').toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
}

export function rolesFor(championName) {
  return CHAMPION_ROLES[championKey(championName)] ?? ['flex'];
}

export function fitsRole(championName, role) {
  const roles = rolesFor(championName);
  return roles.includes(role) || roles.includes('flex');
}
