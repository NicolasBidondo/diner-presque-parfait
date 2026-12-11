// L'émission du 24 : les séquences s'enchaînent toutes seules, sans montage.
const virgule = n => n.toFixed(1).replace('.', ',');

async function emission() {
  const cles = new Set(await Stockage.cles());
  const disponibles = DATES.map((_, s) => s).filter(s => prisesDe(cles, s).length || [...cles].some(c => c.startsWith(`${s}-`)));
  const prets = {};
  for (const s of disponibles) prets[s] = !!(await Montage.enCours(s, cles));
  const aPreparer = disponibles.filter(s => !prets[s]);
  ecran.innerHTML = `<div class="page">
    <div class="entete"><button data-aller="#/">← Retour</button><h2>L’émission</h2></div>
    <p class="doux">${disponibles.length ? 'Les notes ne sortent des enveloppes qu’avec « Lancer toute l’émission ». Toucher une soirée la montre sans les notes.' : 'Rien à diffuser pour l’instant : rien n’a encore été filmé.'}</p>
    <div class="entete">
      <button id="preparer" ${aPreparer.length ? '' : 'disabled'}>✨ Préparer le montage (internet)</button>
      <button class="principal" id="tout" ${disponibles.length ? '' : 'disabled'}>▶ Lancer toute l’émission</button>
    </div>
    <p id="avance"></p>
    <div class="grille">${disponibles.map(s => `<button class="carte ${prets[s] ? 'finie' : ''}" data-revoir="${s}"><span class="date">${DATES[s]}</span><span class="equipe">${html(cuisine(s))}</span><span class="nom">${html(prenoms(s))}</span><span class="etat">${prets[s] ? '✓ Montage prêt' : 'Pas encore montée (sans voix off)'}</span></button>`).join('')}</div>
  </div>`;
  document.getElementById('tout').onclick = () => diffuser(disponibles, cles, true);
  ecran.querySelectorAll('[data-revoir]').forEach(bouton => bouton.onclick = () => diffuser([Number(bouton.dataset.revoir)], cles, false));

  const bouton = document.getElementById('preparer'), avance = document.getElementById('avance');
  bouton.onclick = async () => {
    const empeche = await Direct.empechement();
    if (empeche) return void (avance.textContent = `Pas possible : ${empeche}.`);
    bouton.disabled = true;
    const veille = await resterAllume();
    let sourdes = 0;
    try {
      for (const [rang, s] of aPreparer.entries()) {
        sourdes += await Montage.preparer(s, cles, etape => { avance.textContent = `Soirée ${rang + 1} sur ${aPreparer.length} : ${etape}… Restez sur cet écran.`; });
      }
      if (!avance.isConnected) return;
      await emission();
      message(sourdes ? `Montage prêt, mais ${sourdes} vidéo(s) n’ont pas pu être écoutées.` : 'Montage prêt !');
    } catch (e) {
      avance.textContent = `Le montage s’est arrêté : ${e.message}. Touchez de nouveau pour reprendre.`;
      bouton.disabled = false;
    } finally { veille?.release(); }
  };
}

async function classement() {
  const resultats = [];
  for (let s = 0; s < DATES.length; s++) {
    const moyennes = [];
    for (const j of jurys(s)) {
      const notes = [];
      for (let q = 0; q < config.questions.length; q++) {
        const r = await Stockage.lire(`${s}-${j}-${q}`);
        if (r && r.note !== null) notes.push(r.note);
      }
      if (notes.length) moyennes.push(notes.reduce((a, b) => a + b, 0) / notes.length);
    }
    if (moyennes.length) resultats.push({ nom: prenoms(s), score: moyennes.reduce((a, b) => a + b, 0) / moyennes.length });
  }
  return resultats.sort((a, b) => b.score - a.score);
}

async function diffuser(soirs, cles, avecClassement) {
  const sequences = [];
  const carton = (sur, grand, voix = '', duree = 3500, potin = '', soustitre = '') => sequences.push({ sur, grand, voix, duree, potin, soustitre });
  const dit = phrase => phrase?.son || '';
  const avecLutin = (...apparition) => { sequences.at(-1).lutin = apparition; };
  if (avecClassement) {
    carton('Spécial Noël en famille', 'Le Dîner Presque Parfait', Voix.replique('ouverture'), 4000);
    avecLutin('joie', 'C’est parti !', 'droite');
  }
  for (const s of soirs) {
    const matiere = await Montage.matiere(s, cles);
    const montage = (await Montage.enCours(s, cles)) || Montage.automatique(matiere);
    carton(`${DATES[s]} · ${cuisine(s)} aux fourneaux`, prenoms(s), montage.intro ? dit(montage.intro) : Voix.replique('soiree', prenoms(s), s), 3500, config.anecdotes[s], montage.intro?.texte);
    avecLutin('coucou', Lutin.auHasard(['Qui va trembler ?', 'J’ai tout filmé !', 'Accrochez-vous !']), sequences.length % 2 ? 'gauche' : 'droite');
    for (const { id, titre } of Montage.MOMENTS()) {
      const moment = montage.moments[id];
      if (!moment) continue;
      const phrase = moment.narration;
      // la voix off raconte sur les images (ou sur un carton s'il n'y en a pas)
      if (moment.fond) sequences.push({ fond: moment.fond, titreMoment: titre, voix: dit(phrase), soustitre: phrase?.texte || '', duree: 4500 });
      else {
        carton('', titre, dit(phrase), phrase ? 2500 : 1100, '', phrase?.texte);
        avecLutin(Lutin.auHasard(['joie', 'choc', 'malin']), '', 'traverse');
      }
      if (moment.direct) sequences.push({ ...moment.direct, question: titre });
      for (const aparte of moment.apartes) {
        const r = matiere.reponses.find(x => x.cle === aparte.cle);
        sequences.push({ ...aparte, question: `${titre} · en aparté`, jury: config.membres[r.j], titre: config.equipes[r.j] });
      }
    }
    if (montage.conclusion) carton(DATES[s], prenoms(s), dit(montage.conclusion), 2500, '', montage.conclusion.texte);
  }
  if (avecClassement) {
    carton('Les notes secrètes', 'Les enveloppes !', Voix.replique('enveloppes'), 3000);
    avecLutin('choc', 'Je n’ose pas regarder !', 'droite');
    for (const s of soirs) {
      const lignes = [];
      for (const j of jurys(s)) {
        const notes = [];
        for (let q = 0; q < config.questions.length; q++) {
          if (config.questions[q].note) notes.push((await Stockage.lire(`${s}-${j}-${q}`))?.note ?? null);
        }
        if (notes.some(n => n !== null)) lignes.push({ nom: config.membres[j], notes });
      }
      if (lignes.length) sequences.push({ enveloppe: lignes, nom: prenoms(s), voix: Voix.replique('enveloppe', prenoms(s)), duree: 9000 });
    }
  }
  if (avecClassement) {
    carton('Et maintenant…', 'Le classement !', Voix.replique('classement'), 3000);
    sequences.push({ final: await classement() });
  }

  ecran.innerHTML = `<div class="scene">
    <video playsinline></video><div class="calque"></div>
    <div class="telecommande">
      <button id="avant">⏮</button><button id="pause">⏯</button><button id="apres">⏭</button>
      <button id="plein">⛶</button><button id="sortir">✕</button>
    </div>
  </div>`;
  const video = ecran.querySelector('video');
  const calque = ecran.querySelector('.calque');
  let i = 0, tour = 0, minuteur, adresse, veille = await resterAllume(), enPause = false, attente = null;

  const taire = () => {
    clearTimeout(minuteur);
    Voix.taire();
    video.onended = video.onerror = video.ontimeupdate = video.onloadedmetadata = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.loop = false;
    video.volume = 1;
  };
  nettoyage = () => {
    tour++;
    taire();
    veille?.release();
    if (adresse) URL.revokeObjectURL(adresse);
    if (document.fullscreenElement) document.exitFullscreen();
  };
  // Passe à la suite quand le temps est écoulé ET que la voix off a fini.
  const plusTard = (action, duree, texte = '') => {
    attente = { action, duree, texte };
    clearTimeout(minuteur);
    if (enPause) return;
    const moi = tour, prevu = attente;
    const parole = Voix.dire(texte);
    minuteur = setTimeout(() => parole.then(() => {
      if (moi === tour && attente === prevu && !enPause) action();
    }), duree);
  };

  async function jouer(n) {
    taire();
    const moi = ++tour;
    i = Math.max(0, Math.min(n, sequences.length - 1));
    attente = null;
    enPause = false;
    const seq = sequences[i];
    const suite = () => (i < sequences.length - 1 ? jouer(i + 1) : null);

    const soustitre = seq.soustitre ? `<div class="soustitre">${html(seq.soustitre)}</div>` : '';
    if (seq.cle || seq.fond) {
      const { video: blob } = await Stockage.lire(seq.cle || seq.fond);
      if (moi !== tour) return;
      if (adresse) URL.revokeObjectURL(adresse);
      adresse = URL.createObjectURL(blob);
      video.src = adresse;
      if (seq.fond) {
        // images d'ambiance, son baissé, pendant que le père Noël raconte
        calque.innerHTML = `<div class="volet"></div><div class="etiquette">${html(seq.titreMoment)}</div>${soustitre}`;
        video.volume = 0.15;
        video.loop = true;
        video.play().catch(() => {});
        plusTard(suite, seq.duree, seq.voix);
        return;
      }
      calque.innerHTML = `<div class="volet"></div><div class="etiquette">${html(seq.question)}</div>
        ${seq.jury ? `<div class="bandeau"><small>${html(seq.titre)}</small>${html(seq.jury)}</div>` : ''}`;
      // il réagit au milieu de l'extrait
      if (seq.jury) Lutin.montrer(calque, Lutin.auHasard(['joie', 'choc', 'malin', 'curieux']), Lutin.auHasard(['Oh !', 'Hi hi hi !', 'Ça balance !', 'J’ai bien entendu ?']), 'coin', 2.2);
      const fini = () => { video.ontimeupdate = video.onended = null; video.pause(); suite(); };
      // seulement l'extrait choisi au montage
      video.onloadedmetadata = () => { video.currentTime = seq.debut; };
      video.ontimeupdate = () => { if (video.currentTime >= seq.fin) fini(); };
      video.onended = fini;
      video.onerror = () => plusTard(suite, 1000);
      video.play().catch(() => {});
    } else if (seq.final) {
      montrerClassement(seq.final, 0);
    } else if (seq.enveloppe) {
      const criteres = config.questions.filter(q => q.note).map(q => q.titre);
      calque.innerHTML = `<div class="carton"><div class="enveloppe"><i></i></div><p class="sur">L’enveloppe de ${html(seq.nom)}</p>
        <table class="notes-secretes"><tr><th></th>${criteres.map(c => `<th>${html(c)}</th>`).join('')}</tr>
        ${seq.enveloppe.map((l, k) => `<tr style="animation-delay:${1 + k * 0.9}s"><th>${html(l.nom)}</th>${l.notes.map(n => `<td>${n ?? '–'}</td>`).join('')}</tr>`).join('')}</table></div>`;
      Lutin.montrer(calque, ...Lutin.selonVerdict(seq.enveloppe.flatMap(l => l.notes).filter(n => n !== null)), 'coin', 4.5);
      plusTard(suite, seq.duree, seq.voix);
    } else {
      calque.innerHTML = `<div class="carton"><p class="sur">${html(seq.sur)}</p><p class="grand">${html(seq.grand)}</p>${seq.potin ? `<p class="potin">${html(seq.potin)}</p>` : ''}</div>${soustitre}`;
      if (seq.lutin) Lutin.montrer(calque, ...seq.lutin);
      plusTard(suite, seq.duree, seq.voix);
    }
  }

  // On dévoile du dernier au premier, un toucher à la fois.
  function montrerClassement(resultats, devoiles) {
    calque.innerHTML = `<div class="carton"><p class="sur">Le classement</p><div class="classement">
      ${resultats.map((r, k) => {
        const visible = k >= resultats.length - devoiles;
        const rang = resultats.findIndex(x => x.score.toFixed(1) === r.score.toFixed(1)) + 1;
        return visible
          ? `<div class="rang ${rang === 1 ? 'premier' : ''}"><span>${rang === 1 ? '🏆' : rang + '.'} ${html(r.nom)}</span><span>${virgule(r.score)}/10</span></div>`
          : `<div class="rang secret"><span>${k + 1}. ?</span></div>`;
      }).join('')}</div>
      ${devoiles < resultats.length ? '<button class="principal" id="devoiler">Dévoiler</button>' : ''}</div>`;
    const gagne = devoiles === resultats.length && devoiles > 0;
    Lutin.montrer(calque, ...(gagne ? ['joie', 'CHAMPIONS !'] : devoiles ? ['choc', 'Oh là là…'] : ['curieux', 'Roulement de tambour…']), 'coin');
    if (gagne) Lutin.confettis(calque);
    if (devoiles) {
      const r = resultats[resultats.length - devoiles];
      const fini = devoiles === resultats.length;
      Voix.dire(fini ? Voix.replique('gagnant', r.nom) : [Voix.replique('noms', r.nom), Voix.replique('devoile')]);
    }
    const bouton = calque.querySelector('#devoiler');
    if (bouton) bouton.onclick = () => montrerClassement(resultats, devoiles + 1);
  }

  ecran.querySelector('#avant').onclick = () => jouer(i - 1);
  ecran.querySelector('#apres').onclick = () => jouer(i + 1);
  ecran.querySelector('#pause').onclick = () => {
    enPause = !enPause;
    if (enPause) { clearTimeout(minuteur); Voix.taire(); video.pause(); return; }
    if (sequences[i].cle || sequences[i].fond) video.play();
    if (attente) plusTard(attente.action, attente.duree, attente.texte);
  };
  ecran.querySelector('#plein').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : ecran.querySelector('.scene').requestFullscreen();
  ecran.querySelector('#sortir').onclick = () => { nettoyage(); nettoyage = () => {}; emission(); };
  jouer(0);
}
