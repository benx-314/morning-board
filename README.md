# Morning Board

A one-page dashboard of widgets for a morning brief and an evening day debrief.
Add, remove, drag to reorder, resize and configure widgets; your layout is saved in
your browser.

See [CLAUDE.md](CLAUDE.md) for the stack, APIs, environment variables and workflow.

## Run locally
The front end is static files in `public/`:

```bash
python3 -m http.server 4173 -d public
```

Then open http://localhost:4173. (Once the `/api` functions land, `node dev-server.js`
will run both; that needs Node.js 20+.)
