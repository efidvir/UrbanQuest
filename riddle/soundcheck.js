// Udi's sound check: a riddle for the whole crew (riddles/soundcheck.json, "type": "soundcheck").
//
// Every phone opens the riddle. One phone starts a crew and the others join with its code; once everyone
// is in, someone presses Start and the orchestra's instruments are dealt out between the phones: eight
// instruments shared out when there are fewer than eight phones, one each from eight phones on. Each phone
// tunes its own instruments' Amp, Freq and Time. The shared monitor, an oscilloscope over a spectrum, draws
// every instrument's piece of the answer, and when every instrument holds green it locks and shows the word
// to enter in TravelQuest. The sound is an orchestra tuning up: an oboe gives the A, and every instrument
// beats against it until it's in tune (real recordings from VSCO 2 Community Edition, public domain, in
// audio/).
//
// The phones keep each other up to date through the crew server (crew/worker.js), named in the riddle file
// as sound.server. Each phone keeps one small object current there: when it came in, the deal it plays and
// its own knobs. A deal is made once, by whoever presses Start, and every phone copies the deal it plays,
// so the deal outlives the phone that made it. Without a server, one phone plays the whole orchestra.
//
// The riddle file keeps the answer's strokes lightly encoded (sound.score), so the word can't be read off it.
//
// The riddle page creates it with its own helpers: createSoundCheck({$, t, get, L, esc, show, keepAwake,
// letSleep, params, lang: () => lang, riddle: () => riddle}). Nothing runs until the riddle starts.
export const createSoundCheck = (page) => {
  const {$, t, get, L, esc, show, keepAwake, letSleep, params} = page
  const curLang = () => page.lang()
  const curRiddle = () => page.riddle()
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const REST = -3.9   // the spectrum's noise floor, just under the letters (whose y runs from -3 to 3)
  const KEYS = ['A', 'F', 'T']
  const RANGE = {A: [0, 1], F: [-1, 1], T: [-1, 1]}
  const TOL = 0.07
  const HOLD_MS = 1500
  const ORCH = 8      // the smallest orchestra; fewer phones share it out, from eight phones on each plays one
  const PHOS = '#9dffd0'
  const GLASS = '#040c0a'
  const rnd = (a, b) => a + Math.random() * (b - a)
  const r3 = (x) => Math.round(x * 1000) / 1000
  const $$ = (sel) => document.querySelector(sel)

  // A small seeded random, so a word and a crew size always come out the same on every phone.
  const seeded = (seed) => () => {
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const colourOf = (i) => `hsl(${Math.round((28 + i * 137.508) % 360)} 82% ${i % 2 ? 72 : 63}%)`
  // The orchestra, one instrument a channel: its name in English and Hebrew, the octave it holds its A in
  // (0 is the oboe's A), its tone, and its seat on the stage from left (-1) to right (1). The families are
  // mixed, so the eight instruments of a small crew already sound like an orchestra.
  const INSTR = [
    ['Violins I', "כינורות א'", 0, 'string', -0.65], ['Cellos', "צ'לו", -1, 'string', 0.45], ['Flutes', 'חלילים', 1, 'flute', -0.15],
    ['Horns', 'קרנות', -1, 'horn', -0.45], ['Clarinets', 'קלרינטים', 0, 'clarinet', -0.05], ['Basses', 'קונטרבסים', -3, 'string', 0.7],
    ['Trumpets', 'חצוצרות', 0, 'brass', 0.25], ['Violas', 'ויולות', 0, 'string', 0.2], ['Bassoons', 'בסונים', -2, 'reed', 0.1],
    ['Violins II', "כינורות ב'", 0, 'string', -0.35], ['Trombones', 'טרומבונים', -2, 'brass', 0.45], ['Piccolo', 'פיקולו', 2, 'flute', -0.25],
    ['Tuba', 'טובה', -3, 'horn', 0.6], ['Oboes', 'אבובים', 0, 'reed', 0.05], ['Horns II', "קרנות ב'", -1, 'horn', -0.55],
    ['Alto flute', 'חליל אלט', 0, 'flute', -0.2], ['Cor anglais', 'קרן אנגלית', -1, 'reed', 0.1], ['Bass clarinet', 'קלרינט בס', -2, 'clarinet', 0],
    ['Solo violin', 'כינור סולו', 1, 'string', -0.5], ['Contrabassoon', 'קונטרבסון', -3, 'reed', 0.2], ['Bass trombone', 'טרומבון בס', -2, 'brass', 0.5],
    ['Solo cello', "צ'לו סולו", -1, 'string', 0.35], ['Sopranos', 'סופרנים', 0, 'voice', -0.5], ['Altos', 'אלטים', 0, 'voice', -0.2],
    ['Tenors', 'טנורים', -1, 'voice', 0.2], ['Bass voices', 'קולות בס', -2, 'voice', 0.5], ['Organ', 'עוגב', -1, 'organ', 0],
    ['Flutes II', "חלילים ב'", 1, 'flute', -0.05], ['Timpani', 'טימפני', -2, 'timp', 0], ['Euphonium', 'אופוניום', -1, 'horn', 0.4],
  ].map(([en, he, oct, tone, pan]) => ({en, he, oct, tone, pan}))
  // A small picture of each instrument beside its name, for players who don't know the names: 24 x 24, drawn
  // with lines in the current colour. ICON_OF gives each instrument's picture, in INSTR's order.
  const ICONS = {
    // Violin (and viola): the body with its waist, the fingerboard and scroll, on the diagonal, with the bow.
    violin: '<g transform="rotate(42 12 12)"><path d="M12 9.6c-2.4 0-3.7 1.1-3.3 2.7.3 1.1 1 1.4 1 2.3s-1.5 1.4-1.5 3.6c0 2.4 1.8 3.4 3.8 3.4s3.8-1 3.8-3.4c0-2.2-1.5-2.7-1.5-3.6s.7-1.2 1-2.3c.4-1.6-.9-2.7-3.3-2.7z"/><path d="M12 2.2v15.2M10.6 18.4h2.8"/></g><path d="M3.2 15.4 15.6 3"/>',
    // Cello (and double bass): upright, a bigger body, the scroll on top and the spike it stands on.
    cello: '<path d="M12 6.4c-3 0-4.4 1.4-4 3.4.3 1.3 1.2 1.7 1.2 2.7S7.4 14.2 7.4 16.8c0 2.8 2.2 4 4.6 4s4.6-1.2 4.6-4c0-2.6-1.8-3.3-1.8-4.3s.9-1.4 1.2-2.7c.4-2-1-3.4-4-3.4z"/><path d="M12 1.4v15M10.5 17.6h3M12 20.8v2.4"/>',
    // Flute: a long tube with keys, held on the diagonal.
    flute: '<path d="M2.6 17.6 20.8 6.4"/><path d="M1.9 16.4l1.4 2.4M20.1 5.2l1.4 2.4"/><circle cx="8" cy="14.3" r=".9"/><circle cx="11" cy="12.4" r=".9"/><circle cx="14" cy="10.6" r=".9"/><circle cx="17" cy="8.7" r=".9"/>',
    // Piccolo: the same, short.
    piccolo: '<path d="M6 15.6 18 8.4"/><path d="M5.4 14.4l1.3 2.3M17.4 7.2l1.3 2.3"/><circle cx="10.5" cy="12.9" r=".9"/><circle cx="13.6" cy="11" r=".9"/>',
    // Clarinet: a straight tube, the mouthpiece on top and a wide bell below.
    clarinet: '<path d="M11 1.6h2l.3 3.2M10.7 4.8h2.6M10.9 4.8V17.6M13.1 4.8V17.6M10.9 17.6 8.6 22.2h6.8l-2.3-4.6"/><circle cx="12" cy="8.6" r=".7"/><circle cx="12" cy="11.6" r=".7"/><circle cx="12" cy="14.6" r=".7"/>',
    // Oboe (and cor anglais): slimmer, a double reed on top, a small bell.
    oboe: '<path d="M12 1.2v3M11.2 4.2h1.6M11.2 4.2 10.8 19M12.8 4.2l.4 14.8M10.8 19l-1 3h4.4l-1-3"/><circle cx="12" cy="9" r=".6"/><circle cx="12" cy="12.4" r=".6"/><circle cx="12" cy="15.8" r=".6"/>',
    // Bassoon: a tall double tube with the bent pipe the player blows into.
    bassoon: '<path d="M11.6 1.6h4v18.2a2 2 0 0 1-4 0z"/><path d="M13.6 1.6v18.2"/><path d="M11.6 10.4C8.6 10 6.4 8 5.4 4.6L4 4.9"/>',
    // French horn: the round coil of tubing, its wide flared bell and the mouthpiece.
    horn: '<circle cx="9.2" cy="9.4" r="6.2"/><circle cx="9.2" cy="9.4" r="2.8"/><path d="M12.4 14.7c1.9 1.4 3 3.2 3.2 7.1M14.5 12.6c1.4 1.9 3.2 3 7.1 3.2M15.6 21.8c2.9.6 6.8-3.3 6.2-6.2M4.6 5.2 2 3.4"/>',
    // Trumpet: mouthpiece, three valves, the loop of tubing and the bell.
    trumpet: '<path d="M1.6 9.4h13.4M15 9.4l6.2-3.6v9.4L15 11.6M4.6 9.4v4h10.4V9.4"/><path d="M7 9.4V6.4M9.8 9.4V6.4M12.6 9.4V6.4M6.2 6.2h1.6M9 6.2h1.6M11.8 6.2h1.6"/>',
    // Trombone: the long slide and the bell.
    trombone: '<path d="M7.4 8.4H21a2.2 2.2 0 0 1 0 4.4H8.6M7.4 8.4 2 4.4v8.8L7.4 9.6M8.6 12.8v2.2M5.2 15.6h5"/>',
    // Tuba (and euphonium): a wide bell on top, a deep bow below, the valves on its side.
    tuba: '<path d="M7.2 2.6h11.6M8 2.6c1.6 2.2 2.6 4.4 2.6 7.4v7.6a2.6 2.6 0 0 0 5.2 0V10c0-3 1-5.2 2.6-7.4"/><path d="M10.6 11.6H6.4M6.4 9.6v6M4.4 9.6v6M4.4 12.6H2.2"/>',
    // A choir voice: a singer and a note.
    voice: '<circle cx="9" cy="8.2" r="3.6"/><path d="M2.6 21.6c0-4.4 2.8-6.6 6.4-6.6s6.4 2.2 6.4 6.6"/><path d="M19.4 12.2V3.2l2.6 1.4"/><ellipse cx="17.8" cy="12.4" rx="1.7" ry="1.3"/>',
    // Organ: a row of pipes on the console.
    organ: '<path d="M3 21.6h18M4.6 21.6V11M8.3 21.6V6.4M12 21.6V2.6M15.7 21.6V6.4M19.4 21.6V11"/><path d="M3.8 16.4h1.6M7.5 16.4h1.6M11.2 16.4h1.6M14.9 16.4h1.6M18.6 16.4h1.6"/>',
    // Timpani: the kettle drum and its two sticks.
    timpani: '<ellipse cx="12" cy="11" rx="8.6" ry="2.4"/><path d="M3.4 11c.4 5.4 4 8.4 8.6 8.4s8.2-3 8.6-8.4M7.4 18.2 6 22M16.6 18.2 18 22M5.4 2.6l4.2 6.6M18.6 2.6l-4.2 6.6"/><circle cx="4.9" cy="2" r="1.3"/><circle cx="19.1" cy="2" r="1.3"/>',
  }
  const ICON_OF = ['violin', 'cello', 'flute', 'horn', 'clarinet', 'cello', 'trumpet', 'violin', 'bassoon', 'violin', 'trombone', 'piccolo', 'tuba', 'oboe', 'horn',
    'flute', 'oboe', 'clarinet', 'violin', 'bassoon', 'trombone', 'cello', 'voice', 'voice', 'voice', 'voice', 'organ', 'flute', 'timpani', 'tuba']
  const iconOf = (i) => `<svg class="sc-ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[ICON_OF[i % ICON_OF.length]]}</svg>`
  // Split the answer into C channels. Every channel gets single strokes from all over the word: two
  // strokes of one letter go to different channels whenever there are enough channels, and while there
  // are enough peaks and waveform pieces, every channel gets both. So no colour makes a whole letter, and
  // one channel on its own (a player's Mine view) shows only scattered pieces.
  const splitWord = (wd, C) => {
    const S = wd.strokes.length
    C = Math.max(1, Math.min(C, S))
    if (C === 1) return [wd.strokes.slice()]
    const rand = seeded(wd.s + C * 7919)
    const shuffle = (a) => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        ;[a[i], a[j]] = [a[j], a[i]]
      }
      return a
    }
    const peaks = wd.strokes.filter((s) => s.kind === 'peak')
    const waves = wd.strokes.filter((s) => s.kind === 'wave')
    // Every channel gets `base` strokes, and `extra` of them one more.
    const base = Math.floor(S / C)
    const extra = S % C
    const peaksIn = (g) => g.filter((o) => o.kind === 'peak').length
    // Strokes of one letter on one channel cost a lot, of neighbouring letters a little.
    const clash = (g, st) => g.reduce((sum, o) => {
      const d = Math.abs(o.li - st.li)
      return sum + (d === 0 ? 20 : d === 1 ? 4 : 0)
    }, 0)
    const attempt = () => {
      const groups = Array.from({length: C}, () => [])
      ;[...shuffle(peaks.slice()), ...shuffle(waves.slice())].forEach((st, n) => {
        const short = groups.reduce((sum, g) => sum + Math.max(0, base - g.length), 0)
        const over = groups.filter((g) => g.length > base).length
        let best = -1
        let bestCost = Infinity
        groups.forEach((g, gi) => {
          if (S - n <= short ? g.length >= base : g.length >= base + (over < extra ? 1 : 0)) return
          let cost = g.length * 2 + rand() * 1.5 + clash(g, st)
          const p = peaksIn(g)
          if (st.kind === 'peak') cost += p * 9
          else if (g.length === p) cost -= 7   // this channel has nothing on the scope yet
          if (cost < bestCost) { bestCost = cost; best = gi }
        })
        groups[best].push(st)
      })
      return groups
    }
    // A few tries; keep the one with the fewest strokes of one letter together.
    let best = null
    let bestScore = Infinity
    for (let n = 0; n < 24; n++) {
      const groups = attempt()
      let score = 0
      for (const g of groups) {
        g.forEach((st, j) => { score += clash(g.slice(j + 1), st) })
        const p = peaksIn(g)
        if (g.length > 1 && (!p || p === g.length)) score += 15
      }
      if (score < bestScore) { bestScore = score; best = groups }
    }
    best.forEach((g) => g.sort((a, b) => a.key - b.key))
    return best
  }

  // ---------- Words on the sound desk ----------
  const S = {
    en: {
      openDesk: 'To the sound desk',
      title: 'The sound desk',
      crewH: 'Your crew',
      how: 'One phone starts a crew. Everyone else joins with its code. Press Start once the whole crew is in.',
      newCrew: 'Start a crew',
      or: 'or join a crew',
      codePh: 'Code',
      join: 'Join',
      codeL: 'Crew code',
      share: 'Share',
      copied: 'Link copied',
      connecting: 'Connecting to the crew…',
      offline: "The crew server can't be reached right now.",
      solo: 'This phone plays the whole orchestra.',
      playAlone: 'Play alone',
      leave: 'Leave this crew',
      phoneN: (n) => `Phone ${n}`,
      you: 'you',
      youShort: 'You',
      sum: (n, C) => `${n} ${n === 1 ? 'phone' : 'phones'} · ${C} instruments · ${n === 1 ? 'all of them on this phone' : Math.floor(C / n) === Math.ceil(C / n) ? `${C / n} each` : `${Math.floor(C / n)}–${Math.ceil(C / n)} each`}`,
      start: (n) => (n <= 1 ? 'Start alone' : `Everyone's in · start with ${n}`),
      outside: (n) => `A game is on with ${n} ${n === 1 ? 'phone' : 'phones'}, without this one.`,
      dealAgain: 'Deal again',
      quiet: (ns) => (ns.length === 1 ? `Phone ${ns[0]} has gone quiet. Tap its blinking strip on top, or here, to take over its instruments.` : `Phones ${ns.join(', ')} have gone quiet. Tap a blinking strip on top, or here, to take over their instruments.`),
      takeOver: 'Take over',
      moved: 'Your instruments moved to another phone while this one was away. Deal again to get a share of them back.',
      asleep: 'not answering',
      backToDesk: 'Back to the sound desk',
      joined: (k) => `${k} more ${k === 1 ? 'phone is' : 'phones are'} here. Deal again to bring them in.`,
      soundOn: 'Sound on',
      soundOff: 'Sound off',
      monitor: 'The shared monitor',
      hears: 'What this phone shows and plays',
      A: 'Amp', F: 'Freq', T: 'Time', mine: 'Mine', all: 'All', others: 'Others', mineOnly: 'Mine only', othersOnly: 'Others only',
      green: (g, n) => `${g} of ${n} green`, hold: 'All green · hold it', locked: 'Locked · read the word',
    },
    he: {
      openDesk: 'לשולחן הסאונד',
      title: 'שולחן הסאונד',
      crewH: 'הקבוצה שלכם',
      how: 'טלפון אחד פותח קבוצה, וכל השאר מצטרפים עם הקוד שלה. כשכל הקבוצה בפנים לוחצים "מתחילים".',
      newCrew: 'פותחים קבוצה',
      or: 'או מצטרפים לקבוצה',
      codePh: 'קוד',
      join: 'מצטרפים',
      codeL: 'קוד הקבוצה',
      share: 'שיתוף',
      copied: 'הקישור הועתק',
      connecting: 'מתחברים לקבוצה…',
      offline: 'אי אפשר להתחבר לשרת הקבוצות כרגע.',
      solo: 'הטלפון הזה מנגן את כל התזמורת.',
      playAlone: 'משחקים לבד',
      leave: 'יוצאים מהקבוצה',
      phoneN: (n) => `טלפון ${n}`,
      you: 'אני',
      youShort: 'אני',
      sum: (n, C) => `${n === 1 ? 'טלפון אחד' : `${n} טלפונים`} · ${C} כלים · ${n === 1 ? 'כולם בטלפון הזה' : Math.floor(C / n) === Math.ceil(C / n) ? `${C / n} לכל טלפון` : `${Math.floor(C / n)}–${Math.ceil(C / n)} לכל טלפון`}`,
      start: (n) => (n <= 1 ? 'מתחילים לבד' : `כולם כאן · מתחילים עם ${n}`),
      outside: (n) => `יש משחק של ${n === 1 ? 'טלפון אחד' : `${n} טלפונים`}, בלי הטלפון הזה.`,
      dealAgain: 'מחלקים מחדש',
      quiet: (ns) => (ns.length === 1 ? `טלפון ${ns[0]} השתתק. הקישו על הרצועה המהבהבת למעלה, או כאן, כדי לקחת את הכלים שלו.` : `טלפונים ${ns.join(', ')} השתתקו. הקישו על רצועה מהבהבת למעלה, או כאן, כדי לקחת את הכלים שלהם.`),
      takeOver: 'לוקחים את הכלים',
      moved: 'הכלים שלכם עברו לטלפון אחר בזמן שהטלפון הזה לא היה כאן. אפשר לחלק מחדש כדי לקבל חלק מהם בחזרה.',
      asleep: 'לא מגיב',
      backToDesk: 'חזרה לשולחן הסאונד',
      joined: (k) => `${k === 1 ? 'עוד טלפון כאן' : `עוד ${k} טלפונים כאן`}. חלקו מחדש כדי להכניס אותם.`,
      soundOn: 'סאונד פועל',
      soundOff: 'סאונד כבוי',
      monitor: 'המסך המשותף',
      hears: 'מה הטלפון הזה מראה ומנגן',
      A: 'עוצמה', F: 'תדר', T: 'זמן', mine: 'שלי', all: 'כולם', others: 'האחרים', mineOnly: 'רק שלי', othersOnly: 'רק האחרים',
      green: (g, n) => `${g} מתוך ${n} ירוקים`, hold: 'כולם ירוקים · החזיקו', locked: 'ננעל · קראו את המילה',
    },
  }
  const s = () => S[curLang()] || S.en

  // ---------- The answer ----------
  // Each stroke in the riddle file: a peak [0, letter, stray, x, height] or a wave [1, letter, stray, x, y, x, y, ...].
  const SCORE_KEY = 'mitzi-knocked-the-coffee'
  const words = {}
  const wordOf = (l) => {
    if (words[l] !== undefined) return words[l]
    words[l] = null
    try {
      const bin = atob(get(curRiddle(), `sound.score.${l}`) || '')
      let text = ''
      for (let i = 0; i < bin.length; i++) text += String.fromCharCode(bin.charCodeAt(i) ^ SCORE_KEY.charCodeAt(i % SCORE_KEY.length))
      const d = JSON.parse(text)
      const strokes = d.k.map((a) => {
        if (a[0] === 0) return {kind: 'peak', li: a[1], f: a[2], x: a[3], h: a[4], key: a[3]}
        const pts = []
        for (let j = 3; j + 1 < a.length; j += 2) pts.push([a[j], a[j + 1]])
        return {kind: 'wave', li: a[1], f: a[2], pts, key: Math.min(...pts.map((p) => p[0])) + 0.01}
      })
      words[l] = {s: d.s, w: d.w, strokes}
    } catch (e) { /* no answer for this language */ }
    return words[l]
  }
  const langsWithWord = () => ['he', 'en'].filter((l) => wordOf(l))
  const instrumentsFor = (l, n) => Math.min(wordOf(l) ? wordOf(l).strokes.length : ORCH, Math.max(ORCH, n))

  // ---------- Knobs ----------
  const offBy = (c, k) => (Math.abs(c[k] - c.goal[k]) < TOL ? 0 : c[k] - c.goal[k])
  const isGreen = (c) => KEYS.every((k) => Math.abs(c[k] - c.goal[k]) < TOL)
  const closeness = (c) => {
    if (isGreen(c)) return 1
    const e = Math.hypot((c.A - c.goal.A) * 1.6, c.F - c.goal.F, c.T - c.goal.T)
    return Math.max(0, Math.min(0.89, 1 - e / 1.1))
  }
  // Knob settings well away from a goal (a quarter of each knob's range at least), so nothing starts in place.
  const scrambleFrom = (g) => KEYS.map((k, j) => {
    const [lo, hi] = RANGE[k]
    let v
    do { v = rnd(lo, hi) } while (Math.abs(v - g[j]) < (hi - lo) * 0.25)
    return r3(v)
  })

  // ---------- The crew room, on the crew server ----------
  // The same calls the game needs from any room: presence(patch), peers(), onPeers(fn).
  const server = () => String(get(curRiddle(), 'sound.server') || '').replace(/\/+$/, '')
  const myId = (() => {
    try {
      let id = sessionStorage.getItem('sc-id')
      if (!id) {
        id = (Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10)).slice(0, 14)
        sessionStorage.setItem('sc-id', id)
      }
      return id
    } catch (e) { return Math.random().toString(36).slice(2, 14) }
  })()
  const crewRoom = (code) => {
    let ws = null
    let alive = false
    let closed = false
    let tries = 0
    let timer = 0
    const others = new Map()
    const mine = {}
    let snap = Object.freeze([])
    let listeners = []
    let connListeners = []
    let queued = false
    const peerOf = (id, p, me) => Object.freeze({peer: id, sameTab: me, kind: 'viewer', presence: p})
    const rebuild = () => { snap = Object.freeze([peerOf(myId, {...mine}, true), ...[...others].map(([id, p]) => peerOf(id, p, false))]) }
    const notify = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        rebuild()
        for (const fn of listeners) fn()
      })
    }
    let dirty = false
    let sendT = 0
    const flush = () => {
      sendT = 0
      if (!dirty || !alive) return
      dirty = false
      try { ws.send(JSON.stringify({t: 'p', p: mine})) } catch (e) { dirty = true }
    }
    const onConn = (v) => { for (const fn of connListeners) fn(v) }
    const retry = () => {
      if (closed) return
      clearTimeout(timer)
      timer = setTimeout(connect, Math.min(8000, 600 * 2 ** tries++))
    }
    const connect = () => {
      if (closed) return
      try { ws = new WebSocket(`${server()}/room/${code}?id=${myId}`) } catch (e) { retry(); return }
      ws.onopen = () => {
        alive = true
        tries = 0
        dirty = true
        flush()
        onConn(true)
      }
      ws.onmessage = (e) => {
        let m
        try { m = JSON.parse(e.data) } catch (err) { return }
        if (!m || typeof m !== 'object') return
        const ok = (p) => (p && typeof p === 'object' && !Array.isArray(p) ? p : {})
        if (m.t === 'welcome' && Array.isArray(m.peers)) {
          others.clear()
          for (const x of m.peers) if (x && typeof x.id === 'string' && x.id !== myId) others.set(x.id, ok(x.p))
        } else if (m.t === 'peer' && typeof m.id === 'string' && m.id !== myId) others.set(m.id, ok(m.p))
        else if (m.t === 'left' && typeof m.id === 'string') others.delete(m.id)
        else return
        notify()
      }
      ws.onclose = (e) => {
        alive = false
        onConn(false)
        if (e.code !== 4000) retry()   // 4000: this phone opened the crew again somewhere else
      }
    }
    const ping = setInterval(() => { if (alive) { try { ws.send('{"t":"ping"}') } catch (e) { /* reconnects on close */ } } }, 25000)
    connect()
    rebuild()
    return {
      code,
      presence: (patch) => {
        for (const [k, v] of Object.entries(patch)) {
          if (v === null) delete mine[k]
          else mine[k] = v
        }
        dirty = true
        if (!sendT) sendT = setTimeout(flush, 33)
        notify()
        return Promise.resolve()
      },
      peers: () => snap,
      onPeers: (fn) => { listeners.push(fn) },
      onConnection: (fn) => { connListeners.push(fn) },
      connected: () => alive,
      close: () => {
        closed = true
        clearInterval(ping)
        clearTimeout(timer)
        listeners = []
        connListeners = []
        try { if (ws) ws.close(1000) } catch (e) { /* already closed */ }
      },
    }
  }

  // ---------- The crew and the deal ----------
  let room = null
  let me = myId
  let joinedAt = Date.now()
  let deal = null
  let outside = null
  let word = null
  let channels = []
  let phones = []
  let myIdx = -1
  let minis = []
  let locked = false
  let lockFade = 0
  let greenSince = 0
  let listen = 'all'
  let running = false
  let ended = false
  let offlineTimer = 0
  // When this phone last heard from each other phone. Every phone sends a heartbeat every few seconds while its
  // screen is on, so a phone that froze, dropped out or locked its screen goes quiet; after QUIET_MS its strip
  // blinks on everyone else's desk, and any teammate can take over its instruments.
  const QUIET_MS = 20000
  const HEARTBEAT_MS = 5000
  const heard = new Map()
  let beat = 0
  let beatTimer = 0

  const okNum = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi
  const tripleOk = (a) => Array.isArray(a) && a.length === 3 && okNum(a[0], 0, 1) && okNum(a[1], -1, 1) && okNum(a[2], -1, 1)
  const validDeal = (d) => !!d && typeof d === 'object' && d.v === 1 && typeof d.id === 'string' && d.id.length < 40 &&
    Number.isInteger(d.gen) && d.gen > 0 && d.gen < 1e6 && okNum(d.at, 0, 1e14) && (d.lang === 'en' || d.lang === 'he') && !!wordOf(d.lang) &&
    Array.isArray(d.order) && d.order.length >= 1 && d.order.length <= 20 && d.order.every((p) => typeof p === 'string' && p.length > 0 && p.length < 64) &&
    new Set(d.order).size === d.order.length && d.C === instrumentsFor(d.lang, d.order.length) &&
    Array.isArray(d.goals) && d.goals.length === d.C && d.goals.every(tripleOk) && Array.isArray(d.start) && d.start.length === d.C && d.start.every(tripleOk) &&
    (d.own === undefined || (Array.isArray(d.own) && d.own.length === d.C && d.own.every((p) => Number.isInteger(p) && p >= 0 && p < d.order.length)))
  const better = (a, b) => !b || a.gen > b.gen || (a.gen === b.gen && (a.at < b.at || (a.at === b.at && a.id < b.id)))
  const peersNow = () => (room ? room.peers().filter((p) => p.presence && p.presence.v === 1) : [])
  const byJoin = (a, b) => (okNum(a.presence.t, 0, 1e14) ? a.presence.t : 0) - (okNum(b.presence.t, 0, 1e14) ? b.presence.t : 0) || (a.peer < b.peer ? -1 : 1)
  const crewOrder = () => peersNow().sort(byJoin).map((p) => p.peer)
  const pickDeal = () => {
    let best = null
    for (const p of peersNow()) {
      const d = p.presence.deal
      if (validDeal(d) && better(d, best)) best = d
    }
    return best
  }
  const rangeOf = (p, C, N) => {
    const from = Math.floor(p * C / N)
    return [from, Math.max(Math.floor((p + 1) * C / N), from + 1)]
  }
  // Which phone (its place in the deal's order) plays instrument i: the instruments are shared out in turn,
  // unless a take-over moved some of them (the deal's `own`).
  const ownerOf = (d, i) => {
    if (d.own) return d.own[i]
    for (let p = 0; p < d.order.length; p++) {
      const [from, to] = rangeOf(p, d.C, d.order.length)
      if (i >= from && i < to) return p
    }
    return d.order.length - 1
  }
  const playedBy = (d, p) => Array.from({length: d.C}, (_, i) => i).filter((i) => ownerOf(d, i) === p)
  // Where every knob of a deal stands now, from this phone and everyone's presence.
  const valuesFor = (d) => {
    if (deal && d.id === deal.id) return channels.map((c) => [r3(c.A), r3(c.F), r3(c.T)])
    const v = d.start.map((x) => x.slice())
    const byPeer = new Map(peersNow().map((p) => [p.peer, p]))
    d.order.forEach((peer, p) => {
      const k = byPeer.get(peer) && byPeer.get(peer).presence.k
      if (!k || k.d !== d.id || !Array.isArray(k.v)) return
      const mine = playedBy(d, p)
      k.v.forEach((tri, j) => { if (j < mine.length && tripleOk(tri)) v[mine[j]] = tri.map(r3) })
    })
    return v
  }
  // The team's language decides the word: the language of the phone that deals, if the riddle has a word in it.
  const dealLang = () => (wordOf(curLang()) ? curLang() : langsWithWord()[0])
  // A new deal. Dealt again with the same language and number of instruments, the game carries on where it
  // stands; otherwise every instrument gets a new goal and a scrambled start.
  const makeDeal = (order, dlang, prev) => {
    const C = instrumentsFor(dlang, order.length)
    const keep = prev && prev.lang === dlang && prev.C === C
    const goals = keep ? prev.goals : Array.from({length: C}, () => [r3(rnd(0.45, 0.85)), r3(rnd(-0.6, 0.6)), r3(rnd(-0.6, 0.6))])
    const start = keep ? valuesFor(prev) : goals.map(scrambleFrom)
    return {v: 1, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), gen: (prev ? prev.gen : 0) + 1, at: Date.now(), lang: dlang, C, order, goals, start}
  }
  const startGame = () => {
    startAudio()
    if (!room) { applyDeal(makeDeal([me], dealLang(), null)); return }
    const order = awake()
    if (!order.includes(me)) order.push(me)
    room.presence({deal: makeDeal(order.slice(0, 20), dealLang(), null)})
  }
  const dealAgain = () => {
    startAudio()
    if (!room) return
    const prev = deal || outside
    const order = awake()
    if (!order.includes(me)) order.push(me)
    room.presence({deal: makeDeal(order.slice(0, 20), prev ? prev.lang : dealLang(), prev)})
  }
  // Take over the instruments of the quiet phones `ps` (places in the deal's order): they move to this phone at
  // their current settings, and everyone else keeps their own. If two teammates tap at once, the first wins.
  const takeOver = (ps) => {
    if (!room || !deal || myIdx < 0) return
    startAudio()
    const own = channels.map((c) => ownerOf(deal, c.i))
    let moved = 0
    own.forEach((p, i) => {
      if (p !== myIdx && ps.includes(p)) {
        own[i] = myIdx
        moved++
      }
    })
    if (!moved) return
    room.presence({deal: {...deal, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), gen: deal.gen + 1, at: Date.now(), start: valuesFor(deal), own}})
  }
  const mineK = () => ({d: deal.id, v: myIdx >= 0 ? phones[myIdx].chans.map((c) => [r3(c.A), r3(c.F), r3(c.T)]) : []})
  const sendMine = () => { if (room && deal && myIdx >= 0) room.presence({k: mineK()}) }
  // A phone is quiet when nothing has come from it for QUIET_MS: it froze, dropped out, or its screen went off.
  const isQuiet = (peer) => peer !== me && heard.has(peer) && performance.now() - heard.get(peer).at > QUIET_MS
  // The phones in the game that still have instruments but have gone quiet. While this phone itself is cut
  // off from the crew it can't tell, so then nobody is.
  const quietOnes = () => (deal && room && room.connected() ? phones.filter((ph) => ph.p !== myIdx && ph.chans.length && isQuiet(ph.peer)).map((ph) => ph.p) : [])
  // The phones to deal in: everyone here who isn't quiet.
  const awake = () => crewOrder().filter((p) => !isQuiet(p))

  const applyDeal = (d) => {
    // The same orchestra (a take-over, or dealing again as it stands) keeps playing; a new one comes in afresh.
    const sameBand = !!deal && deal.lang === d.lang && deal.C === d.C && voices.length === d.C
    deal = d
    outside = null
    word = wordOf(d.lang)
    channels = splitWord(word, d.C).map((strokes, i) => ({
      i, strokes, colour: colourOf(i), name: INSTR[i % INSTR.length][curLang()] || INSTR[i % INSTR.length].en,
      goal: {A: d.goals[i][0], F: d.goals[i][1], T: d.goals[i][2]}, A: d.start[i][0], F: d.start[i][1], T: d.start[i][2],
      lit: -1, live: {A: 0, F: 0, T: 0}, liveOn: {A: false, F: false, T: false},
    }))
    phones = d.order.map((peer, p) => ({peer, p, chans: []}))
    for (const c of channels) phones[ownerOf(d, c.i)].chans.push(c)
    myIdx = d.order.indexOf(me)
    // A phone this one hasn't heard from yet gets the full grace period before it can count as quiet.
    const now = performance.now()
    for (const peer of d.order) if (!heard.has(peer)) heard.set(peer, {sig: '', at: now})
    if (!sameBand) {
      locked = false
      lockFade = 0
      greenSince = 0
      ended = false
    }
    showPart('game')
    renderGame()
    if (!sameBand) rebuildVoices()
    else mix()
    if (room) room.presence({deal: d, k: mineK()})
    if (room) syncOthers()
  }
  // Everyone else's knobs, from their presence.
  const syncOthers = () => {
    if (!deal) return
    const byPeer = new Map(peersNow().map((p) => [p.peer, p]))
    for (const ph of phones) {
      if (ph.p === myIdx) continue
      const k = byPeer.get(ph.peer) && byPeer.get(ph.peer).presence.k
      if (!k || k.d !== deal.id || !Array.isArray(k.v)) continue
      ph.chans.forEach((c, j) => {
        const tri = k.v[j]
        if (!tripleOk(tri)) return
        KEYS.forEach((key, n) => { if (Math.abs(c[key] - tri[n]) > 1e-6) setKnob(c, key, tri[n], true) })
      })
    }
    mix()
  }
  const onRoom = () => {
    if (!room) return
    const now = performance.now()
    for (const p of peersNow()) {
      if (p.peer === me) continue
      const sig = `${p.presence.hb}|${JSON.stringify(p.presence.k || null)}|${p.presence.deal ? p.presence.deal.id : ''}`
      const h = heard.get(p.peer)
      if (!h || h.sig !== sig) heard.set(p.peer, {sig, at: now})
    }
    const best = pickDeal()
    if (best && best.order.includes(me)) {
      if (!deal || best.id !== deal.id) applyDeal(best)
    } else if (best) {
      // A game is on without this phone.
      if (deal) {
        deal = null
        stopVoices()
      }
      outside = best
      showPart('lobby')
    }
    if (deal) syncOthers()
    renderLobby()
    renderCrewNote()
  }

  // ---------- Joining a crew ----------
  const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const newCode = () => Array.from({length: 4}, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('')
  const joinCrew = (code) => {
    code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '')
    if (code.length !== 4) {
      const inp = $$('#sc-code-in')
      inp.focus()
      inp.classList.remove('bad')
      void inp.offsetWidth
      inp.classList.add('bad')
      return
    }
    startAudio()
    leaveCrew()
    joinedAt = Date.now()
    room = crewRoom(code)
    room.presence({v: 1, t: joinedAt})
    room.onPeers(onRoom)
    room.onConnection((up) => {
      clearTimeout(offlineTimer)
      $$('#sc-offline').hidden = true
      if (!up) offlineTimer = setTimeout(() => { if (room && !room.connected()) $$('#sc-offline').hidden = false }, 6000)
      // While this phone itself was cut off it heard nobody, so everyone starts a fresh wait.
      if (up) for (const h of heard.values()) h.at = performance.now()
      renderLobby()
    })
    // The heartbeat: while this phone's screen is on, it tells the crew every few seconds that it's still here.
    clearInterval(beatTimer)
    beatTimer = setInterval(() => { if (room && document.visibilityState === 'visible') room.presence({hb: ++beat}) }, HEARTBEAT_MS)
    offlineTimer = setTimeout(() => { if (room && !room.connected()) $$('#sc-offline').hidden = false }, 6000)
    try { history.replaceState(null, '', withCrew(code)) } catch (e) { /* the address bar keeps its old link */ }
    renderLobby()
  }
  const leaveCrew = () => {
    clearTimeout(offlineTimer)
    clearInterval(beatTimer)
    heard.clear()
    if (room) room.close()
    room = null
    deal = null
    outside = null
    stopVoices()
  }
  const withCrew = (code) => {
    const u = new URL(location.href)
    if (code) u.searchParams.set('crew', code)
    else u.searchParams.delete('crew')
    return u.toString()
  }
  const share = async () => {
    if (!room) return
    const url = withCrew(room.code)
    try {
      if (navigator.share) { await navigator.share({title: L(curRiddle().title), url}); return }
    } catch (e) { return }   // the player closed the share sheet
    try {
      await navigator.clipboard.writeText(url)
      const b = $$('#sc-share')
      b.textContent = s().copied
      setTimeout(() => { b.textContent = s().share }, 1800)
    } catch (e) { /* no clipboard here */ }
  }

  // ---------- Screens ----------
  const showPart = (part) => {
    $$('#sc-lobby').hidden = part !== 'lobby'
    $$('#sc-game').hidden = part !== 'game'
    if (part === 'game') fitCanvas()
  }
  const renderLobby = () => {
    const tt = s()
    const hasServer = !!server()
    $$('#sc-pick').hidden = !hasServer || !!room
    $$('#sc-crew').hidden = !room
    $$('#sc-solo').hidden = hasServer
    if (!room) return
    $$('#sc-code').textContent = room.code
    const ps = peersNow().sort(byJoin)
    $$('#sc-who').replaceChildren(...ps.map((p, n) => {
      const li = document.createElement('li')
      const asleep = isQuiet(p.peer)
      li.classList.toggle('asleep', asleep)
      const dot = document.createElement('i')
      dot.className = 'sc-dot'
      const nm = document.createElement('span')
      nm.className = 'sc-nm' + (p.sameTab ? ' me' : '')
      nm.textContent = tt.phoneN(n + 1) + (p.sameTab ? ` (${tt.you})` : asleep ? ` · ${tt.asleep}` : '')
      li.append(dot, nm)
      return li
    }))
    const n = Math.max(1, ps.filter((p) => !isQuiet(p.peer)).length)
    $$('#sc-sum').textContent = room.connected() ? tt.sum(n, instrumentsFor(dealLang(), n)) : tt.connecting
    $$('#sc-start').textContent = tt.start(n)
    $$('#sc-start').hidden = !!outside
    $$('#sc-outside').hidden = !outside
    if (outside) $$('#sc-outside-t').textContent = tt.outside(outside.order.length)
  }
  // In the game: a phone that went quiet can be taken over, a phone whose instruments moved away can deal
  // again, and so can new phones here. A quiet phone's strip blinks on the desk; tapping it takes it over.
  const renderCrewNote = () => {
    const note = $$('#sc-crew-note')
    if (!deal || !room) { note.hidden = true; return }
    const tt = s()
    const here = new Set(peersNow().map((p) => p.peer))
    const quiet = quietOnes()
    const fresh = awake().filter((p) => !deal.order.includes(p)).length
    document.querySelectorAll('#sc-desk .sc-mgrp').forEach((g) => {
      const p = Number(g.dataset.p)
      g.classList.toggle('gone', !here.has(deal.order[p]))
      g.classList.toggle('quiet', quiet.includes(p))
    })
    const moved = myIdx >= 0 && !phones[myIdx].chans.length
    const text = quiet.length && myIdx >= 0 ? tt.quiet(quiet.map((p) => p + 1)) : moved ? tt.moved : fresh ? tt.joined(fresh) : ''
    note.hidden = !text
    $$('#sc-crew-t').textContent = text
    $$('#sc-take').hidden = !(quiet.length && myIdx >= 0)
    $$('#sc-deal').hidden = !$$('#sc-take').hidden
  }
  // The static words, in the page's language.
  const renderTexts = () => {
    const tt = s()
    document.querySelectorAll('#soundview [data-sc]').forEach((el) => { el.textContent = tt[el.dataset.sc] })
    $$('#sc-title').textContent = tt.title
    $$('#sc-exit').textContent = ended ? t('back') : t('exit')
    $$('#sc-code-in').placeholder = tt.codePh
    $$('#sc-code-in').setAttribute('aria-label', tt.codeL)
    $$('#sc-monitor').setAttribute('aria-label', tt.monitor)
    $$('#sc-listen').setAttribute('aria-label', tt.hears)
    document.querySelectorAll('#sc-listen button').forEach((b) => { b.textContent = tt[b.dataset.mode] })
    $$('#sc-tag').textContent = listen === 'mine' ? tt.mineOnly : tt.othersOnly
    soundLabel()
  }

  // ---------- This phone's desk ----------
  const knobHtml = (c, k, labelled) => {
    const id = `sck${c.i}-${k}`
    const label = labelled ? `<label for="${id}">${esc(s()[k])}</label>` : ''
    const aria = labelled ? '' : ` aria-label="${esc(c.name)} · ${esc(s()[k])}"`
    return `<div class="sc-knob">${label}<div class="sc-dial" data-c="${c.i}" data-k="${k}"><i></i></div>` +
      `<input class="sc-vh" type="range" id="${id}"${aria} data-c="${c.i}" data-k="${k}" min="${RANGE[k][0] * 100}" max="${RANGE[k][1] * 100}" value="0"></div>`
  }
  const renderGame = () => {
    const tt = s()
    for (const c of channels) c.name = INSTR[c.i % INSTR.length][curLang()] || INSTR[c.i % INSTR.length].en
    // The whole desk along the top: every phone's strips, this phone marked, numbered in the deal's order.
    $$('#sc-desk').innerHTML = `<div class="sc-minidesk" aria-hidden="true">${phones.filter((o) => o.chans.length).map((o) => `<div class="sc-mgrp${o.p === myIdx ? ' you' : ''}" data-p="${o.p}" style="--n: ${o.chans.length}"><div class="sc-mcols">${o.chans.map((c) =>
      `<span class="sc-mini" data-c="${c.i}" style="--ch: ${c.colour}"><i class="sc-mcap"></i>${KEYS.map((k) => `<span class="sc-md" data-k="${k}"><i></i></span>`).join('')}<i class="sc-mled"><b></b></i></span>`).join('')}</div><span class="sc-mlab">${o.p === myIdx ? esc(tt.youShort) : o.p + 1}</span></div>`).join('')}</div>`
    const own = myIdx >= 0 ? phones[myIdx].chans : []
    $$('#sc-mine').innerHTML = !own.length ? '' : own.length === 1 ? own.map((c) => `
      <section class="sc-chan" id="scc-${c.i}" style="--ch: ${c.colour}" aria-label="${esc(c.name)}">
        <div class="sc-chan-head"><span class="sc-name"><i>${iconOf(c.i)}</i><span>${esc(c.name)}</span></span><span class="sc-meter" aria-hidden="true">${'<i></i>'.repeat(10)}</span></div>
        <div class="sc-knobs">${KEYS.map((k) => knobHtml(c, k, true)).join('')}</div>
      </section>`).join('') : `
      <div class="sc-console" style="--k: ${own.length <= 4 ? 40 : 34}px">
        <div class="sc-con-head" aria-hidden="true"><span></span>${KEYS.map((k) => `<span>${esc(tt[k])}</span>`).join('')}</div>${own.map((c) => `
        <section class="sc-crow" id="scc-${c.i}" style="--ch: ${c.colour}" aria-label="${esc(c.name)}">
          <div class="sc-crow-id"><span class="sc-name"><i>${iconOf(c.i)}</i><span>${esc(c.name)}</span></span><span class="sc-meter" aria-hidden="true">${'<i></i>'.repeat(10)}</span></div>
          ${KEYS.map((k) => knobHtml(c, k, false)).join('')}
        </section>`).join('')}
      </div>`
    minis = channels.map(() => ({cols: [], dials: {A: [], F: [], T: []}}))
    document.querySelectorAll('#sc-desk .sc-mini').forEach((col) => {
      const m = minis[Number(col.dataset.c)]
      m.cols.push(col)
      col.querySelectorAll('.sc-md').forEach((md) => m.dials[md.dataset.k].push(md))
    })
    for (const c of channels) {
      c.lit = -1
      c.liveOn = {A: false, F: false, T: false}
      KEYS.forEach((k) => setKnob(c, k, c[k]))
    }
    $$('#sc-glass').classList.toggle('onair', locked)
    $$('#sc-exit').textContent = ended ? t('back') : t('exit')
    // One phone playing the whole orchestra (or none of it) has nothing to tell apart: no Mine and Others.
    const whole = !own.length || own.length === channels.length
    $$('#sc-listen').hidden = whole
    if (whole && listen !== 'all') setListen('all')
    fitCanvas()
    renderCrewNote()
  }
  const setKnob = (c, k, v, live) => {
    const [lo, hi] = RANGE[k]
    v = Math.min(hi, Math.max(lo, v))
    c[k] = v
    const input = document.getElementById(`sck${c.i}-${k}`)
    if (input) input.value = Math.round(v * 100)
    const a = `${-135 + 270 * (v - lo) / (hi - lo)}deg`
    const dial = $$(`.sc-dial[data-c="${c.i}"][data-k="${k}"] i`)
    if (dial) dial.style.setProperty('--a', a)
    for (const md of minis[c.i] ? minis[c.i].dials[k] : []) md.style.setProperty('--a', a)
    if (live) c.live[k] = performance.now() + 650
  }
  const ownChannel = (i) => myIdx >= 0 && phones[myIdx].chans.some((c) => c.i === i)
  const setListen = (mode) => {
    listen = mode
    document.querySelectorAll('#sc-listen button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.mode === mode))
    $$('#sc-tag').hidden = listen === 'all'
    $$('#sc-tag').textContent = listen === 'mine' ? s().mineOnly : s().othersOnly
    mix()
  }

  // ---------- The monitor ----------
  let cv = null
  let dpr = 1
  const fitCanvas = () => {
    if (!cv) return
    dpr = Math.min(2, window.devicePixelRatio || 1)
    const r = cv.getBoundingClientRect()
    cv.width = Math.max(1, Math.round(r.width * dpr))
    cv.height = Math.max(1, Math.round(r.height * dpr))
  }
  // Where a channel's piece is drawn: its errors move it, and until the crew locks every piece also
  // drifts on its own, so the word can't be read early.
  const shapeOf = (c, t) => {
    const drift = 1 - lockFade
    const ph = reduceMotion ? 0 : t
    // The peaks and the waveform drift apart from each other, so even a green channel's letters stay broken.
    const wxF = drift * 0.9 * Math.sin(ph * (1.1 + 0.37 * (c.i % 7)) + c.i * 1.3)
    const wxT = drift * 0.9 * Math.sin(ph * (0.7 + 0.41 * (c.i % 5)) + c.i * 2.7 + 1.9)
    const wy = drift * 0.45 * Math.sin(ph * (0.8 + 0.29 * (c.i % 5)) + c.i * 2.1)
    const eA = offBy(c, 'A')
    return {
      dxF: offBy(c, 'F') * 8 + wxF,
      dxT: offBy(c, 'T') * 8 + wxT,
      dy: wy,
      sy: Math.max(0.05, 1 + eA * 1.1),
      alpha: eA < 0 ? Math.max(0.2, 1 + eA * 1.4) : 1,
    }
  }
  // Each stroke strays by its own amount (st.f), so a channel that's off comes apart.
  const lift = (y, s, f) => REST + (y - REST) * Math.max(0.05, 1 + (s.sy - 1) * f) + s.dy * f
  const drawPiece = (ctx, c, s, X, Y) => {
    ctx.beginPath()
    for (const st of c.strokes) {
      const f = st.f
      if (st.kind === 'peak') {
        const px = st.x + s.dxF * f
        const top = lift(st.h, s, f)
        const w = 0.08
        for (let o = -8; o <= 8; o++) {
          const x = px + o * w * 0.5
          const d = (x - px) / w
          const y = REST + (top - REST) / (1 + d * d)
          if (o === -8) ctx.moveTo(X(x), Y(y))
          else ctx.lineTo(X(x), Y(y))
        }
      } else {
        st.pts.forEach(([x, y], j) => (j ? ctx.lineTo(X(x + s.dxT * f), Y(lift(y, s, f))) : ctx.moveTo(X(x + s.dxT * f), Y(lift(y, s, f)))))
      }
    }
    ctx.stroke()
  }
  const frameOf = (W, H) => {
    const k = Math.min(W * 0.9 / word.w, H / 9.2)
    return {X: (x) => W / 2 + x * k, Y: (y) => H / 2 - (y + 0.45) * k}
  }
  const drawMonitor = (time) => {
    const ctx = cv.getContext('2d')
    const W = cv.width
    const H = cv.height
    ctx.clearRect(0, 0, W, H)
    if (!deal) return
    if (W < 8 && !$$('#sc-game').hidden) { fitCanvas(); return }
    const {X, Y} = frameOf(W, H)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.globalAlpha = 0.5
    ctx.strokeStyle = PHOS
    ctx.lineWidth = 1 * dpr
    ctx.beginPath()
    const y0 = Y(REST)
    for (let x = 0; x <= W; x += 3 * dpr) {
      const y = y0 + (Math.random() - 0.5) * 2.2 * dpr
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    const own = new Set(myIdx >= 0 ? phones[myIdx].chans : [])
    // Everyone else's pieces first, then this phone's own, brighter, so the player can find them.
    for (const pass of [false, true]) {
      for (const c of channels) {
        const mineC = own.has(c)
        if (mineC !== pass) continue
        if ((listen === 'mine' && !mineC) || (listen === 'others' && mineC)) continue
        const sh = shapeOf(c, time)
        ctx.globalAlpha = sh.alpha * (mineC ? 1 : 0.9)
        ctx.strokeStyle = c.colour
        ctx.shadowColor = c.colour
        ctx.shadowBlur = (mineC ? 10 : locked ? 9 : 5) * dpr
        ctx.lineWidth = (mineC ? 2.6 : locked ? 1.9 : 1.5) * dpr
        drawPiece(ctx, c, sh, X, Y)
      }
    }
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
  }
  // The locked monitor as a picture, for the end screen: the word is shown, never written down.
  const snapshot = () => {
    const out = document.createElement('canvas')
    out.width = cv.width
    out.height = cv.height
    const o = out.getContext('2d')
    o.fillStyle = GLASS
    o.fillRect(0, 0, out.width, out.height)
    o.drawImage(cv, 0, 0)
    const img = new Image()
    img.className = 'sc-snap'
    img.alt = L(get(curRiddle(), 'end.title'))
    img.src = out.toDataURL('image/png')
    return img
  }

  // ---------- Meters, glowing dials and the lock ----------
  const LED = (n) => (n < 4 ? 'r' : n < 7 ? 'o' : 'g')
  const updateMeters = (now) => {
    if (!deal) return
    let greens = 0
    for (const c of channels) {
      const green = isGreen(c)
      if (green) greens++
      const lit = green ? 10 : Math.min(9, Math.round(closeness(c) * 10))
      if (lit !== c.lit) {
        c.lit = lit
        const sec = document.getElementById(`scc-${c.i}`)
        if (sec) {
          sec.classList.toggle('green', green)
          sec.querySelectorAll('.sc-meter i').forEach((led, n) => { led.className = n < lit ? LED(n) : '' })
        }
        for (const col of minis[c.i] ? minis[c.i].cols : []) {
          col.classList.toggle('g', green)
          const bar = col.lastElementChild
          bar.className = lit ? `sc-mled ${LED(lit - 1)}` : 'sc-mled'
          bar.style.setProperty('--fill', `${lit * 10}%`)
        }
      }
      const m = minis[c.i]
      if (m) {
        for (const k of KEYS) {
          const on = c.live[k] > now
          if (on === c.liveOn[k]) continue
          c.liveOn[k] = on
          for (const md of m.dials[k]) md.classList.toggle('live', on)
        }
      }
    }
    const all = greens === channels.length && channels.length > 0
    if (all && !greenSince) greenSince = now
    if (!all) greenSince = 0
    const held = greenSince ? Math.min(1, (now - greenSince) / HOLD_MS) : 0
    if (held >= 1 && !locked) {
      locked = true
      $$('#sc-glass').classList.add('onair')
      fanfare()
      mix()
      if (navigator.vibrate) navigator.vibrate([60, 40, 120])
      // The word shows on every phone; a moment later this phone moves on to the end of the story.
      setTimeout(() => {
        if (!locked || ended || !running) return
        ended = true
        const img = snapshot()
        pause()
        $$('#sc-exit').textContent = t('back')
        $('#end-word').hidden = false
        $('#end-word').replaceChildren(img)
        show('s-end')
      }, 3600)
    }
    if (!all && locked) {
      locked = false
      $$('#sc-glass').classList.remove('onair')
      mix()
    }
    const tt = s()
    const st = $$('#sc-status')
    st.classList.toggle('hold', all && !locked)
    st.classList.toggle('locked', locked)
    $$('#sc-st').textContent = locked ? tt.locked : all ? tt.hold : tt.green(greens, channels.length)
    $$('#sc-hold').style.width = `${(locked ? 1 : held) * 100}%`
  }

  // ---------- Sound ----------
  // ---------- Sound ----------
  // An orchestra tuning up in a hall. An oboe gives the tuning A (440 Hz) and keeps holding it. The players
  // come in one by one, each holding A in their instrument's octave from their seat on the stage, with the
  // bow changes and breaths of real playing. A Frequency error puts an instrument out of tune, so it beats
  // against the oboe; a Time error makes its note pulse; Amplitude sets how loud it plays. When the crew
  // gets it right, everything settles into one A.
  const A4 = 440
  // Each kind of instrument as the strength of its 1st, 2nd, 3rd ... harmonic.
  const TONES = {
    string: Array.from({length: 28}, (_, n) => 1 / (n + 1)),
    flute: [1, 0.22, 0.07, 0.03],
    clarinet: [1, 0.04, 0.62, 0.03, 0.38, 0.02, 0.22, 0.02, 0.12, 0.01, 0.07],
    reed: [0.55, 1, 0.85, 0.7, 0.5, 0.42, 0.3, 0.22, 0.16, 0.12, 0.08, 0.05],
    brass: Array.from({length: 18}, (_, n) => Math.pow(0.86, n)),
    horn: [1, 0.55, 0.32, 0.18, 0.1, 0.06, 0.03],
    voice: [1, 0.45, 0.32, 0.22, 0.35, 0.28, 0.12, 0.06, 0.04],
    organ: [1, 0.75, 0.25, 0.5, 0.08, 0.3, 0.02, 0.28],
    timp: [1, 0.35, 0.12, 0.05],
  }
  // How each kind is played: its body resonance (centre as a multiple of its note, or in Hz above 20; gain
  // in dB; Q), its bow or breath noise (centre the same way; level), how deep a bow change or a breath dips
  // and for how long, and how quickly a note speaks.
  const PLAY = {
    string: {body: [6, 5, 1.4], noise: [4, 0.05], dip: 0.45, hold: 0.05, speak: 0.16},
    flute: {body: [2600, 2, 1], noise: [3000, 0.09], dip: 0.12, hold: 0.28, speak: 0.09},
    clarinet: {body: [1800, 3, 1.5], noise: [2500, 0.035], dip: 0.15, hold: 0.25, speak: 0.07},
    reed: {body: [1300, 7, 2], noise: [2200, 0.03], dip: 0.15, hold: 0.25, speak: 0.06},
    brass: {body: [1500, 3, 1.2], noise: [1500, 0.02], dip: 0.2, hold: 0.22, speak: 0.07},
    horn: {body: [600, 3, 1.2], noise: [900, 0.015], dip: 0.2, hold: 0.25, speak: 0.1},
    voice: {body: [800, 9, 3], noise: [2500, 0.035], dip: 0.2, hold: 0.28, speak: 0.12},
    organ: {body: [1000, 0, 1], noise: [1000, 0], dip: 1, hold: 0, speak: 0.05},
    timp: {body: [1000, 0, 1], noise: [1000, 0], dip: 1, hold: 0, speak: 0.3},
  }
  let ac = null
  let master = null
  let voices = []
  let oboe = null
  let noiseBuffer = null
  // The hall: a burst of slowly fading noise as the room's echo.
  const hall = () => {
    const len = Math.round(ac.sampleRate * 2.6)
    const ir = ac.createBuffer(2, len, ac.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
    }
    const room = ac.createConvolver()
    room.buffer = ir
    return room
  }
  const waves = {}
  const waveOf = (tone) => {
    if (!waves[tone]) {
      const h = TONES[tone]
      const real = new Float32Array(h.length + 1)
      const imag = new Float32Array(h.length + 1)
      h.forEach((a, n) => { imag[n + 1] = a })
      waves[tone] = ac.createPeriodicWave(real, imag)
    }
    return waves[tone]
  }
  // The recordings: one sustained note per instrument from VSCO 2 Community Edition (public domain, CC0).
  // For each: the correction in cents that puts it exactly on its A, and the steady stretch (seconds) to
  // keep playing from.
  const RECS = {
    vln1: [2.4, 1.35, 7.45], vln2: [0.8, 2.5, 8.6], viola: [-2.5, 0.45, 6.55], cello: [0.9, 0.4, 6.5], bass: [-99.2, 0.5, 6.6],
    flute: [-0.6, 0.3, 6.4], oboe: [-99.5, 0.3, 6.4], clarinet: [-99.7, 0.4, 6.5], bassoon: [0, 0.3, 6.15], piccolo: [194.8, 1.05, 7.15],
    horn1: [-3.2, 0.3, 6.4], horn2: [-0.9, 0.3, 6.05], trumpet: [-99.4, 0.25, 6.35], trombone: [-100, 0.35, 6.45], tuba: [-99.1, 0.35, 6.45],
  }
  // The recording each instrument plays, in INSTR's order. Instruments past these are synthesized.
  const REC_OF = ['vln1', 'cello', 'flute', 'horn1', 'clarinet', 'bass', 'trumpet', 'viola', 'bassoon', 'vln2', 'trombone', 'piccolo', 'tuba', 'oboe', 'horn2']
  const REC = {}
  let recsReady = false
  const loadRecs = () => Promise.all(Object.keys(RECS).map((key) => fetch(`audio/${key}.mp3`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => new Promise((res, rej) => ac.decodeAudioData(b, res, rej)))
    .then((buf) => { REC[key] = buf }, () => {})))
  // A player from a recording. The note starts with its real attack, then carries on by crossfading into a
  // fresh stretch of its steady part every few seconds, like a bow change or a new breath, so it never
  // repeats. Tuning, level, the Time pulse and the seat on the stage work as for a synthesized player.
  const makeRecVoice = (key, buf, pan, seed) => {
    const [cents, from, to] = RECS[key]
    const sources = []
    const bus = ac.createGain()
    bus.gain.value = 4
    // No player is perfectly still: a slow drift of a couple of cents, as a tiny change of speed.
    const drift = ac.createOscillator()
    drift.frequency.value = 0.05 + seed * 0.08
    const driftAmt = ac.createGain()
    driftAmt.gain.value = 0.0015
    drift.connect(driftAmt)
    sources.push(drift)
    const trem = ac.createGain()
    const tremLfo = ac.createOscillator()
    tremLfo.frequency.value = 4
    const tremAmt = ac.createGain()
    tremAmt.gain.value = 0
    tremLfo.connect(tremAmt)
    tremAmt.connect(trem.gain)
    sources.push(tremLfo)
    const out = ac.createGain()
    out.gain.value = 0
    bus.connect(trem)
    trem.connect(out)
    if (ac.createStereoPanner) {
      const seat = ac.createStereoPanner()
      seat.pan.value = pan
      out.connect(seat)
      seat.connect(master)
    } else out.connect(master)
    sources.forEach((s) => s.start())
    const v = {rec: true, buf, steady: [from, Math.min(to, buf.duration - 0.2)], rate: Math.pow(2, cents / 1200), xf: 0.3, cur: null, nextSeg: Infinity,
      driftAmt, bus, trem, tremLfo, tremAmt, out,
      tuneTo: (c, now) => {
        v.rate = Math.pow(2, (cents + c) / 1200)
        if (v.cur) v.cur.src.playbackRate.setTargetAtTime(v.rate, now, 0.08)
      },
      stop: () => {
        for (const s of v.cur ? [...sources, v.cur.src] : sources) { try { s.stop() } catch (e) { /* already stopped */ } }
        out.disconnect()
      }}
    return v
  }
  // One stretch of a recording, faded in over `fade` seconds from `at`.
  const playSeg = (v, at, from, fade) => {
    const src = ac.createBufferSource()
    src.buffer = v.buf
    src.playbackRate.value = v.rate
    v.driftAmt.connect(src.playbackRate)
    const g = ac.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(1, at + fade)
    src.connect(g)
    g.connect(v.bus)
    src.start(at, from)
    return {src, g}
  }
  const recEnter = (v, t) => {
    v.cur = playSeg(v, t, 0, 0.01)
    v.nextSeg = t + (v.steady[0] + 1.5 + Math.random() * 1.5) / v.rate
  }
  const recNext = (v, now) => {
    if (now + 0.3 < v.nextSeg) return
    const at = Math.max(now + 0.02, v.nextSeg)
    const [lo, hi] = v.steady
    const len = Math.min(hi - lo, 2.4 + Math.random() * 2.2)
    const from = lo + Math.random() * Math.max(0, hi - lo - len)
    const old = v.cur
    if (old) {
      old.g.gain.cancelScheduledValues(at)
      old.g.gain.setValueAtTime(1, at)
      old.g.gain.linearRampToValueAtTime(0, at + v.xf)
      try { old.src.stop(at + v.xf + 0.05) } catch (e) { /* already stopped */ }
    }
    v.cur = playSeg(v, at, from, v.xf)
    v.nextSeg = at + len / v.rate - v.xf
  }
  // The player for instrument i: its recording when there is one, else a synthesized one.
  const voiceFor = (i) => {
    const ins = INSTR[i % INSTR.length]
    const key = REC_OF[i]
    const seed = (i * 0.618) % 1
    return key && REC[key] ? makeRecVoice(key, REC[key], ins.pan, seed) : makeVoice(ins.tone, A4 * Math.pow(2, ins.oct), ins.pan, seed)
  }
  // One synthesized player: their instrument's tone through its body, their bow or breath noise, a slow drift
  // of a few cents (no player is perfectly still), their entries, bow changes and breaths, a slow sway in
  // loudness (for the timpani, a soft roll), the pulse that only a Time error switches on, their level,
  // and their seat on the stage.
  const makeVoice = (tone, freq, pan, seed) => {
    const how = PLAY[tone]
    const at = (x) => Math.min(9000, x <= 20 ? x * freq : x)
    const sources = []
    const osc = ac.createOscillator()
    osc.setPeriodicWave(waveOf(tone))
    osc.frequency.value = freq
    sources.push(osc)
    const drift = ac.createOscillator()
    drift.frequency.value = 0.05 + seed * 0.08
    const driftAmt = ac.createGain()
    driftAmt.gain.value = 2.5
    drift.connect(driftAmt)
    driftAmt.connect(osc.detune)
    sources.push(drift)
    const body = ac.createBiquadFilter()
    body.type = 'peaking'
    body.frequency.value = at(how.body[0])
    body.gain.value = how.body[1]
    body.Q.value = how.body[2]
    const bright = ac.createBiquadFilter()
    bright.type = 'lowpass'
    bright.frequency.value = Math.min(8000, Math.max(1000, freq * 10))
    bright.Q.value = 0.5
    const artic = ac.createGain()
    artic.gain.value = 0
    osc.connect(body)
    body.connect(bright)
    bright.connect(artic)
    if (how.noise[1]) {
      if (!noiseBuffer) {
        noiseBuffer = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
        const d = noiseBuffer.getChannelData(0)
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      }
      const noise = ac.createBufferSource()
      noise.buffer = noiseBuffer
      noise.loop = true
      const band = ac.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.value = at(how.noise[0])
      band.Q.value = 0.9
      const amt = ac.createGain()
      amt.gain.value = how.noise[1]
      noise.connect(band)
      band.connect(amt)
      amt.connect(artic)
      sources.push(noise)
    }
    const roll = tone === 'timp'
    const sway = ac.createGain()
    sway.gain.value = roll ? 0.7 : 0.9
    const swayLfo = ac.createOscillator()
    swayLfo.frequency.value = roll ? 11 + seed * 3 : 0.12 + seed * 0.25
    const swayAmt = ac.createGain()
    swayAmt.gain.value = roll ? 0.3 : 0.1
    swayLfo.connect(swayAmt)
    swayAmt.connect(sway.gain)
    sources.push(swayLfo)
    const trem = ac.createGain()
    const tremLfo = ac.createOscillator()
    tremLfo.frequency.value = 4
    const tremAmt = ac.createGain()
    tremAmt.gain.value = 0
    tremLfo.connect(tremAmt)
    tremAmt.connect(trem.gain)
    sources.push(tremLfo)
    const out = ac.createGain()
    out.gain.value = 0
    artic.connect(sway)
    sway.connect(trem)
    trem.connect(out)
    if (ac.createStereoPanner) {
      const seat = ac.createStereoPanner()
      seat.pan.value = pan
      out.connect(seat)
      seat.connect(master)
    } else out.connect(master)
    sources.forEach((s) => (s.buffer ? s.start(0, seed * 1.9) : s.start()))
    return {osc, artic, trem, tremLfo, tremAmt, out, how, next: Infinity,
      tuneTo: (c, now) => osc.detune.setTargetAtTime(c, now, 0.08),
      stop: () => { sources.forEach((s) => s.stop()); out.disconnect() }}
  }
  // A player comes in: the note swells in at the instrument's own speed.
  const enter = (v, t) => {
    if (v.rec) { recEnter(v, t); return }
    const g = v.artic.gain
    g.cancelScheduledValues(0)
    g.setValueAtTime(0, ac.currentTime)
    g.setValueAtTime(0, t)
    g.linearRampToValueAtTime(1, t + v.how.speak * 3)
    v.next = v.how.dip < 1 ? t + 4 + Math.random() * 5 : Infinity
  }
  // Now and then each player changes bow or takes a breath, each on their own time, so the sound never
  // repeats.
  const articulate = () => {
    if (!ac || ac.state !== 'running') return
    const now = ac.currentTime
    for (const v of oboe ? [oboe, ...voices] : voices) {
      if (v.rec) { recNext(v, now); continue }
      if (now + 0.25 < v.next) continue
      const t = Math.max(now + 0.02, v.next)
      const {dip, hold, speak} = v.how
      const g = v.artic.gain
      g.cancelScheduledValues(t)
      g.setValueAtTime(1, t)
      g.linearRampToValueAtTime(dip, t + 0.1)
      g.setValueAtTime(dip, t + 0.1 + hold)
      g.linearRampToValueAtTime(1, t + 0.1 + hold + speak)
      v.next = t + 5 + Math.random() * 6
    }
  }
  const rebuildVoices = () => {
    if (!ac || !recsReady) return
    voices.forEach((v) => v.stop())
    const t = ac.currentTime
    voices = channels.map((c) => {
      const v = voiceFor(c.i)
      enter(v, t + 0.7 + Math.random() * 2.2)
      return v
    })
    mix()
  }
  const startSound = () => {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return false
      ac = new AC()
      master = ac.createGain()
      master.gain.value = 0.55
      const comp = ac.createDynamicsCompressor()
      master.connect(comp)
      const room = hall()
      const wet = ac.createGain()
      wet.gain.value = 0.35
      master.connect(room)
      room.connect(wet)
      wet.connect(comp)
      comp.connect(ac.destination)
      // The recordings load first. Then the oboe gives the A, always in tune and heard in every listening
      // mode, and the others follow.
      loadRecs().then(() => {
        recsReady = true
        oboe = REC.oboe ? makeRecVoice('oboe', REC.oboe, 0.05, 0.37) : makeVoice('reed', A4, 0.05, 0.37)
        oboe.out.gain.value = 0.12
        enter(oboe, ac.currentTime + 0.05)
        rebuildVoices()
      })
    }
    ac.resume()
    mix()
    return true
  }
  const stopSound = () => {
    if (ac) ac.suspend()
  }
  const mix = () => {
    if (!ac) return
    const now = ac.currentTime
    const own = new Set(myIdx >= 0 && phones[myIdx] ? phones[myIdx].chans.map((c) => c.i) : [])
    const each = 0.42 / Math.sqrt(Math.max(1, channels.length))
    channels.forEach((c, i) => {
      const v = voices[i]
      if (!v) return
      const heard = listen === 'all' || (listen === 'mine' ? own.has(c.i) : !own.has(c.i))
      const amp = c.goal.A + offBy(c, 'A')
      v.out.gain.setTargetAtTime(heard ? each * (0.25 + 1.5 * amp) / (0.25 + 1.5 * c.goal.A) : 0, now, 0.05)
      // Off in frequency: sharp or flat (up to a few semitones), sliding as the knob turns.
      v.tuneTo(offBy(c, 'F') * 300, now)
      // Off in time: the note pulses, faster and deeper the further off it is.
      const t = Math.abs(offBy(c, 'T'))
      const depth = Math.min(0.85, t * 1.1)
      v.trem.gain.setTargetAtTime(1 - depth / 2, now, 0.08)
      v.tremAmt.gain.setTargetAtTime(depth / 2, now, 0.08)
      v.tremLfo.frequency.setTargetAtTime(3 + t * 5, now, 0.08)
    })
  }
  const bell = (freq, at, len, vol) => {
    const o = ac.createOscillator()
    const g = ac.createGain()
    o.type = 'sine'
    o.frequency.value = freq
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(vol, at + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, at + len)
    o.connect(g)
    g.connect(master)
    o.start(at)
    o.stop(at + len + 0.05)
  }
  const fanfare = () => {
    if (!ac || ac.state !== 'running') return
    const t = ac.currentTime + 0.05
    ;[880, 1108.73, 1318.51, 1760].forEach((f, i) => bell(f, t + i * 0.12, 1.6, 0.14))   // A major, on the tuning A
  }
  const stopVoices = () => { voices.forEach((v) => v.stop()); voices = [] }
  // Sound starts with a tap (phones only play sound after one): joining or starting a crew, or the buttons.
  const startAudio = () => {
    if ($$('#sc-sound').getAttribute('aria-pressed') === 'true') return
    if (startSound()) $$('#sc-sound').setAttribute('aria-pressed', 'true')
    soundLabel()
  }
  const soundLabel = () => { $$('#sc-sound').textContent = $$('#sc-sound').getAttribute('aria-pressed') === 'true' ? s().soundOn : s().soundOff }

  // ---------- The view ----------
  const VIEW = `
    <div class="sc-top">
      <span class="sc-title" id="sc-title"></span>
      <span class="sc-actions"><button class="pill" type="button" id="sc-sound" aria-pressed="false"></button><button class="pill" type="button" id="sc-exit"></button></span>
    </div>
    <section id="sc-lobby" class="sc-part">
      <h2 data-sc="crewH"></h2>
      <div id="sc-pick">
        <p class="sc-note" data-sc="how"></p>
        <button class="btn" type="button" id="sc-new" data-sc="newCrew"></button>
        <p class="sc-or" data-sc="or"></p>
        <form class="sc-join" id="sc-join-form"><input id="sc-code-in" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr"><button class="btn ghost" type="submit" data-sc="join"></button></form>
      </div>
      <div id="sc-crew" hidden>
        <div class="sc-code"><span data-sc="codeL"></span><b id="sc-code" dir="ltr"></b><button class="pill" type="button" id="sc-share" data-sc="share"></button></div>
        <ul class="sc-who" id="sc-who"></ul>
        <p class="sc-note" id="sc-sum"></p>
        <p class="sc-warn" id="sc-offline" hidden><span data-sc="offline"></span> <button class="pill" type="button" data-sc-solo data-sc="playAlone"></button></p>
        <div class="sc-notice" id="sc-outside" hidden><span id="sc-outside-t"></span><button class="pill" type="button" data-sc-deal data-sc="dealAgain"></button></div>
        <button class="btn" type="button" id="sc-start"></button>
        <button class="btn ghost" type="button" id="sc-leave" data-sc="leave"></button>
      </div>
      <div id="sc-solo" hidden>
        <p class="sc-note" data-sc="solo"></p>
        <button class="btn" type="button" data-sc-solo data-sc="playAlone"></button>
      </div>
    </section>
    <section id="sc-game" class="sc-part" hidden>
      <div id="sc-desk"></div>
      <div class="sc-glass" id="sc-glass"><canvas id="sc-monitor" role="img"></canvas><span class="sc-tag" id="sc-tag" hidden></span></div>
      <div id="sc-mine"></div>
      <div class="sc-listen" id="sc-listen" role="group">
        <button type="button" data-mode="mine" aria-pressed="false"></button><button type="button" data-mode="all" aria-pressed="true"></button><button type="button" data-mode="others" aria-pressed="false"></button>
      </div>
      <div class="sc-status" id="sc-status"><span id="sc-st"></span><span class="sc-hold"><i id="sc-hold"></i></span></div>
      <div class="sc-notice" id="sc-crew-note" hidden><span id="sc-crew-t"></span><button class="pill" type="button" id="sc-take" data-sc="takeOver"></button><button class="pill" type="button" id="sc-deal" data-sc-deal data-sc="dealAgain"></button></div>
    </section>`
  let built = false
  const build = () => {
    if (built) return
    built = true
    const view = document.createElement('div')
    view.id = 'soundview'
    view.innerHTML = VIEW
    document.body.append(view)
    cv = $$('#sc-monitor')
    $$('#sc-new').addEventListener('click', () => joinCrew(newCode()))
    $$('#sc-join-form').addEventListener('submit', (e) => {
      e.preventDefault()
      joinCrew($$('#sc-code-in').value)
    })
    $$('#sc-code-in').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) })
    $$('#sc-share').addEventListener('click', share)
    $$('#sc-start').addEventListener('click', startGame)
    $$('#sc-leave').addEventListener('click', () => {
      leaveCrew()
      try { history.replaceState(null, '', withCrew('')) } catch (e) { /* keeps the old link */ }
      renderLobby()
    })
    view.addEventListener('click', (e) => {
      if (e.target.closest('[data-sc-deal]')) dealAgain()
      if (e.target.closest('[data-sc-solo]')) {
        leaveCrew()
        startAudio()
        applyDeal(makeDeal([me], dealLang(), null))
      }
    })
    $$('#sc-exit').addEventListener('click', () => {
      if (ended) {
        pause()
        show('s-end')
        return
      }
      stop()
      show(curRiddle().rules ? 's-rules' : 's-intro')
    })
    $$('#sc-sound').addEventListener('click', () => {
      const on = $$('#sc-sound').getAttribute('aria-pressed') !== 'true'
      if (on && !startSound()) return
      if (!on) stopSound()
      $$('#sc-sound').setAttribute('aria-pressed', on)
      soundLabel()
    })
    // Mine shows and plays only this phone's instruments, Others only everyone else's.
    $$('#sc-listen').addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b) return
      setListen(b.dataset.mode)
      startAudio()
    })
    // A quiet phone's blinking strip on the desk: tapping it takes over its instruments.
    $$('#sc-desk').addEventListener('click', (e) => {
      const g = e.target.closest('.sc-mgrp.quiet')
      if (g) takeOver([Number(g.dataset.p)])
    })
    $$('#sc-take').addEventListener('click', () => takeOver(quietOnes()))
    // Knobs turn by dragging up and down (or sideways), by the mouse wheel, or with the arrow keys.
    const mineEl = $$('#sc-mine')
    let drag = null
    mineEl.addEventListener('pointerdown', (e) => {
      const dial = e.target.closest('.sc-dial')
      if (!dial || !ownChannel(Number(dial.dataset.c))) return
      e.preventDefault()
      dial.setPointerCapture(e.pointerId)
      const c = channels[Number(dial.dataset.c)]
      drag = {c, k: dial.dataset.k, x: e.clientX, y: e.clientY, v: c[dial.dataset.k]}
    })
    mineEl.addEventListener('pointermove', (e) => {
      if (!drag) return
      const [lo, hi] = RANGE[drag.k]
      const dx = (e.clientX - drag.x) * (document.documentElement.dir === 'rtl' ? -0.5 : 0.5)
      setKnob(drag.c, drag.k, drag.v + ((drag.y - e.clientY) + dx) / 240 * (hi - lo), true)
      sendMine()
      mix()
    })
    const endDrag = () => { drag = null }
    mineEl.addEventListener('pointerup', endDrag)
    mineEl.addEventListener('pointercancel', endDrag)
    mineEl.addEventListener('wheel', (e) => {
      const dial = e.target.closest('.sc-dial')
      if (!dial || !ownChannel(Number(dial.dataset.c))) return
      e.preventDefault()
      const c = channels[Number(dial.dataset.c)]
      const k = dial.dataset.k
      const [lo, hi] = RANGE[k]
      setKnob(c, k, c[k] - Math.sign(e.deltaY) * (hi - lo) / 100, true)
      sendMine()
      mix()
    }, {passive: false})
    mineEl.addEventListener('input', (e) => {
      const input = e.target.closest('input.sc-vh')
      if (!input || !ownChannel(Number(input.dataset.c))) return
      setKnob(channels[Number(input.dataset.c)], input.dataset.k, Number(input.value) / 100, true)
      sendMine()
      mix()
    })
    window.addEventListener('resize', () => { if (running) fitCanvas() })
  }

  let last = 0
  let noteAt = 0
  const frame = (now) => {
    if (!running) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (now - noteAt > 1000) {
      noteAt = now
      if (deal && room) renderCrewNote()
      else if (room) renderLobby()
    }
    lockFade = reduceMotion ? (locked ? 1 : 0) : Math.max(0, Math.min(1, lockFade + (locked ? dt : -dt) / 0.6))
    updateMeters(now)
    drawMonitor(now / 1000)
    articulate()
    requestAnimationFrame(frame)
  }

  // ---------- Starting and leaving ----------
  const start = () => {
    build()
    renderTexts()
    document.body.classList.add('soundmode')
    $$('#soundview').scrollTop = 0
    running = true
    last = performance.now()
    requestAnimationFrame(frame)
    keepAwake()
    if (deal) showPart('game')
    else {
      showPart('lobby')
      const code = (params.get('crew') || '').toUpperCase().replace(/[^A-Z]/g, '')
      if (!room && server() && code.length === 4) joinCrew(code)
      renderLobby()
    }
  }
  // Leaving the desk leaves the crew too; coming back starts a fresh crew or joins one again, and the sound
  // comes back with the first tap there.
  const stop = () => {
    running = false
    document.body.classList.remove('soundmode')
    leaveCrew()
    stopSound()
    if (built) {
      $$('#sc-sound').setAttribute('aria-pressed', 'false')
      soundLabel()
    }
    letSleep()
  }
  // Once the crew has done it, the desk steps aside for the end of the story, still in the crew, so any player
  // can go back to it from there (resume).
  const pause = () => {
    running = false
    document.body.classList.remove('soundmode')
    stopSound()
    letSleep()
  }
  const resume = () => {
    start()
    if ($$('#sc-sound').getAttribute('aria-pressed') === 'true') startSound()
  }
  const render = () => {
    if (!built) return
    renderTexts()
    renderLobby()
    if (deal) renderGame()
  }
  // The rules screen's drawing: three knobs and a meter.
  const howArt = () => `<svg class="drawing" viewBox="0 0 320 150" role="img" aria-hidden="true">
    <rect x="20" y="18" width="280" height="114" rx="16" fill="#24211d" stroke="#48423b" stroke-width="2"/>
    <rect x="38" y="34" width="244" height="42" rx="8" fill="#040c0a"/>
    <path d="M44 66 h40 l6 -22 l6 22 h40 q18 -26 36 0 h104" fill="none" stroke="#9dffd0" stroke-width="2.5" stroke-linecap="round"/>
    ${[90, 160, 230].map((x, i) => `<circle cx="${x}" cy="104" r="15" fill="#d8d0c1"/><line x1="${x}" y1="104" x2="${x + 8 * Math.cos(-1.2 + i)}" y2="${104 - 11}" stroke="${['#ff9f43', '#6cf08f', '#7fb6ff'][i]}" stroke-width="3" stroke-linecap="round"/>`).join('')}
  </svg>`
  return {start, stop, resume, render, howArt, label: (k) => s()[k]}
}
