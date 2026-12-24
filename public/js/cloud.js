// Supabase connection (accounts, the synced board, the daily checklist log), using plain fetch.
//
// The URL and *publishable* key below are meant to be public: they only let a browser
// ask Supabase for things. What a signed-in person can read or write is decided by the
// row-level security policies on each table (see supabase/migrations). Never put the
// secret / service-role key in this folder.
const SUPABASE_URL = 'https://wnarkvuimznkopzhjwle.supabase.co';
const SUPABASE_KEY = 'sb_publishable_lzBqVbZ3fe28rfNonKbDzQ_uDLtBEMD';
const SESSION_KEY = 'morningboard:session';

let session = load();

function load() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; }
}
function store(s) {
  session = s;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* storage blocked: signed in for this visit only */ }
  document.dispatchEvent(new CustomEvent('cloudchange'));
}

function fromAuth(data) {
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    user: { id: data.user?.id, email: data.user?.email },
  };
}

async function authRequest(path, body) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || data.message || `Sign-in failed (${res.status})`);
  return data;
}

let refreshing = null;
async function token() {
  if (!session) return null;
  if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
  refreshing ||= authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token })
    .then((data) => { store(fromAuth(data)); return session.access_token; })
    .catch((err) => {
      // A rejected refresh token means the sign-in is over; a network error keeps it.
      if (/invalid|not found|revoked|expired/i.test(err.message)) store(null);
      throw err;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function rest(path, { method = 'GET', body, prefer } = {}) {
  const t = await token();
  if (!t) throw new Error('Not signed in');
  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${t}` };
  if (body) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Supabase error ${res.status}`);
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

// "sam" is short for "sam@gmail.com"; other addresses are typed in full.
const address = (name) => (name.includes('@') ? name : `${name}@gmail.com`);

// Where a confirmation link lands: /#access_token=…&type=signup or /#error=…. The tokens
// are dropped, not used: signing in from a link would let someone else's link attach this
// board to their account. Returns a message to show, or ''.
export function linkMessage() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.has('access_token') && !p.has('error_description')) return '';
  history.replaceState(null, '', location.pathname + location.search);
  return p.get('error_description') ? 'That link has expired or was already used. Try signing in.' : 'Email confirmed. Sign in from Settings to sync your board.';
}

export const cloud = {
  get user() { return session?.user || null; },
  signedIn: () => !!session,

  // name: an email address, or the part before @gmail.com.
  async signIn(name, password) {
    store(fromAuth(await authRequest('token?grant_type=password', { email: address(name), password })));
  },

  // Returns true when Supabase wants the address confirmed first (an email is sent).
  async signUp(email, password) {
    const data = await authRequest(`signup?redirect_to=${encodeURIComponent(location.origin)}`, { email, password });
    if (data.access_token) { store(fromAuth(data)); return false; }
    return true;
  },

  async signOut() {
    const t = session?.access_token;
    store(null);
    if (t) {
      fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${t}` } }).catch(() => {});
    }
  },

  // ---- the synced board (see sync.js) ----
  boardIndex: () => rest('board_data?select=key,updated_at'),
  boardItems: (keys) => rest(`board_data?select=key,value,updated_at${keys && keys.length < 40 ? `&key=in.(${encodeURIComponent(keys.map((k) => `"${k}"`).join())})` : ''}`),
  saveBoardItems: (user_id, items) => rest('board_data?on_conflict=user_id,key&select=key,updated_at', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=representation',
    body: items.map(({ key, value }) => ({ user_id, key, value })),
  }),

  // ---- daily checklist log ----
  // Rows: { day: 'YYYY-MM-DD', task, done }.
  async checklistLog(fromDay) {
    const q = `checklist_log?select=day,task,done&day=gte.${encodeURIComponent(fromDay)}&order=day.desc`;
    return rest(q);
  },

  async saveChecklist(rows) {
    if (!rows.length) return;
    const user_id = session?.user?.id;
    const now = new Date().toISOString();
    await rest('checklist_log?on_conflict=user_id,day,task', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: rows.map((r) => ({ user_id, day: r.day, task: r.task, done: r.done, updated_at: now })),
    });
  },
};
