/* Regras do jogo, sem nada de tela. O estado é JSON puro, para poder ser salvo e retomado.
   Fases: round > pass > secret > ... > ready > talk > votePass > ballot > ... > sealed > tally > verdict > (guess > guessed) > (round | end) */
(function (root) {
  // Sorteio uniforme com o gerador criptográfico do aparelho.
  function rand(n) {
    const lim = Math.floor(4294967296 / n) * n, b = new Uint32Array(1);
    do crypto.getRandomValues(b); while (b[0] >= lim);
    return b[0] % n;
  }
  const pick = a => a[rand(a.length)];
  function sample(a, n) {
    const c = a.slice();
    for (let i = c.length - 1; i > 0; i--) { const j = rand(i + 1); [c[i], c[j]] = [c[j], c[i]]; }
    return c.slice(0, n);
  }

  const MIN = 3, MAX = 20;
  const NONE = -1; // voto em "Não há impostor", só no modo Caos

  /* Modos de jogo. Cada um liga regras do motor:
     guess: o impostor pego tenta adivinhar a palavra; accomplice: há um cúmplice; chaos: número secreto de impostores. */
  const MODES = [
    { id: 'classico', name: 'Clássico', desc: 'Todos recebem a mesma palavra. O impostor não recebe nenhuma.' },
    { id: 'palpite', name: 'Último palpite', guess: true, desc: 'O impostor pego ainda pode dizer qual era a palavra. Se acertar, vence.' },
    { id: 'cumplice', name: 'Cúmplice', accomplice: true, min: 5, desc: 'Um jogador sabe a palavra e quem é o impostor. Ele vence se o impostor vencer.' },
    { id: 'caos', name: 'Caos', chaos: true, desc: 'Ninguém sabe quantos impostores há. Pode ser um, vários ou nenhum.' }
  ];
  const modeOf = id => MODES.find(m => m.id === id) || MODES[0];
  const mode = g => modeOf(g.mode);

  /* Limites para o grupo. Sem mudanças na contagem, os inocentes ainda são maioria no começo da última rodada. */
  function limits(id, n) {
    const m = modeOf(id), min = m.min || MIN;
    const maxImp = Math.max(1, m.accomplice ? Math.min(3, Math.floor((n - 3) / 2)) : Math.floor((n - 1) / 2));
    const maxRounds = i => Math.max(1, m.chaos ? n - 2 : m.accomplice ? n - 2 * i - 2 : n - 2 * i);
    return { min, maxImp, maxRounds };
  }

  const alive = g => g.players.filter(p => p.alive);
  const player = (g, id) => g.players.find(p => p.id === id);
  const current = g => player(g, g.queue[g.turn]);
  const impostorsLeft = g => alive(g).filter(p => g.impostors.includes(p.id)).length;
  const isImp = (g, id) => g.impostors.includes(id);
  // O que cada jogador lê no envelope.
  function secretFor(g, id) {
    if (isImp(g, id)) return { role: id === g.maniac ? 'maniac' : 'impostor', category: g.hint ? g.category : null };
    if (id === g.accomplice) return { role: 'accomplice', word: g.word, impostors: alive(g).filter(p => isImp(g, p.id)).map(p => p.name) };
    return { role: 'player', word: g.word, category: g.category };
  }

  function drawWord(g, bank, recent) {
    const cats = bank.filter(c => g.categories.includes(c.id));
    const used = g.history.map(h => h.word);
    const pool = cats.flatMap(c => c.words);
    // Evita palavras de partidas recentes, sem nunca esgotar o banco escolhido.
    const old = (recent || []).filter(w => pool.includes(w)).slice(-Math.floor(pool.length / 2));
    const free = skip => cats.map(c => ({ c, words: c.words.filter(w => !skip.includes(w)) })).filter(x => x.words.length);
    let opts = free(used.concat(old));
    if (!opts.length) opts = free(used);
    const o = pick(opts);
    g.word = pick(o.words); g.category = o.c.name;
    g.history.push({ word: g.word, category: g.category, out: null });
  }

  function startRound(g, bank, recent) {
    drawWord(g, bank, recent);
    Object.assign(g, { phase: 'round', queue: alive(g).map(p => p.id), turn: 0, starter: pick(alive(g)).id,
      votes: {}, candidates: null, ties: 0, out: null, talk: null, guess: null });
  }

  function create(cfg, bank, recent) {
    const names = cfg.players, n = names.length;
    if (n < MIN || n > MAX) throw Error('Quantidade de jogadores inválida');
    if (new Set(names.map(s => s.toLowerCase())).size !== n) throw Error('Nomes repetidos');
    if (!bank.some(c => cfg.categories.includes(c.id))) throw Error('Escolha uma categoria');
    const m = modeOf(cfg.mode), lim = limits(m.id, n);
    if (n < lim.min) throw Error('Poucos jogadores para este modo');
    let imp = Math.min(Math.max(1, cfg.impostors), lim.maxImp);
    const rounds = Math.min(Math.max(1, cfg.rounds), lim.maxRounds(imp));
    if (m.chaos) imp = rand(100) < 15 ? 0 : 1 + rand(lim.maxImp);
    const players = names.map((name, i) => ({ id: i, name, alive: true, outRound: null })), ids = players.map(p => p.id);
    const impostors = sample(ids, imp);
    const g = { v: 2, mode: m.id, players, impostors, rounds, round: 1, survived: 0, drop: null,
      // Quantas rodadas os impostores perdem quando um deles cai: 'reset' (todas) ou um número (0 = nenhuma)
      penalty: cfg.penalty === 'reset' ? 'reset' : Math.max(0, cfg.penalty | 0),
      maniac: cfg.maniac && imp > 1 && rand(100) < cfg.maniacChance ? pick(impostors) : null,
      accomplice: m.accomplice ? pick(ids.filter(i => !impostors.includes(i))) : null,
      categories: cfg.categories.slice(), hint: !!cfg.hint, minutes: cfg.minutes, history: [], winner: null, reason: null };
    startRound(g, bank, recent);
    return g;
  }

  const need = (g, ...ph) => { if (!ph.includes(g.phase)) throw Error('Ação fora de hora: ' + g.phase); };

  const deal = g => { need(g, 'round'); g.turn = 0; g.phase = 'pass'; };
  const openSecret = g => { need(g, 'pass'); g.phase = 'secret'; };
  function closeSecret(g) {
    need(g, 'secret');
    g.turn++; g.phase = g.turn < g.queue.length ? 'pass' : 'ready';
  }
  const startTalk = g => { need(g, 'ready'); g.phase = 'talk'; };
  function startVote(g) {
    need(g, 'talk', 'tally');
    if (g.phase === 'tally' && tally(g).leaders.length < 2) throw Error('Não houve empate');
    g.votes = {}; g.turn = 0; g.queue = alive(g).map(p => p.id); g.phase = 'votePass';
  }
  const openBallot = g => { need(g, 'votePass'); g.phase = 'ballot'; };
  // Enquanto nenhum impostor caiu, o Caos permite votar que não existe impostor.
  const suspects = g => alive(g).concat(mode(g).chaos && !g.players.some(p => !p.alive && isImp(g, p.id)) ? [{ id: NONE, name: 'Não há impostor' }] : [])
    .filter(p => !g.candidates || g.candidates.includes(p.id));
  const options = g => suspects(g).filter(p => p.id !== current(g).id);
  function vote(g, target) {
    need(g, 'ballot');
    if (!options(g).some(p => p.id === target)) throw Error('Voto inválido');
    g.votes[current(g).id] = target;
    g.turn++; g.phase = g.turn < g.queue.length ? 'votePass' : 'sealed';
  }
  function tally(g) {
    const rows = suspects(g)
      .map(p => ({ id: p.id, name: p.name, n: Object.values(g.votes).filter(v => v === p.id).length }))
      .sort((a, b) => b.n - a.n);
    return { rows, leaders: rows.filter(r => r.n === rows[0].n).map(r => r.id) };
  }
  const openTally = g => { need(g, 'sealed'); if (tally(g).leaders.length > 1) g.ties++; g.phase = 'tally'; };
  function runoff(g) { const l = tally(g).leaders; startVote(g); g.candidates = l; }

  // Elimina o mais votado. Se o empate persistir, o grupo pode pedir sorteio entre os empatados.
  function eliminate(g, byLot) {
    need(g, 'tally');
    const l = tally(g).leaders;
    if (l.length > 1 && !(byLot && g.ties > 1)) throw Error('Empate exige nova votação');
    const id = pick(l), h = g.history[g.history.length - 1];
    g.out = h.out = id; g.phase = 'verdict';
    if (id === NONE) { // o grupo encerrou o caso: ou acertou que não havia ninguém, ou os impostores escaparam
      g.reason = 'closed'; g.winner = g.impostors.length ? side(g) : 'players';
      return;
    }
    const p = player(g, id);
    p.alive = false; p.outRound = g.round;
    // O Maníaco só vence sobrevivendo, então não tem direito ao palpite.
    if (mode(g).guess && isImp(g, id) && id !== g.maniac) g.guess = 'pending';
    else settle(g);
  }

  // Lado impostor vencedor: o Maníaco só vence se for o único impostor vivo.
  function side(g) {
    const l = alive(g).filter(p => isImp(g, p.id));
    return l.length === 1 && l[0].id === g.maniac ? 'maniac' : 'impostor';
  }

  // Conta a rodada, aplica a perda quando um impostor cai e verifica quem venceu.
  function settle(g) {
    const left = impostorsLeft(g), caught = isImp(g, g.out);
    if (g.impostors.length && !left) { g.winner = 'players'; return; }
    const count = g.survived + 1;
    g.survived = !caught ? count : g.penalty === 'reset' ? 0 : Math.max(0, count - g.penalty);
    g.drop = caught ? { penalty: g.penalty, lost: count - g.survived } : null;
    const allies = left + (g.accomplice !== null && player(g, g.accomplice).alive ? 1 : 0);
    if (g.survived >= g.rounds) { g.winner = left ? side(g) : 'nobody'; g.reason = 'rounds'; }
    else if (left && allies >= alive(g).length - allies) { g.winner = side(g); g.reason = 'majority'; }
  }

  function next(g, bank, recent) {
    need(g, 'verdict');
    if (g.guess === 'pending') { g.phase = 'guess'; return; }
    advance(g, bank, recent);
  }
  function advance(g, bank, recent) {
    if (g.winner) { g.phase = 'end'; return; }
    g.round++; startRound(g, bank, recent);
  }
  const showWord = g => { need(g, 'guess'); g.phase = 'guessed'; };
  function resolveGuess(g, right, bank, recent) {
    need(g, 'guessed');
    g.guess = right ? 'right' : 'wrong';
    if (right) { g.winner = 'impostor'; g.reason = 'guess'; } else settle(g);
    advance(g, bank, recent);
  }
  // Volta para uma tela segura quando o app é fechado ou perde o foco com algo secreto aberto.
  const seal = g => { const to = { secret: 'pass', ballot: 'votePass' }[g.phase]; if (to) g.phase = to; return !!to; };

  root.Engine = { MIN, MAX, NONE, MODES, modeOf, mode, limits, create, alive, player, current, impostorsLeft, secretFor, deal,
    openSecret, closeSecret, startTalk, startVote, openBallot, options, vote, openTally, tally, runoff, eliminate, next, showWord, resolveGuess, seal };
  if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof window !== 'undefined' ? window : globalThis);
