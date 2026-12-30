// Rodar: node --test testes/
const test = require('node:test'), A = require('node:assert');
const E = require('../sem-alibi/engine.js'), W = require('../sem-alibi/words.js');
const all = W.map(c => c.id), rnd = n => Math.floor(Math.random() * n);
const cfg = (n, i, r, o) => ({ players: Array.from({ length: n }, (_, k) => 'J' + k), impostors: i, rounds: r, categories: all, mode: 'classico', minutes: 0, hint: false, penalty: 0, maniac: false, maniacChance: 100, ...o });
function dealAll(g) {
  E.deal(g); const seen = [];
  while (g.phase !== 'ready') { const p = E.current(g); E.openSecret(g); seen.push([p.id, E.secretFor(g, p.id)]); E.closeSecret(g); }
  return seen;
}
function voteAll(g, f) { while (g.phase !== 'sealed') { E.openBallot(g); const o = E.options(g); E.vote(g, f(o, E.current(g))); } E.openTally(g); }

test('banco: sem repetição dentro da categoria', () => {
  for (const c of W) { A.equal(new Set(c.words).size, c.words.length, c.name); A.ok(c.words.length >= 30 && c.words.every(Boolean)); }
});
test('16000 partidas aleatórias, em todos os modos, respeitam as regras', () => {
  const wins = {}, reasons = {};
  for (let k = 0; k < 16000; k++) {
    const mode = E.MODES[k % 4].id, M = E.modeOf(mode), n = E.limits(mode, 3).min + rnd(12);
    const penalty = ['reset', 0, 1, 2, 3][rnd(5)];
    const g = E.create(cfg(n, 1 + rnd(5), 1 + rnd(12), { mode, penalty, maniac: k % 3 > 0, maniacChance: 60 }), W, []);
    const fixed = JSON.stringify([g.impostors, g.maniac, g.accomplice]);
    if (!M.chaos) A.ok(g.impostors.length >= 1);
    if (g.maniac !== null) A.ok(g.impostors.length > 1 && g.impostors.includes(g.maniac));
    A.equal(g.accomplice !== null, !!M.accomplice); A.ok(!g.impostors.includes(g.accomplice));
    let guard = 0;
    while (g.phase !== 'end') {
      A.ok(++guard < 50);
      const live = E.alive(g).map(p => p.id);
      A.equal(live.length, n - g.round + 1); A.ok(live.length >= 3);
      const seen = dealAll(g);
      A.deepEqual(seen.map(s => s[0]), live);
      for (const [id, s] of seen) {
        const imp = g.impostors.includes(id);
        A.equal(s.role, id === g.maniac ? 'maniac' : imp ? 'impostor' : id === g.accomplice ? 'accomplice' : 'player');
        if (imp) A.ok(!JSON.stringify(s).includes(g.word) && s.category === null); else A.equal(s.word, g.word);
        if (s.role === 'accomplice') A.deepEqual(s.impostors, live.filter(i => g.impostors.includes(i)).map(i => 'J' + i));
      }
      E.startTalk(g); E.startVote(g);
      voteAll(g, o => o[rnd(o.length)].id);
      while (E.tally(g).leaders.length > 1 && g.ties < 4) {
        const l = E.tally(g).leaders; E.runoff(g); A.deepEqual(g.candidates, l);
        voteAll(g, o => { A.ok(o.every(p => l.includes(p.id))); return o[rnd(o.length)].id; });
        A.equal(Object.keys(g.votes).length, live.length);
      }
      const before = g.survived; E.eliminate(g, true);
      const caught = g.impostors.includes(g.out);
      if (g.guess) { A.ok(M.guess && caught && g.out !== g.maniac); E.next(g, W, []); E.showWord(g); E.resolveGuess(g, rnd(4) === 0, W, []); }
      else E.next(g, W, []);
      const left = E.impostorsLeft(g), inn = E.alive(g).filter(p => !g.impostors.includes(p.id) && p.id !== g.accomplice).length;
      if (!g.reason && g.winner !== 'players') A.equal(g.survived, !caught ? before + 1 : penalty === 'reset' ? 0 : Math.max(0, before + 1 - penalty));
      if (g.phase !== 'end') { A.ok(inn > left || !left); A.ok(g.survived < g.rounds); }
      A.equal(JSON.stringify([g.impostors, g.maniac, g.accomplice]), fixed);
    }
    const left = E.alive(g).filter(p => g.impostors.includes(p.id)).map(p => p.id);
    if (g.winner === 'maniac') A.deepEqual(left, [g.maniac]);
    if (g.winner === 'impostor' && g.reason !== 'guess') A.ok(left.some(i => i !== g.maniac));
    if (g.winner === 'players') A.equal(left.length, 0);
    if (g.winner === 'nobody') A.equal(g.impostors.length, 0);
    A.equal(new Set(g.history.map(h => h.word)).size, g.history.length);
    wins[g.winner] = (wins[g.winner] || 0) + 1; reasons[g.reason] = (reasons[g.reason] || 0) + 1;
  }
  console.log(wins, reasons);
  for (const w of ['players', 'impostor', 'maniac', 'nobody']) A.ok(wins[w] > 20, w);
});
const kill = (g, t) => { dealAll(g); E.startTalk(g); E.startVote(g); voteAll(g, (o, me) => me.id === t ? o[0].id : t); E.eliminate(g); };
const setup = (n, imps, rounds, o) => { const g = E.create(cfg(n, imps.length, rounds, o), W, []); g.impostors = imps; return g; };
test('contagem ao perder um impostor: zerar, perder N, não alterar', () => {
  for (const [penalty, want] of [['reset', 0], [0, 3], [1, 2], [2, 1], [3, 0], [9, 0]]) {
    const g = setup(12, [10, 11], 6, { penalty });
    kill(g, 0); E.next(g, W, []); kill(g, 1); E.next(g, W, []); A.equal(g.survived, 2);
    kill(g, 10); A.equal(g.survived, want, String(penalty)); A.equal(g.winner, null); A.equal(g.drop.lost, 3 - want);
  }
});
test('Maníaco vence só como único impostor vivo', () => {
  let g = setup(7, [5, 6], 1, { penalty: 'reset' }); g.maniac = 6; kill(g, 0); A.equal(g.winner, 'impostor');
  g = setup(7, [5, 6], 1, { penalty: 'reset' }); g.maniac = 6; kill(g, 5); A.equal(g.winner, null); E.next(g, W, []); kill(g, 0); A.equal(g.winner, 'maniac');
});
test('Último palpite: certo vence, errado segue; Maníaco não palpita', () => {
  let g = setup(5, [4], 3, { mode: 'palpite' }); kill(g, 4); A.equal(g.winner, null); E.next(g, W, []); A.equal(g.phase, 'guess'); E.showWord(g); E.resolveGuess(g, true, W, []); A.equal(g.winner, 'impostor');
  g = setup(5, [4], 3, { mode: 'palpite' }); kill(g, 4); E.next(g, W, []); E.showWord(g); E.resolveGuess(g, false, W, []); A.equal(g.winner, 'players'); A.equal(g.phase, 'end');
  g = setup(9, [7, 8], 3, { mode: 'palpite' }); g.maniac = 8; kill(g, 8); A.equal(g.guess, null);
});
test('Caos: votar que não há impostor', () => {
  let g = setup(5, [], 3, { mode: 'caos' }); g.maniac = null; kill(g, E.NONE); A.equal(g.winner, 'players');
  g = setup(5, [3], 3, { mode: 'caos' }); g.maniac = null; kill(g, E.NONE); A.equal(g.winner, 'impostor'); A.equal(E.alive(g).length, 5);
  g = setup(9, [7, 8], 3, { mode: 'caos' }); g.maniac = null; kill(g, 7); E.next(g, W, []); dealAll(g); E.startTalk(g); E.startVote(g); E.openBallot(g); A.ok(!E.options(g).some(p => p.id === E.NONE));
});
test('sorteio do impostor é uniforme', () => {
  const c = Array(5).fill(0); for (let i = 0; i < 20000; i++) c[E.create(cfg(5, 1, 3), W, []).impostors[0]]++;
  c.forEach(x => A.ok(Math.abs(x - 4000) < 350, c.join()));
});
test('empate não elimina; sorteio só depois do segundo empate', () => {
  const g = E.create(cfg(4, 1, 2), W, []); dealAll(g); E.startTalk(g); E.startVote(g);
  voteAll(g, (o, me) => me.id === 0 ? 1 : me.id === 1 ? 0 : me.id === 2 ? 0 : 1);
  A.throws(() => E.eliminate(g)); A.throws(() => E.eliminate(g, true));
  E.runoff(g); voteAll(g, (o, me) => me.id === 0 ? 1 : me.id === 1 ? 0 : me.id === 2 ? 0 : 1);
  E.eliminate(g, true); A.ok([0, 1].includes(g.out));
});
test('não vota em si, em eliminado, nem fora de hora', () => {
  const g = E.create(cfg(5, 1, 3), W, []); g.impostors = [4]; dealAll(g); E.startTalk(g); E.startVote(g);
  A.throws(() => E.vote(g, 1)); E.openBallot(g); A.throws(() => E.vote(g, 0)); E.vote(g, 1);
  voteAll(g, (o, me) => me.id === 1 ? 0 : 1); E.eliminate(g); E.next(g, W, []);
  A.ok(!g.queue.includes(1)); dealAll(g); E.startTalk(g); E.startVote(g); E.openBallot(g); A.throws(() => E.vote(g, 1));
});
test('vários impostores: jogo segue até pegar todos', () => {
  const g = E.create(cfg(7, 2, 3), W, []); g.impostors = [5, 6];
  for (const t of [5, 6]) { dealAll(g); E.startTalk(g); E.startVote(g); voteAll(g, (o, me) => me.id === t ? 0 : t); E.eliminate(g);
    A.equal(g.winner, t === 6 ? 'players' : null); E.next(g, W, []); }
  A.equal(g.phase, 'end');
});
test('fechar o app esconde palavra e voto', () => {
  const g = E.create(cfg(3, 1, 1), W, []); E.deal(g); E.openSecret(g); A.ok(E.seal(g)); A.equal(g.phase, 'pass'); A.equal(g.turn, 0);
});
test('palavras recentes são evitadas e uma única categoria não esgota', () => {
  let recent = []; for (let i = 0; i < 200; i++) { const g = E.create(cfg(3, 1, 1, { categories: ['animais'] }), W, recent); A.ok(!recent.slice(-10).includes(g.word)); recent.push(g.word); }
});
