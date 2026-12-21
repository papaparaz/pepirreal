// Pepirreal: the genre of a chord chart, from its style ("Bossa Nova", "Rock Pop"…), its
// accompaniment style ("Latin-Brazil: Samba") and, when those don't say, where it came from.

/** where a chart came from: the genre of the playlist or forum section */
export type Hint = 'jazz' | 'brazil' | 'latin' | 'pop' | 'country' | 'blues' | 'other'

export const CATEGORIES = [
  { id: 'jazz', name: 'Jazz', note: 'Swing, baladas, valses y bebop' },
  { id: 'brazil', name: 'Brasileña', note: 'Bossa nova, samba, MPB, choro, baião y forró' },
  { id: 'latin', name: 'Latina', note: 'Bolero, son, salsa, cha cha chá, mambo, tango y latin jazz' },
  { id: 'flamenco', name: 'Flamenco y española', note: 'Rumba, bulerías, sevillanas, pasodoble y canción española' },
  { id: 'pop', name: 'Pop', note: 'Pop, baladas pop y canción de autor' },
  { id: 'rock', name: 'Rock', note: 'Rock, pop rock, rock and roll y hard rock' },
  { id: 'funk', name: 'Funk, soul y R&B', note: 'Funk, soul, R&B, disco, Motown y gospel' },
  { id: 'blues', name: 'Blues', note: 'Blues lentos, medios, rápidos y shuffles' },
  { id: 'country', name: 'Country y folk', note: 'Country, bluegrass y folk' },
  { id: 'reggae', name: 'Reggae y Caribe', note: 'Reggae, ska, calypso y soca' },
  { id: 'world', name: 'Músicas del mundo', note: 'Afro, africana, árabe, klezmer, celta y más' },
  { id: 'classical', name: 'Clásica, cine y Navidad', note: 'Clásica, bandas sonoras, musicales y villancicos' },
  { id: 'other', name: 'Otras', note: 'Todo lo demás' },
] as const

export type Genre = (typeof CATEGORIES)[number]['id']

const RULES: [Genre, RegExp][] = [
  ['flamenco', /flamenc|bulerias?|buler[ií]as|sevillana|rumba flamenca|tangos? flamenc|alegr[ií]as|soleares|fandango|pasodoble|paso doble|copla|tanguillo/],
  ['brazil', /bossa|samba|mpb|choro|chorinho|bai[aã]o|forr[oó]|xote|afox[eé]|marchinha|frevo|partido alto|maracatu|brazil|brasil|ijex[aá]|lundu|maxixe|toada|xaxado|sertanej|pagode|axé|axe\b/],
  ['reggae', /reggae|ska\b|rocksteady|calypso|soca|dancehall|zouk|kompa/],
  ['latin', /latin|bolero|\bson\b|salsa|cha[- ]?cha|mambo|tango|merengue|cumbia|chacarera|guajira|rumba|bachata|guaracha|danz[oó]n|habanera|cuban|afro[- ]?cuban|songo|mozambique|nueva trova|vallenato|joropo|zamba|milonga|bomba|plena|ranchera|mariachi|huapango|tumbao|montuno|timba|reggaeton|bachata|landó|lando|vals peruano|candombe|cueca/],
  ['blues', /blues|shuffle/],
  ['funk', /funk|soul|r ?n ?b|r'n'b|rhythm and blues|disco|motown|gospel|neo soul|hip ?hop|new jack|groove\b|smooth jazz|fusion/],
  ['rock', /rock|metal|grunge|punk|surf|psychedel|power ballad/],
  ['country', /country|bluegrass|folk|americana|celtic|irish|cajun|zydeco|western/],
  ['jazz', /gypsy|manouche|django/],
  ['world', /afro|africa|highlife|soukous|arab|klezmer|balkan|indian|raga|gypsy|manouche|middle east|oriental|turk|greek|polka|world|kizomba|morna|semba/],
  ['classical', /classical|baroque|christmas|holiday|carol|film|movie|musical|broadway|march\b|hymn|worship|church|sacred|anthem|children|nursery/],
  ['pop', /pop|balada|ballad pop|soft rock|singer|chanson|cancion|canzone|schlager|electro|dance|synth|even 16|16ths|reggaeton/],
  ['jazz', /swing|bop|bebop|hard bop|jazz|ballad|waltz|dixie|stride|ragtime|modal|two[- ]?beat|cool|post[- ]?bop|up tempo|medium|slow|fast|bright|manouche|gypsy jazz|lounge|vocal|standards?/],
]

/** the genre of one chart: its style first, then its accompaniment style, then where it came from */
export function genreOf(style: string, groove: string, hint: Hint = 'jazz'): Genre {
  const s = ` ${style.toLowerCase()} `
  const g = groove.toLowerCase()
  // in an Afro-Cuban or Brazilian groove the style's own words ("Afro", "Ballad") say less than the groove
  for (const text of [s, g]) {
    if (!text.trim()) continue
    for (const [genre, re] of RULES) if (re.test(text)) {
      // a plain "Ballad" or "Waltz" (or an even feel) in a pop, Latin or Brazilian collection belongs there
      if (genre === 'jazz' && hint !== 'jazz' && /^\s*(ballad|waltz|even 8ths|slow|medium|medium slow|slow ballad|ballad even)\s*$/.test(text)) break
      return genre
    }
  }
  if (/even 8/.test(s) && hint === 'jazz') return 'jazz'
  switch (hint) {
    case 'brazil':
      return 'brazil'
    case 'latin':
      return 'latin'
    case 'pop':
      return 'pop'
    case 'country':
      return 'country'
    case 'blues':
      return 'blues'
    case 'jazz':
      return 'jazz'
    default:
      return 'other'
  }
}
