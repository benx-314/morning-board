// GET /api/fact?day=2026-12-21&category=space
// Up to 12 facts for the day, optionally about a loose category ("space", "weird animals").
// Facts come from lib/factbank.js: "Did you know …" lines from Wikipedia, each checked by
// its editors and linked to its article. If the bank has too few on a subject, sentences
// from matching Wikipedia articles fill in. No API key. Cached for a day per day + category.
import BANK from '../lib/factbank.js';
import { getJson, sendCached, sendUncached } from '../lib/http.js';

const WANT = 12;

// Words that say nothing about the subject.
const FILLER = new Set('a an the and or of in on to for from with about any anything something some random general cool weird fun funny interesting strange crazy amazing odd facts fact trivia stuff things thing stories really very related world'.split(' '));

// Broad subjects → words that show a line is about them. Matched with their case, so
// "eagle" counts but a person called "Eagle Woman" or a band with "Mars" in its name doesn't.
const THEMES = [
  ['space astronomy universe planet planets cosmos astronaut', 'spacecraft|spaceflight|astronaut|cosmonaut|planet|asteroid|comet|galaxy|galaxies|nebula|supernova|supernovae|exoplanet|telescope|lunar|moon|Jupiter|Saturn|Neptune|Uranus|NASA|astronomer|black hole|meteorite|meteor|solar system|solar eclipse|space station|space probe|Mars rover|dwarf star|stars'],
  ['animal animals wildlife creature creatures zoology', 'species|bird|fish|shark|whale|dolphin|spider|beetle|frog|snake|lizard|turtle|tortoise|mammal|bats|monkey|elephant|wolf|wolves|fox|cat|dog|horse|ants|bee|bees|butterfly|butterflies|moth|octopus|squid|penguin|owl|eagle|parrot|dinosaur|insect|larva|larvae|predator|rodent|animal|wasp|snail|seal|goat|pig|chicken'],
  ['ocean oceans sea seas marine underwater', 'ocean|marine|reef|coral|whale|shark|octopus|squid|jellyfish|seabed|seafloor|submarine|shipwreck|starfish|sea urchin|seaweed|lighthouse|deep-sea|sea|dolphin'],
  ['science scientist scientists physics chemistry', 'scientist|physicist|chemist|physics|chemistry|chemical|theorem|molecule|atom|element|protein|crystal|laboratory|enzyme|quantum|isotope|bacteria|experiment|mathematical|geologist|biologist|mineral|particle'],
  ['math maths mathematics numbers', 'mathematician|mathematical|mathematics|theorem|geometry|polygon|polyhedron|prime number|algebra|equation|conjecture|topology'],
  ['food cooking cuisine eating', 'food|dish|cheese|soup|bread|cake|sauce|dessert|recipe|chef|restaurant|cuisine|chocolate|fruit|edible|sandwich|cooked|noodles|rice|pastry|candy|flavor|flavour|eaten|cookbook|pizza|ice cream'],
  ['drink drinks alcohol', 'beer|wine|coffee|tea|whisky|whiskey|cocktail|brewery|distillery|drink|winery'],
  ['music songs song musician', 'song|album|composer|opera|symphony|guitar|guitarist|piano|pianist|singer|orchestra|violin|concerto|jazz|choir|musician'],
  ['movie movies film films cinema tv television', 'film|movie|actor|actress|television|sitcom|screenplay|animated|episode|filmmaker'],
  ['history historical past', 'century|centuries|ancient|medieval|king|queen|emperor|dynasty|empire|Roman|Viking|pharaoh|tomb|archaeologist|1[0-8]\\d\\d'],
  ['ancient antiquity archaeology', 'ancient|Roman|pharaoh|Egyptian|Bronze Age|Iron Age|Neolithic|archaeologist|excavated|excavation|tomb|BC|BCE|mosaic'],
  ['rome roman romans', 'Rome|Roman|Romans|Pompeii|gladiator|Colosseum|Julius Caesar'],
  ['egypt egyptian egyptians', 'Egypt|Egyptian|pharaoh|Nile|pyramid|mummy|mummies'],
  ['greece greek greeks', 'Greece|Greek|Greeks|Athens|Athenian|Sparta|Spartan'],
  ['sport sports athlete athletes athletics', 'football|baseball|basketball|tennis|Olympic|Olympics|champion|championship|athlete|hockey|cricket|rugby|cyclist|swimmer|boxer|marathon|goal|coach'],
  ['running runner runners', 'runner|marathon|sprinter|race walker|footrace|steeplechase|cross country|middle-distance|long-distance'],
  ['art artist artists painting', 'painting|painter|sculptor|sculpture|artist|mural|portrait|fresco|statue|drawing'],
  ['book books literature writing poetry', 'novel|poem|poet|author|novelist|book|manuscript|library|libraries|writer|playwright'],
  ['nature', 'species|plant|flower|tree|mountain|river|island|lake|volcano|glacier|forest|waterfall|bird|fungus|mushroom'],
  ['plant plants flower flowers trees gardening botany', 'plant|flower|tree|orchid|leaves|fungus|fungi|mushroom|seed|fern|moss|blossom|botanist|cactus|shrub'],
  ['technology tech computer computers invention inventions engineering', 'computer|software|invented|inventor|invention|engine|robot|satellite|patent|patented|video game|engineer|microprocessor|programming|artificial intelligence'],
  ['geography places travel country countries earth', 'mountain|river|island|lake|volcano|glacier|desert|canyon|waterfall|peninsula|peak|valley|village'],
  ['weather climate storm storms', 'storm|hurricane|cyclone|typhoon|tornado|blizzard|rainfall|flood|snow|lightning|drought|thunderstorm'],
  ['body human health medicine medical biology', 'disease|surgeon|surgery|brain|blood|heart|muscle|medical|physician|vaccine|patients|bone|skin|syndrome|infection|nerve'],
  ['building buildings architecture', 'architect|building|skyscraper|tower|bridge|cathedral|castle|palace|dome'],
  ['train trains railway railways', 'trains|railway|locomotive|railroad|tram|subway|streetcar|steam train|train station'],
  ['transport car cars vehicles', 'railway|locomotive|railroad|car|cars|automobile|aircraft|airplane|airline|ship|tram|subway|bus|motorcycle|bicycle'],
  ['plane planes aviation flying aircraft', 'aircraft|airplane|aeroplane|airline|pilot|helicopter|glider|aviator|airship|balloon'],
];
// With no category, lean towards subjects most people enjoy.
const LIKED = new Set(['space', 'animal', 'ocean', 'science', 'food', 'ancient', 'nature', 'technology', 'weather']);
const LIFT = new RegExp(`\\b(?:${THEMES.filter(([names]) => LIKED.has(names.split(' ')[0])).map(([, words]) => words).join('|')})(?:s|es)?\\b`);
const STRIKING = /\b(first|only|largest|smallest|oldest|longest|tallest|deepest|fastest|rarest|heaviest|never|despite|instead|because|once|million|discovered|invented|accidentally|without)\b/gi;

// Same day + category always gives the same facts.
function rng(seed) {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordsOf = (category) => category.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !FILLER.has(w));
function matcher(word) {
  const theme = THEMES.find(([names]) => names.split(' ').includes(word));
  if (theme) return new RegExp(`\\b(?:${theme[1]})(?:s|es)?\\b`, 'g');
  const stem = word.length > 4 ? word.replace(/(ies|es|s|y)$/, '') : word.replace(/s$/, '');
  const endings = stem.length > 3 ? '(?:s|es|e|y|ies|n|an|al|ic|ing|er|ers|ian|ist)?' : 's?';
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(stem)}${endings}(?![\\p{L}\\p{N}])`, 'giu');
}

const articleUrl = (title) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
const entry = (text, title) => ({ text: `${text[0].toUpperCase()}${text.slice(1)}${/[.!”"]$/.test(text) ? '' : '.'}`, title: title[0].toUpperCase() + title.slice(1), link: articleUrl(title) });

// Every word has to match ("ocean animals" → about both); more matching words rank higher.
function fromBank(tests, random) {
  const found = [];
  for (const [text, title] of BANK) {
    const hits = tests.map((re) => new Set(text.match(re) || []).size);
    if (!hits.every(Boolean)) continue;
    const close = tests.length ? 2 * hits.reduce((sum, n) => sum + Math.min(n, 3), 0) / hits.length : (LIFT.test(text) ? 4 : 0);
    found.push({ text, title, s: close + random() * 4 });
  }
  return found.sort((a, b) => b.s - a.s).slice(0, WANT).map((f) => entry(f.text, f.title));
}

// For subjects the bank rarely covers: a telling sentence from each matching article.
async function fromArticles(query) {
  const data = await getJson(`https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=query&generator=search&gsrlimit=15&gsrsearch=${encodeURIComponent(query)}&prop=extracts&exintro=1&explaintext=1&exlimit=max`);
  return (data.query?.pages || []).sort((a, b) => a.index - b.index).flatMap((p) => {
    const best = (p.extract || '').replace(/\s+/g, ' ').split(/(?<=[a-z)\d]\.)\s+(?=[A-Z])/)
      .filter((s) => s.length > 50 && s.length < 260 && !/may (also )?refer to|^(It|They|He|She|This|These|Their|His|Her|Its|However|But|Some|Such)\b/.test(s))
      .map((s) => ({ s, n: (s.match(STRIKING) || []).length })).sort((a, b) => b.n - a.n)[0];
    return best ? [entry(best.s, p.title)] : [];
  });
}

export default async function handler(req, res) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(req.query?.day) ? req.query.day : new Date().toISOString().slice(0, 10);
  const category = String(req.query?.category || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
  const words = wordsOf(category);

  const facts = fromBank(words.map(matcher), rng(`${day}|${category}`));
  let reached = true;
  if (words.length && facts.length < 4) {
    try {
      const more = await fromArticles(words.join(' '));
      facts.push(...more.filter((m) => !facts.some((f) => f.title === m.title)).slice(0, WANT - facts.length));
    } catch { reached = false; }
  }
  if (!facts.length) return sendUncached(res, reached ? 404 : 502, { error: reached ? 'nothing-found' : 'Wikipedia could not be reached.' });
  // Keep a short list only briefly if the live lookup failed, so it gets another try.
  return reached ? sendCached(res, { day, category, facts }, 86400, 86400) : sendCached(res, { day, category, facts }, 300, 0);
}
