/* Telas e interação. As regras ficam em engine.js. */
{
  const E = window.Engine, W = window.WORDS, { suspect, lineup, bars } = window.Art;
  const app = document.getElementById('app'), modal = document.getElementById('modal');
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];

  /* ---------- Armazenamento local ---------- */
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('semalibi.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { v === null ? localStorage.removeItem('semalibi.' + k) : localStorage.setItem('semalibi.' + k, JSON.stringify(v)); } catch { /* sem espaço ou bloqueado: o jogo segue na memória */ } }
  };
  const cfg = Object.assign({ players: [], impostors: 1, rounds: 3, categories: W.map(c => c.id), mode: 'classico', minutes: 3, hint: false, sound: true, maniac: false, maniacChance: 50, penalty: 'reset' }, store.get('config', {}));
  cfg.categories = cfg.categories.filter(id => W.some(c => c.id === id));
  let recent = store.get('recentes', []);
  let g = store.get('partida', null);
  if (g && g.v !== 2) g = null;
  if (g) E.seal(g);

  let view = 'home', chosen = null, err = '', opened = false, lock = 0, shown = '', newest = -1, tick = 0, wake = null;
  const saveCfg = () => store.set('config', cfg);
  const saveGame = () => store.set('partida', g && g.phase !== 'end' ? g : null);
  const remember = () => { recent = recent.concat(g.word).slice(-200); store.set('recentes', recent); };

  /* ---------- Som ---------- */
  let ac;
  function tone(f, t = 0, d = .12, type = 'sine', v = .16, to) {
    if (!cfg.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state !== 'running') ac.resume();
      const o = ac.createOscillator(), a = ac.createGain(), s = ac.currentTime + t;
      o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d);
      a.gain.setValueAtTime(v, s); a.gain.exponentialRampToValueAtTime(.001, s + d);
      o.connect(a).connect(ac.destination); o.start(s); o.stop(s + d);
    } catch { /* sem áudio */ }
  }
  const sfx = {
    tap: () => tone(420, 0, .06, 'triangle', .1), open: () => tone(180, 0, .3, 'triangle', .14, 520),
    stamp: () => { tone(130, 1.2, .3, 'square', .16, 38); }, alarm: () => [0, .25, .5, .9, 1.15, 1.4].forEach(t => tone(880, t, .16, 'square', .1)),
    players: () => [392, 494, 587, 784].forEach((f, i) => tone(f, .2 + i * .13, .35, 'triangle', .16)),
    impostor: () => [311, 294, 277, 208].forEach((f, i) => tone(f, .2 + i * .2, .5, 'sawtooth', .08))
  };

  /* ---------- Peças ---------- */
  const X = '<svg viewBox="0 0 20 20"><path d="M4 4 16 16M16 4 4 16"/></svg>';
  const BACK = '<svg viewBox="0 0 20 20"><path d="M12.500 3.500 6 10l6.500 6.500"/></svg>';
  const btn = (act, label, cls = '', attr = '') => `<button class="btn ${cls}" data-act="${act}" ${attr}>${label}</button>`;
  const face = (p, o) => `<span class="face">${suspect(p.id, o)}</span>`;
  // A contagem só pode voltar atrás com mais de um impostor (ou no Caos, onde ninguém sabe quantos são).
  const chaos = () => E.mode(g).chaos;
  const elastic = () => (chaos() || g.impostors.length > 1) && g.penalty !== 0;
  const roundName = () => elastic() ? `Rodada ${g.round}` : `Rodada ${g.round} de ${g.rounds}`;
  const nameOf = id => id === E.NONE ? 'Não há impostor' : E.player(g, id).name;
  const pic = (p, o) => p.id === E.NONE ? `<span class="face none"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="14"/><path d="M10.500 29.500 29.500 10.500"/></svg></span>` : face(p, o);
  const pips = () => `<div class="pips" role="img" aria-label="Impostores sobreviveram a ${g.survived} de ${g.rounds} rodadas">${Array.from({ length: g.rounds }, (_, i) => `<i class="${i < g.survived ? 'on' : ''}"></i>`).join('')}</div>`;
  const top = (info = roundName()) => `<header class="top"><span class="info">${info}</span><button class="ico" data-act="quit" aria-label="Sair da partida">${X}</button></header>`;
  const page = (cls, main, foot, head = top()) => `<div class="screen anim ${cls}">${head}<div class="main center">${main}</div><footer class="foot">${foot}</footer></div>`;
  const who = p => `<div class="who">${suspect(p.id)}</div>`;

  /* ---------- Telas ---------- */
  const installable = () => {
    try { return /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && window.top === window && window.isSecureContext; } catch { return false; }
  };
  const S = {
    home: () => `<div class="screen home"><div class="hero"><div class="title"><h1>Álibi</h1></div>${lineup()}</div>
      <div class="panel"><div>${g && g.phase !== 'end' ? btn('resume', 'Continuar partida', 'go') + btn('setup', 'Nova partida') : btn('setup', 'Nova partida', 'go')}
      ${btn('help', 'Como jogar', 'min')}${installable() ? '<p class="tip">Para instalar: toque em Compartilhar e em “Adicionar à Tela de Início”.</p>' : ''}</div></div></div>`,

    setup() {
      const n = cfg.players.length, M = E.modeOf(cfg.mode), L = E.limits(M.id, n), ok = n >= L.min, mi = L.maxImp, imp = Math.min(cfg.impostors, mi), mr = L.maxRounds(imp), r = Math.min(cfg.rounds, mr);
      const many = ok && (M.chaos ? mi > 1 : imp > 1), lose = cfg.penalty > 0 ? Math.min(cfg.penalty, r) : 0;
      const all = cfg.categories.length === W.length;
      const step = (k, title, sub, val, max) => `<div class="step"><div><h2>${title}</h2><p>${sub}</p></div>
        <button data-act="${k}" data-d="-1" ${val <= 1 ? 'disabled' : ''} aria-label="Diminuir ${title}"><svg viewBox="0 0 20 20"><path d="M3 10H17"/></svg></button><span class="n">${val}</span>
        <button data-act="${k}" data-d="1" ${val >= max ? 'disabled' : ''} aria-label="Aumentar ${title}"><svg viewBox="0 0 20 20"><path d="M3 10H17M10 3V17"/></svg></button></div>`;
      const sw = (k, t, s) => `<button class="sw" role="switch" aria-checked="${cfg[k]}" data-act="toggle" data-k="${k}"><span><b>${t}</b><small>${s}</small></span><i></i></button>`;
      const miss = !ok ? `Adicione mais ${pl(L.min - n, 'jogador', 'jogadores')}` : !cfg.categories.length ? 'Escolha uma categoria' : '';
      return `<div class="screen setup"><header class="top"><button class="ico" data-act="home" aria-label="Voltar">${BACK}</button><h1 style="font-size:32px">Nova partida</h1></header>
      <div class="main">
        <section><div class="head"><h2>Jogadores</h2><span class="soft">${n}</span></div>
          ${n ? `<ul class="people">${cfg.players.map((p, i) => `<li class="${i === newest ? 'new' : ''}">${face({ id: i })}<input id="p${i}" data-i="${i}" value="${esc(p)}" maxlength="16" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Nome do jogador ${i + 1}"><button class="x" data-act="del" data-i="${i}" aria-label="Remover ${esc(p)}">${X}</button></li>`).join('')}</ul>` : '<p class="soft">Adicione todos na ordem em que estão sentados. O celular vai passar nessa ordem.</p>'}
          ${n < E.MAX ? `<form class="add" id="add"><input id="novo" maxlength="16" placeholder="Nome do jogador" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" enterkeyhint="next" aria-label="Nome do novo jogador"><button>Adicionar</button></form>` : ''}
          <p class="err" id="err" role="alert" ${err ? '' : 'hidden'}>${esc(err)}</p></section>
        <section><h2>Modo de jogo</h2><div class="modes">${E.MODES.map(m => `<button data-act="mode" data-id="${m.id}" aria-pressed="${M.id === m.id}"><b>${m.name}</b><span>${m.desc}${m.min ? ` A partir de ${m.min} jogadores.` : ''}</span></button>`).join('')}</div></section>
        <section>${M.chaos ? `<div class="step"><div><h2>Impostores</h2><p>Sorteio secreto${ok ? `: de nenhum a ${mi}` : ''}</p></div><span class="n">?</span></div>`
            : step('imp', 'Impostores', ok ? `Até ${mi} com ${n} jogadores` : 'Adicione os jogadores primeiro', imp, ok ? mi : 1)}
          ${step('rounds', 'Rodadas', ok ? `O impostor vence se sobreviver a ${r === 1 ? 'ela' : 'todas'}. Até ${mr} com este grupo` : 'Quantas o impostor precisa sobreviver', r, ok ? mr : 1)}</section>
        ${many ? `<section><h2>Quando um impostor é eliminado</h2><p class="soft">O que acontece com as rodadas que os outros já sobreviveram.</p>
          <div class="chips">${[['reset', 'Zerar'], ['lose', 'Perder rodadas'], ['0', 'Não alterar']].map(([k, t]) => `<button data-act="penalty" data-k="${k}" aria-pressed="${k === (lose ? 'lose' : String(cfg.penalty))}">${t}</button>`).join('')}</div>
          ${lose ? step('lose', 'Rodadas perdidas', 'A rodada em que ele caiu conta antes do desconto', lose, r) : ''}
          <p class="soft small">Se os impostores chegarem à metade dos vivos${M.accomplice ? ', contando o cúmplice,' : ''} eles vencem na hora.</p></section>
        <section>${sw('maniac', 'Maníaco', 'Um dos impostores pode ser o Maníaco. Ele só vence se for o único impostor vivo no final')}
          ${cfg.maniac ? `<p class="soft">Chance de ele aparecer</p><div class="chips">${[25, 50, 75, 100].map(x => `<button data-act="chance" data-x="${x}" aria-pressed="${cfg.maniacChance === x}">${x}%</button>`).join('')}</div>` : ''}</section>`
          : `<p class="soft small">Com dois ou mais impostores, você também pode ativar o Maníaco e escolher o que acontece quando um impostor cai.</p>`}
        <section><div class="head"><h2>Categorias</h2><button data-act="allcats">${all ? 'Limpar' : 'Marcar todas'}</button></div>
          <div class="chips">${W.map(c => `<button data-act="cat" data-id="${c.id}" aria-pressed="${cfg.categories.includes(c.id)}">${c.name}</button>`).join('')}</div></section>
        <section><h2>Tempo de discussão</h2><div class="chips">${[0, 1, 2, 3, 5, 8].map(m => `<button data-act="min" data-m="${m}" aria-pressed="${cfg.minutes === m}">${m ? m + ' min' : 'Sem limite'}</button>`).join('')}</div></section>
        <section>${sw('hint', 'Ajudar o impostor', 'Ele vê a categoria da palavra')}${sw('sound', 'Sons', 'Efeitos e alarme do cronômetro')}</section>
      </div><footer class="foot">${btn('start', miss || 'Começar partida', 'go', miss ? 'disabled' : '')}</footer></div>`;
    },

    round() {
      const n = E.alive(g).length, M = E.mode(g), need = g.rounds - g.survived, k = g.impostors.length, d = g.drop;
      const first = `${M.chaos ? 'Ninguém sabe quantos impostores há. Pode não haver nenhum.' : k > 1 ? `Há ${k} impostores entre vocês.` : 'Há um impostor entre vocês.'}${M.accomplice ? ' E um cúmplice.' : ''}${M.guess ? ' Quem for pego ainda pode adivinhar a palavra.' : ''}${g.maniacOn ? ' Um deles pode ser o Maníaco.' : ''}`;
      const news = d ? (d.lost && g.penalty === 'reset' ? 'Um impostor caiu e a contagem voltou a zero.' : g.penalty ? `Um impostor caiu e ${!M.chaos && E.impostorsLeft(g) === 1 ? 'o outro perdeu' : 'os outros perderam'} ${pl(d.penalty === 'reset' ? d.lost : Math.min(d.penalty, d.lost), 'rodada', 'rodadas')}.` : 'Um impostor caiu. A contagem segue igual.')
        : M.chaos ? 'Nova palavra. A dúvida continua.' : `Nova palavra, ${E.impostorsLeft(g) > 1 ? 'mesmos impostores' : 'mesmo impostor'}.`;
      return page('', `<h1>Rodada</h1><div class="num">${g.round}</div>${pips()}
        <p class="soft">${g.round > 1 ? news : first} ${need === 1 ? (M.chaos ? 'Última rodada.' : 'Última rodada: é agora ou nunca.') : `Faltam ${need} rodadas para ${M.chaos ? 'o fim' : E.impostorsLeft(g) > 1 ? 'os impostores vencerem' : 'o impostor vencer'}.`}</p>
        <div class="gang">${g.players.map(p => `<div class="${p.alive ? '' : 'off'}">${face(p)}<span>${esc(p.name)}</span></div>`).join('')}</div>`,
        btn('deal', g.round > 1 ? 'Distribuir nova palavra' : 'Distribuir a palavra', 'go'));
    },
    pass() {
      const p = E.current(g);
      return page('', `${who(p)}<p class="soft">Passe o celular para</p><h1>${esc(p.name)}</h1><p class="soft">Só ${esc(p.name)} pode olhar a próxima tela.</p>`, btn('ready', 'Estou pronto', 'go'), top(`Palavra ${g.turn + 1} de ${g.queue.length}`));
    },
    // O envelope nasce vazio: o texto secreto só entra na página quando é aberto.
    secret: () => page('', `<button class="env" id="env" data-act="reveal" aria-label="Abrir envelope"><span class="back"></span><span class="sheet" id="sheet"></span><span class="front"></span><span class="flap"></span><span class="seal"><svg viewBox="0 0 30 30"><path d="M9 26C6 16 8 6 15 6s10 8 7 19M13 27c-3-9-2-16 2-16s4 8 2 16"/></svg></span><span class="name">${esc(E.current(g).name)}</span></button>
        <p class="soft" id="hint">Toque no envelope para abrir.</p>`, btn('hide', 'Ocultar e continuar', 'go', 'id="hide" disabled'), top(`Palavra ${g.turn + 1} de ${g.queue.length}`)),
    ready: () => page('', `<div class="num" style="font-size:96px;line-height:1">Pronto</div><h1>Todos já receberam o envelope</h1><p class="soft">Coloquem o celular no centro da mesa, onde todos vejam.</p>`, btn('talk', 'Começar discussão', 'go')),
    talk() {
      const s = E.player(g, g.starter);
      return page('', `${g.minutes ? `<div class="clock" id="clock"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45.500"/><circle class="arc" id="arc" cx="50" cy="50" r="45.500"/></svg><b id="time" role="timer"></b></div>
        <div class="row"><button data-act="pause" id="pause">Pausar</button><button data-act="more">Mais 30 s</button></div>` : '<h1>Discussão aberta</h1>'}
        <div class="first"><div>${suspect(s.id)}</div><h2>${esc(s.name)} começa</h2></div>
        <ul class="how"><li>Na sua vez, diga uma palavra ou expressão curta ligada à palavra secreta.</li><li>Não entregue a palavra: o impostor está ouvindo.</li><li>Depois da volta, discutam quem parece perdido.</li></ul>`,
        btn('vote', 'Iniciar votação', 'go'));
    },
    votePass() {
      const p = E.current(g);
      return page('', `${who(p)}<p class="soft">${g.candidates ? 'Desempate. ' : ''}Passe o celular para</p><h1>${esc(p.name)}</h1><p class="soft">O voto é secreto.</p>`, btn('booth', 'Estou pronto', 'go'), top(`${g.candidates ? 'Desempate' : 'Voto'} ${g.turn + 1} de ${g.queue.length}`));
    },
    ballot() {
      const o = E.options(g);
      return `<div class="screen anim">${top(`Voto de ${esc(E.current(g).name)}`)}<div class="main"><h1>Quem é o impostor?</h1>${chaos() && o.some(p => p.id === E.NONE) ? '<p class="soft">Se “Não há impostor” vencer a votação, a partida acaba na hora.</p>' : ''}
        <div class="ballot ${o.length > 6 ? 'many' : ''}" role="radiogroup" aria-label="Suspeitos">${o.map(p => `<button role="radio" aria-checked="false" data-act="choose" data-id="${p.id}">${pic(p)}${esc(p.name)}</button>`).join('')}</div></div>
        <footer class="foot">${btn('cast', 'Escolha um suspeito', 'go', 'id="cast" disabled')}</footer></div>`;
    },
    sealed: () => page('', `<div class="num" style="font-size:96px;line-height:1">Votos</div><h1>A urna está fechada</h1><p class="soft">Coloquem o celular no centro da mesa e vejam juntos.</p>`, btn('tally', 'Revelar resultado', 'go')),
    tally() {
      const t = E.tally(g), tie = t.leaders.length > 1, max = Math.max(...t.rows.map(r => r.n), 1);
      const names = list(t.leaders.map(id => esc(nameOf(id)))), none = !tie && t.leaders[0] === E.NONE;
      return page('', `<h1>${tie ? 'Empate' : none ? 'O grupo diz que não há impostor' : `${names} foi quem mais recebeu votos`}</h1><p class="soft">${tie ? `${names} empataram. Todos votam de novo, só entre eles.` : none ? 'Será que está certo?' : 'Sem álibi, sai do jogo. Mas era mesmo o impostor?'}</p>
        <ul class="tally">${t.rows.map(r => `<li class="${t.leaders.includes(r.id) ? 'lead' : ''}">${pic(r)}<span>${esc(r.name)}</span><span class="bar"><i style="--w:${r.n / max * 100}%"></i></span><b>${r.n}</b></li>`).join('')}</ul>`,
        tie ? btn('runoff', 'Votar de novo', 'go') + (g.ties > 1 ? btn('lot', 'Sortear entre os empatados') : '') : btn('judge', none ? 'Revelar a verdade' : 'Revelar identidade', 'go'));
    },
    verdict() {
      if (g.out === E.NONE) return page('', `<div class="num" style="font-size:88px;line-height:1">Caso</div><h1>encerrado pelo grupo</h1><p class="soft late">${g.winner === 'players' ? 'E o grupo estava certo.' : 'Mas havia impostor entre vocês.'}</p>`, btn('next', 'Ver o final', 'go late'));
      const p = E.player(g, g.out), bad = g.impostors.includes(p.id), left = E.impostorsLeft(g), acc = p.id === g.accomplice, M = E.mode(g);
      const title = bad ? (left ? 'Um a menos' : 'Impostor capturado') : acc ? 'O cúmplice caiu' : M.chaos ? 'Era inocente' : left > 1 ? 'Os impostores sobreviveram' : 'O impostor sobreviveu';
      const text = bad ? (g.guess ? `Mas ${esc(p.name)} ainda tem um palpite: se disser a palavra secreta, ${g.impostors.length > 1 ? 'os impostores vencem' : 'vence a partida'}.`
        : left ? (M.chaos ? 'Ainda há impostor entre vocês.' : `Ainda ${left === 1 ? 'há um impostor' : `há ${left} impostores`} entre vocês.`) : 'O grupo acertou.')
        : acc ? `${esc(p.name)} sabia de tudo, mas não era o impostor.` : `${esc(p.name)} era inocente e está fora do jogo.`;
      return page('', `<div class="shot"><div class="pic">${suspect(p.id, { mask: bad })}</div><p>${esc(p.name)}</p><span class="stamp ${bad || acc ? '' : 'ok'}">${p.id === g.maniac ? 'Maníaco' : bad ? 'Impostor' : acc ? 'Cúmplice' : 'Inocente'}</span></div>
        <h1 class="late">${title}</h1><p class="soft late">${text}</p>`, btn('next', g.guess ? 'Dar o último palpite' : g.winner ? 'Ver o final' : 'Próxima rodada', 'go late'));
    },
    guess() {
      const p = E.player(g, g.out);
      return page('', `${who(p)}<h1>${esc(p.name)}, qual era a palavra?</h1><p class="soft">Diga seu palpite em voz alta. Só vale um. Ninguém pode ajudar.</p>`, btn('showWord', 'Já falei, revelar a palavra', 'go'));
    },
    guessed: () => page('', `<p class="soft">A palavra era</p><h1 class="word">${esc(g.word)}</h1><p class="soft">${esc(nameOf(g.out))} acertou?</p>`, btn('right', 'Acertou', 'go') + btn('wrong', 'Errou')),
    end() {
      const w = g.winner, imps = g.impostors.map(id => E.player(g, id)), multi = imps.length > 1, nm = list(imps.map(p => esc(p.name)));
      const free = imps.filter(p => p.alive), man = g.maniac !== null ? E.player(g, g.maniac) : null, acc = g.accomplice !== null ? E.player(g, g.accomplice) : null;
      const title = { players: 'Vitória dos jogadores', impostor: `Vitória ${multi ? 'dos impostores' : 'do impostor'}`, maniac: 'Vitória do Maníaco', nobody: 'Ninguém venceu' }[w];
      const were = multi ? `${nm} eram os impostores.` : imps.length ? `${nm} era o impostor.` : 'Não havia impostor.';
      const how = w === 'players' ? (imps.length ? `Caso resolvido na rodada ${g.round}.` : 'O grupo percebeu a tempo.')
        : w === 'nobody' ? 'Vocês só eliminaram inocentes.'
        : g.reason === 'guess' ? `${esc(nameOf(g.out))} caiu, mas adivinhou a palavra.`
        : g.reason === 'closed' ? 'O grupo encerrou o caso cedo demais.'
        : g.reason === 'majority' ? 'Já não havia inocentes suficientes para vencer a votação.'
        : elastic() ? `A contagem chegou a ${pl(g.rounds, 'rodada', 'rodadas')}.` : `${free.length > 1 ? 'Sobreviveram' : 'Sobreviveu'} a ${pl(g.rounds, 'rodada', 'rodadas')}.`;
      const extra = [
        man && w === 'maniac' ? `${esc(man.name)} era o Maníaco e vence sem dividir a vitória com os outros impostores.` : man && w === 'impostor' ? `${esc(man.name)} era o Maníaco e não vence${man.alive ? ', porque outro impostor sobreviveu' : ''}.` : '',
        acc ? `${esc(acc.name)} era o cúmplice e ${w === 'players' ? 'perde junto' : 'vence junto'}.` : ''].filter(Boolean);
      const tag = p => `${esc(p.name)}, ${p === man ? 'maníaco, ' : ''}${p.alive ? 'escapou' : `caiu na rodada ${p.outRound}`}`;
      const art = imps.length ? `<div class="culprits ${multi ? 'multi' : ''}">${imps.map(p => `<div><div class="cell">${suspect(p.id, { mask: true })}${p.alive ? '' : bars}</div>${multi ? `<p class="free">${tag(p)}</p>` : ''}</div>`).join('')}</div>`
        : `<div class="gang">${g.players.map(p => `<div class="${p.alive ? '' : 'off'}">${face(p)}<span>${esc(p.name)}</span></div>`).join('')}</div>`;
      return page(`end ${w === 'maniac' ? 'impostor maniac' : w}`, `${art}<h1>${title}</h1><p class="soft">${were} ${how}</p>${extra.map(x => `<p>${x}</p>`).join('')}
        <ul class="log">${g.history.map(h => `<li><b>${esc(h.word)}</b><span>${h.out === E.NONE ? 'Caso encerrado' : 'Saiu ' + esc(nameOf(h.out))}</span></li>`).join('')}</ul>`,
        btn('again', 'Jogar de novo', 'go') + btn('setup', 'Mudar configuração') + btn('home', 'Início', 'min'), '<div class="top" style="min-height:calc(var(--t) + 14px);padding-bottom:0"></div>');
    }
  };

  function render() {
    const id = view === 'game' ? g.phase : view;
    const keep = id === 'setup' && shown === 'setup' ? app.querySelector('.main').scrollTop : null;
    clearInterval(tick); chosen = null; opened = false;
    app.innerHTML = S[id]();
    if (keep !== null) app.querySelector('.main').scrollTop = keep;
    if (id !== shown || view === 'game') lock = performance.now() + 320; // evita que um toque duplo atravesse a tela seguinte
    shown = id;
    if (id === 'talk') { clock(); tick = setInterval(clock, 250); }
    awake(view === 'game');
  }

  /* ---------- Cronômetro: usa a hora real, então continua certo se a tela apagar ---------- */
  function left() { const t = g.talk; return t.end ? Math.max(0, t.end - Date.now()) : t.left; }
  function clock() {
    if (!g || g.phase !== 'talk' || !g.minutes) return;
    const el = document.getElementById('clock'); if (!el) return;
    const ms = left(), s = Math.ceil(ms / 1000);
    document.getElementById('time').textContent = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Fim';
    document.getElementById('arc').style.strokeDashoffset = 286 * (1 - Math.min(1, ms / g.talk.total));
    document.getElementById('pause').textContent = g.talk.end ? 'Pausar' : 'Retomar';
    document.getElementById('pause').disabled = !s;
    el.classList.toggle('low', s <= 15); el.classList.toggle('over', !s);
    if (!s && !g.talk.rang) { g.talk.rang = true; sfx.alarm(); saveGame(); }
  }
  async function awake(on) {
    try {
      if (on && !wake && navigator.wakeLock && !document.hidden) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
      else if (!on && wake) { await wake.release(); wake = null; }
    } catch { wake = null; }
  }

  /* ---------- Janelas ---------- */
  function dialog(html) { modal.innerHTML = `<div class="sheetbox" role="dialog" aria-modal="true">${html}</div>`; modal.hidden = false; }
  const close = () => { modal.hidden = true; modal.innerHTML = ''; };

  /* ---------- Jogadores ---------- */
  const dup = (name, i) => cfg.players.some((p, j) => j !== i && p.toLowerCase() === name.toLowerCase());
  const clean = s => s.replace(/\s+/g, ' ').trim().slice(0, 16);
  function addPlayer() {
    const el = document.getElementById('novo'), name = clean(el.value);
    if (!name) err = cfg.players.length ? '' : 'Digite um nome.';
    else if (dup(name, -1)) { err = `Já existe ${name}. Use outro nome ou apelido.`; const e = document.getElementById('err'); e.textContent = err; e.hidden = false; return; }
    else { cfg.players.push(name); err = ''; newest = cfg.players.length - 1; saveCfg(); }
    render(); newest = -1;
    const n = document.getElementById('novo');
    if (n) { n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' }); }
  }
  // Aproveita um nome digitado mas ainda não adicionado
  function takePending() {
    const el = document.getElementById('novo'), name = el && clean(el.value);
    if (name && !dup(name, -1)) { cfg.players.push(name); saveCfg(); return true; }
  }

  function newGame() {
    g = E.create(cfg, W, recent);
    // Só avisa que pode haver Maníaco quando a opção vale para esta partida.
    g.maniacOn = cfg.maniac && (E.mode(g).chaos ? E.limits(g.mode, g.players.length).maxImp > 1 : g.impostors.length > 1);
    remember(); view = 'game';
  }
  const roundsNow = () => { const L = E.limits(cfg.mode, cfg.players.length); return Math.min(cfg.rounds, L.maxRounds(Math.min(cfg.impostors, L.maxImp))); };
  const after = () => { if (g.phase === 'end') sfx[g.winner === 'players' ? 'players' : 'impostor'](); else if (g.phase === 'round') remember(); };
  const phase = f => () => { f(); saveGame(); render(); };

  /* ---------- Ações dos botões ---------- */
  const A = {
    home() { view = 'home'; err = ''; if (g && g.phase === 'end') g = null; render(); },
    setup() { view = 'setup'; err = ''; if (g && g.phase === 'end') g = null; render(); },
    resume() { view = 'game'; render(); },
    help() {
      dialog(`<h1>Como jogar</h1><ul class="how"><li>O celular passa de mão em mão. Cada um abre seu envelope e vê a palavra. O impostor só descobre que é o impostor.</li><li>Cada jogador diz uma palavra ligada à secreta, sem entregar demais.</li><li>Todos votam em segredo. Quem recebe mais votos sai do jogo.</li><li>Pegaram o impostor? O grupo vence. Se não, vem outra rodada com outra palavra.</li><li>O impostor vence se sobreviver a todas as rodadas.</li></ul><h2>Modos</h2><ul class="how">${E.MODES.map(m => `<li><b>${m.name}.</b> ${m.desc}</li>`).join('')}<li><b>Maníaco.</b> Opção para partidas com mais de um impostor. Ele só vence se for o único impostor vivo no final.</li></ul><div class="btns">${btn('close', 'Entendi', 'go')}</div>`);
    },
    close, quit() {
      dialog(`<h1>Sair da partida?</h1><p>Você pode voltar ao início e continuar depois, ou encerrar de vez.</p><div class="btns">${btn('close', 'Continuar jogando', 'go')}${btn('leave', 'Ir para o início')}${btn('abort', 'Encerrar partida')}</div>`);
    },
    leave() { close(); E.seal(g); if (g.talk && g.talk.end) { g.talk.left = left(); g.talk.end = 0; } saveGame(); view = 'home'; render(); },
    abort() { close(); g = null; saveGame(); view = 'home'; render(); },
    del(b) { cfg.players.splice(+b.dataset.i, 1); err = ''; saveCfg(); render(); },
    imp(b) { const L = E.limits(cfg.mode, cfg.players.length); cfg.impostors = Math.min(cfg.impostors, L.maxImp) + +b.dataset.d; saveCfg(); render(); },
    rounds(b) { cfg.rounds = roundsNow() + +b.dataset.d; saveCfg(); render(); },
    lose(b) { cfg.penalty = Math.min(cfg.penalty, roundsNow()) + +b.dataset.d; saveCfg(); render(); },
    penalty(b) { const k = b.dataset.k; cfg.penalty = k === 'lose' ? cfg.penalty || 1 : k === 'reset' ? k : 0; if (k === 'lose' && cfg.penalty === 'reset') cfg.penalty = 1; saveCfg(); render(); },
    chance(b) { cfg.maniacChance = +b.dataset.x; saveCfg(); render(); },
    cat(b) { const id = b.dataset.id, i = cfg.categories.indexOf(id); i < 0 ? cfg.categories.push(id) : cfg.categories.splice(i, 1); saveCfg(); render(); },
    allcats() { cfg.categories = cfg.categories.length === W.length ? [] : W.map(c => c.id); saveCfg(); render(); },
    min(b) { cfg.minutes = +b.dataset.m; saveCfg(); render(); },
    mode(b) { cfg.mode = b.dataset.id; saveCfg(); render(); },
    toggle(b) { cfg[b.dataset.k] = !cfg[b.dataset.k]; saveCfg(); render(); },
    start: phase(() => { takePending(); newGame(); }),
    again: phase(newGame),
    deal: phase(() => E.deal(g)),
    ready: phase(() => E.openSecret(g)),
    reveal() {
      if (opened) return; opened = true;
      const s = E.secretFor(g, E.current(g).id), who = { impostor: 'Impostor', maniac: 'Maníaco' }[s.role], big = who || s.word;
      const head = who ? 'Você é o' : s.role === 'accomplice' ? 'Você é o cúmplice. A palavra é' : 'A palavra é';
      const foot = s.role === 'maniac' ? 'Vença como o único impostor vivo' + (s.category ? '. Categoria: ' + s.category : '') : s.role === 'accomplice' ? (s.impostors.length > 1 ? 'Impostores: ' : 'Impostor: ') + list(s.impostors) : s.category ? 'Categoria: ' + s.category : 'Finja que sabe a palavra';
      // Mesmo papel, mesmas cores e mesmo formato para todos: quem está ao lado não distingue os papéis.
      const fs = Math.min(/\s/.test(big) ? 34 : 46, Math.min(innerWidth, 440) * 1.15 / Math.max(...big.split(/\s/).map(w => w.length))) * (s.role === 'accomplice' && s.impostors.length > 1 ? .75 : 1);
      document.getElementById('sheet').innerHTML = `<p>${head}</p><strong style="font-size:${fs}px">${esc(big)}</strong><p>${esc(foot)}</p>`;
      const env = document.getElementById('env'); env.classList.add('open'); env.setAttribute('aria-label', 'Envelope aberto');
      document.getElementById('hint').textContent = 'Memorize e oculte antes de passar o celular.';
      document.getElementById('hide').disabled = false; lock = performance.now() + 500; sfx.open();
    },
    hide: phase(() => { document.getElementById('sheet').textContent = ''; E.closeSecret(g); }),
    talk: phase(() => { E.startTalk(g); const t = g.minutes * 60000; g.talk = { total: t, left: t, end: Date.now() + t, rang: false }; }),
    pause() { const t = g.talk; if (t.end) { t.left = left(); t.end = 0; } else t.end = Date.now() + t.left; saveGame(); clock(); },
    more() { const t = g.talk, l = left() + 30000; t.total = Math.max(t.total, l); t.rang = false; if (t.end) t.end = Date.now() + l; else t.left = l; saveGame(); clock(); },
    vote: phase(() => E.startVote(g)),
    booth: phase(() => E.openBallot(g)),
    choose(b) {
      chosen = +b.dataset.id;
      app.querySelectorAll('[role=radio]').forEach(x => x.setAttribute('aria-checked', x === b));
      const c = document.getElementById('cast'); c.disabled = false; c.textContent = chosen === E.NONE ? 'Votar que não há impostor' : `Votar em ${nameOf(chosen)}`;
    },
    cast: phase(() => E.vote(g, chosen)),
    tally: phase(() => E.openTally(g)),
    runoff: phase(() => E.runoff(g)),
    judge: phase(() => { E.eliminate(g); sfx.stamp(); }),
    lot: phase(() => { E.eliminate(g, true); sfx.stamp(); }),
    next: phase(() => { E.next(g, W, recent); after(); }),
    showWord: phase(() => { E.showWord(g); sfx.open(); }),
    right: phase(() => { E.resolveGuess(g, true, W, recent); after(); }),
    wrong: phase(() => { E.resolveGuess(g, false, W, recent); after(); })
  };

  document.addEventListener('click', e => {
    if (e.target === modal) return close();
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled || performance.now() < lock) return;
    if (b.dataset.act !== 'reveal') sfx.tap();
    A[b.dataset.act](b);
  });
  document.addEventListener('submit', e => { e.preventDefault(); addPlayer(); });
  document.addEventListener('change', e => {
    const i = e.target.dataset.i; if (i === undefined) return;
    const name = clean(e.target.value);
    if (!name || dup(name, +i)) { err = name ? `Já existe ${name}. Use outro nome ou apelido.` : ''; e.target.value = cfg.players[i]; }
    else { cfg.players[i] = name; e.target.value = name; err = ''; saveCfg(); }
    const m = document.getElementById('err'); m.textContent = err; m.hidden = !err;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !modal.hidden) close();
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.i !== undefined) e.target.blur();
  });
  document.addEventListener('gesturestart', e => e.preventDefault());

  // Ao sair do app, some com qualquer segredo (inclusive da miniatura do seletor de apps).
  const conceal = () => { if (view === 'game' && g && E.seal(g)) { saveGame(); render(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) conceal(); else if (view === 'game') awake(true); });
  window.addEventListener('pagehide', conceal);
  window.addEventListener('blur', conceal);

  render();
  // Em localhost o cache só liga com ?offline, para não atrapalhar quem edita os arquivos.
  try { if ('serviceWorker' in navigator && window.isSecureContext && (location.hostname !== 'localhost' || location.search === '?offline')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage('conferir')).catch(() => {}); } catch { /* sem modo offline neste endereço */ }
  try { navigator.storage?.persist?.().catch(() => {}); } catch { /* opcional */ }
}
