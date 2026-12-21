// Local development only (added by dev/serve.py, never deployed). Runs the functions in
// api/ inside the page, standing in for Vercel. See dev/serve.py.
const real = window.fetch.bind(window);

window.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? input, window.location.href);
  // lib/http.js sets a User-Agent; the page's own requests (Supabase) never do.
  if (init?.headers?.['User-Agent']) return real(`/__proxy?u=${encodeURIComponent(url.href)}`, { headers: { 'X-Dev-Proxy': '1' }, signal: init.signal });
  if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return real(input, init);

  const { default: handler } = await import(`/__src${url.pathname}.js`);
  const headers = new Headers({ 'Content-Type': 'application/json' });
  let status = 200, body = '';
  const res = {
    setHeader: (k, v) => { headers.set(k, v); return res; },
    status: (s) => { status = s; return res; },
    json: (data) => { body = JSON.stringify(data); return res; },
  };
  // Set localStorage["dev:headers"] to try the location headers Vercel adds.
  const fake = JSON.parse(localStorage.getItem('dev:headers') || '{}');
  await handler({ method: 'GET', query: Object.fromEntries(url.searchParams), headers: fake }, res);
  return new Response(body, { status, headers });
};
