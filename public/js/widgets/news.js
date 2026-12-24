import { newsFeed, COUNT_FIELD } from '../newsfeed.js';
import { getHome, findHome } from '../place.js';

// General and local news through /api/news. Local news follows the weather widget's
// location unless a town is typed in settings.
const TOPICS = [
  ['top', 'Top stories'], ['local', 'Local news'], ['world', 'World'], ['us', 'US'], ['business', 'Business'],
  ['tech', 'Technology'], ['science', 'Science'], ['health', 'Health'], ['sports', 'Sports'], ['culture', 'Culture'],
];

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
  defaults: { ...Object.fromEntries(TOPICS.map(([id]) => [`t_${id}`, id === 'top' || id === 'local'])), town: '', follow: '', count: '8' },
  fields: [
    ...TOPICS.map(([id, label]) => ({ key: `t_${id}`, label, type: 'checkbox' })),
    { key: 'town', label: 'Town for local news (blank: same as the weather)', type: 'text' },
    { key: 'follow', label: 'Also follow (up to 4 keywords, separated by commas)', type: 'text' },
    COUNT_FIELD,
  ],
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
