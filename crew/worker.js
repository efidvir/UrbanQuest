// The crew server for Udi's sound check (riddle/soundcheck.js).
//
// One room per crew code. Each phone opens a WebSocket to /room/<code>?id=<its own id> and keeps one small
// JSON object current, its "presence": when it came in, the deal it plays and its own knobs. The room
// tells every phone who is here and passes on every change. It decides nothing about the game: the phones
// do that between them, so the room only needs to be fair and quick.
//
//   to the room:    {"t": "p", "p": {...}}      this phone's whole presence, as it is now
//                   {"t": "ping"}               keeps the connection open
//   from the room:  {"t": "welcome", "id": "...", "peers": [{"id": "...", "p": {...}}, ...]}
//                   {"t": "peer", "id": "...", "p": {...}}      a phone joined or changed
//                   {"t": "left", "id": "..."}                  a phone left
//
// A phone keeps its id for the whole visit, so after a dropped connection or a reload it comes back as
// the same phone, and its place in the game is still there.

// Pages allowed to open a room: the riddle pages, and a page served from this computer while testing.
const ALLOWED = [/^https:\/\/efidvir\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/]
const MAX_PHONES = 20
const MAX_BYTES = 4096
const MAX_PER_SECOND = 60

export class CrewRoom {
  constructor(state) {
    this.state = state
    this.phones = new Map()   // id -> {ws, p, n, since}
  }

  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', {status: 426})
    const url = new URL(req.url)
    const id = (url.searchParams.get('id') || '').replace(/[^a-z0-9]/gi, '').slice(0, 24) || crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    if (this.phones.size >= MAX_PHONES && !this.phones.has(id)) return new Response('The crew is full', {status: 429})
    // The same phone again (a reload, or a dropped connection the room hasn't noticed yet): the new
    // connection takes over.
    const old = this.phones.get(id)
    if (old) {
      this.phones.delete(id)
      try { old.ws.close(4000, 'replaced') } catch (e) { /* already closed */ }
    }
    const [client, server] = Object.values(new WebSocketPair())
    server.accept()
    const me = {ws: server, p: {}, n: 0, since: Date.now()}
    this.phones.set(id, me)
    server.send(JSON.stringify({t: 'welcome', id, peers: [...this.phones].filter(([k]) => k !== id).map(([k, v]) => ({id: k, p: v.p}))}))
    this.tell({t: 'peer', id, p: {}}, id)
    server.addEventListener('message', (e) => {
      const now = Date.now()
      if (now - me.since > 1000) {
        me.since = now
        me.n = 0
      }
      if (++me.n > MAX_PER_SECOND) return
      if (typeof e.data !== 'string' || e.data.length > MAX_BYTES) return
      let m
      try { m = JSON.parse(e.data) } catch (err) { return }
      if (!m || m.t !== 'p' || !m.p || typeof m.p !== 'object' || Array.isArray(m.p)) return
      me.p = m.p
      this.tell({t: 'peer', id, p: me.p}, id)
    })
    const bye = () => {
      if (this.phones.get(id) !== me) return
      this.phones.delete(id)
      this.tell({t: 'left', id}, id)
    }
    server.addEventListener('close', bye)
    server.addEventListener('error', bye)
    return new Response(null, {status: 101, webSocket: client})
  }

  // To every phone in the room but one.
  tell(msg, except) {
    const text = JSON.stringify(msg)
    for (const [k, v] of this.phones) {
      if (k === except) continue
      try { v.ws.send(text) } catch (e) { /* that phone has gone; its close event tidies up */ }
    }
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const m = url.pathname.match(/^\/room\/([A-Za-z]{4,8})$/)
    if (!m) return new Response("Udi's sound check: the crew server is running.", {headers: {'content-type': 'text/plain; charset=utf-8'}})
    const origin = req.headers.get('Origin')
    if (origin && !ALLOWED.some((re) => re.test(origin))) return new Response('Not from the riddle page', {status: 403})
    return env.ROOMS.get(env.ROOMS.idFromName(m[1].toUpperCase())).fetch(req)
  },
}
