import { h } from '../dom.js';
import { newsFeed, LIST_FIELDS, LIST_DEFAULTS } from '../newsfeed.js';
import { getHome, findHome } from '../place.js';

// General and local news through /api/news. Local news follows the weather widget's
// location unless a town is typed in settings.
const TOPICS = [
  ['world', 'Global news'], ['us', 'U.S. news'], ['business', 'Business'], ['politics', 'Politics'], ['sports', 'Sports'],
  ['top', 'Top stories'], ['local', 'Local news'], ['tech', 'Technology'], ['science', 'Science'], ['health', 'Health'], ['culture', 'Culture'],
];
// Same ids as SPORTS in api/news.js.
const SPORTS = [
  ['football', 'Football (NFL)'], ['college', 'College football'], ['soccer', 'Soccer'], ['running', 'Running'],
  ['basketball', 'Basketball'], ['baseball', 'Baseball'], ['hockey', 'Hockey'], ['tennis', 'Tennis'], ['golf', 'Golf'],
  ['f1', 'Formula 1'], ['cycling', 'Cycling'], ['boxing', 'Boxing and MMA'], ['cricket', 'Cricket'], ['rugby', 'Rugby'],
];

// Topics as tiles to highlight; the sports appear once Sports is on.
function topicTiles(field) {
  const tile = (key) => { const el = field(key); el.classList.add('topic'); return el; };
  const set = (label, keys) => h('fieldset', {}, h('legend', {}, label), h('div', { class: 'topic-grid' }, ...keys.map(tile)));
  const topics = set('News', TOPICS.map(([id]) => `t_${id}`));
  const sports = set('Which sports? (none: the main sports headlines)', SPORTS.map(([id]) => `sp_${id}`));
  const on = topics.querySelector('[name="s_t_sports"]');
  const show = () => { sports.hidden = !on.checked; };
  on.addEventListener('change', show);
  show();
  return h('div', { class: 'topics' }, topics, sports);
}

const townOf = (widget) => {
  if (widget.settings.town) return widget.settings.town;
  const home = getHome();
  return home?.name ? [home.name, (home.region || '').split(',')[0]].filter(Boolean).join(', ') : '';
};

export default {
  type: 'news',
  cache: ['items', 'key', 'at'],
  title: 'News',
  description: 'Top and local headlines, plus topics and keywords you pick.',
  defaultSize: 'large',
  defaults: {
    ...Object.fromEntries(TOPICS.map(([id]) => [`t_${id}`, id === 'top' || id === 'local'])),
    ...Object.fromEntries(SPORTS.map(([id]) => [`sp_${id}`, false])),
    town: '', follow: '', ...LIST_DEFAULTS,
  },
  fields: [
    ...TOPICS.map(([id, label]) => ({ key: `t_${id}`, label, type: 'checkbox' })),
    ...SPORTS.map(([id, label]) => ({ key: `sp_${id}`, label, type: 'checkbox' })),
    { key: 'town', label: 'Town for local news (blank: same as the weather)', type: 'text' },
    { key: 'follow', label: 'Also follow (up to 4 keywords, separated by commas)', type: 'text' },
    ...LIST_FIELDS,
  ],
  setup: {
    title: 'What news interests you?',
    hint: 'Pick as many as you like. You can change them later in the widget’s settings.',
    start: { t_top: false, t_local: false },
    build: topicTiles,
    check: (s) => (TOPICS.some(([id]) => s[`t_${id}`]) ? '' : 'Pick at least one topic.'),
  },
  editor: (field) => ({ el: h('div', { class: 'fields' }, topicTiles(field), ...['town', 'follow', ...LIST_FIELDS.map((f) => f.key)].map(field)) }),
  initialState: () => ({ items: [], key: '', at: 0 }),

  render(body, widget, api) {
    const s = widget.settings;
    const feed = newsFeed(body, widget, api, {
      what: 'the news',
      nothing: s.t_local ? 'Set your town in this widget’s settings or in the weather widget.' : 'Pick at least one topic in settings.',
      url: () => {
        const town = s.t_local ? townOf(widget) : '';
        const topics = TOPICS.map(([id]) => id).filter((id) => s[`t_${id}`] && (id !== 'local' || town));
        if (!topics.length && !s.follow) return null;
        const q = new URLSearchParams({ topics: topics.join(',') });
        const sports = s.t_sports ? SPORTS.map(([id]) => id).filter((id) => s[`sp_${id}`]) : [];
        if (sports.length) q.set('sports', sports.join(','));
        if (town) q.set('place', town);
        if (s.follow) q.set('q', s.follow);
        return `/api/news?${q}`;
      },
    });
    if (s.t_local && !townOf(widget)) findHome();
    document.addEventListener('homechange', feed.refresh);
    return () => { feed.stop(); document.removeEventListener('homechange', feed.refresh); };
  },
};
