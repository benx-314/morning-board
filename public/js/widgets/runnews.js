import { newsFeed, LIST_FIELDS, LIST_DEFAULTS } from '../newsfeed.js';

// Running news from RSS feeds, fetched through /api/running-news (see api/running-news.js).
const SOURCES = [
  ['letsrun', 'LetsRun (pro racing)'],
  ['canrun', 'Canadian Running'],
  ['irunfar', 'iRunFar (trail & ultra)'],
  ['rw', "Runner's World (training & gear)"],
];

export default {
  type: 'runnews',
  cache: ['items', 'key', 'at'],
  title: 'Running news',
  description: 'Latest headlines from running and racing sites.',
  defaultSize: 'medium',
  defaults: { src_letsrun: true, src_canrun: true, src_irunfar: true, src_rw: false, ...LIST_DEFAULTS },
  fields: [...SOURCES.map(([id, label]) => ({ key: `src_${id}`, label, type: 'checkbox' })), ...LIST_FIELDS],
  initialState: () => ({ items: [], key: '', at: 0 }),

  render(body, widget, api) {
    return newsFeed(body, widget, api, {
      what: 'running news',
      nothing: 'Pick at least one source in settings.',
      url: () => {
        const ids = SOURCES.map(([id]) => id).filter((id) => widget.settings[`src_${id}`]);
        return ids.length ? `/api/running-news?sources=${ids.join(',')}` : null;
      },
    }).stop;
  },
};
