// L'émission du 24 : les séquences s'enchaînent toutes seules, sans montage.
const virgule = n => n.toFixed(1).replace('.', ',');

async function emission() {
  const cles = new Set(await Stockage.cles());
  const disponibles = DATES.map((_, s) => s).filter(s => [...cles].some(c => c.startsWith(`${s}-`)));
  const prets = {};
  for (const s of disponibles) prets[s] = !!(await Montage.enCours(s, cles));
  const aPreparer = disponibles.filter(s => !prets[s]);
  ecran.innerHTML = `<div class="page">
    <div class="entete"><button data-aller="#/">← Retour</button><h2>L’émission</h2></div>
    <p class="doux">${disponibles.length ? 'Attention : les notes sont révélées pendant la diffusion. 15 minutes au maximum.' : 'Rien à diffuser pour l’instant : aucune équipe n’a encore été filmée.'}</p>
    <div class="entete">
      <button id="preparer" ${aPreparer.length ? '' : 'disabled'}>✨ Préparer le montage (internet)</button>
      <button class="principal" id="tout" ${disponibles.length ? '' : 'disabled'}>▶ Lancer toute l’émission</button>
    </div>
    <p id="avance"></p>
    <div class="grille">${disponibles.map(s => `<button class="carte ${prets[s] ? 'finie' : ''}" data-revoir="${s}"><span class="date">${DATES[s]}</span><span class="equipe">${html(cuisine(s))}</span><span class="nom">${html(prenoms(s))}</span><span class="etat">${prets[s] ? '✓ Montage prêt' : 'Pas encore montée (extraits automatiques)'}</span></button>`).join('')}</div>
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
      message(sourdes ? `Montage prêt, mais ${sourdes} réponse(s) n’ont pas pu être écoutées.` : 'Montage prêt !');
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
    const liste = await Montage.reponses(s, cles);
    const montage = (await Montage.enCours(s, cles)) || Montage.automatique(liste);
    carton(`${DATES[s]} · ${cuisine(s)} aux fourneaux`, prenoms(s), montage.intro ? dit(montage.intro) : Voix.replique('soiree', prenoms(s), s), 3500, config.anecdotes[s], montage.intro?.texte);
    avecLutin('coucou', Lutin.auHasard(['Qui va trembler ?', 'J’ai tout filmé !', 'Accrochez-vous !']), sequences.length % 2 ? 'gauche' : 'droite');
    config.questions.forEach((question, q) => {
      const moment = montage.moments[q];
      if (!moment) return;
      carton('', question.titre, '', 1100);
      avecLutin(Lutin.auHasard(['joie', 'choc', 'malin']), '', 'traverse');
      for (const extrait of moment.extraits) {
        const r = liste.find(x => x.cle === extrait.cle);
        sequences.push({ ...extrait, note: r.note, jury: config.membres[r.j], titre: config.equipes[r.j], question: question.titre });
      }
      const notes = liste.filter(r => r.q === q && r.note !== null).map(r => ({ nom: config.membres[r.j], note: r.note }));
      const phrase = moment.commentaire;
      if (notes.length) sequences.push({ verdict: notes, question: question.titre, voix: dit(phrase), soustitre: phrase?.texte || '', duree: phrase && !phrase.son ? 4000 : 2500 });
    });
    if (montage.conclusion) carton(DATES[s], prenoms(s), dit(montage.conclusion), 2500, '', montage.conclusion.texte);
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
    if (seq.cle) {
      const { video: blob } = await Stockage.lire(seq.cle);
      if (moi !== tour) return;
      if (adresse) URL.revokeObjectURL(adresse);
      adresse = URL.createObjectURL(blob);
      calque.innerHTML = `<div class="volet"></div><div class="etiquette">${html(seq.question)}</div>${seq.note === null ? '' : `<div class="macaron">${seq.note}</div>`}
        <div class="bandeau"><small>${html(seq.titre)}</small>${html(seq.jury)}</div>`;
      Lutin.montrer(calque, ...Lutin.selonNote(seq.note), 'coin', 2.2); // il réagit au milieu de l'extrait
      const fini = () => { video.ontimeupdate = video.onended = null; video.pause(); suite(); };
      video.src = adresse;
      // seulement l'extrait choisi au montage
      video.onloadedmetadata = () => { video.currentTime = seq.debut; };
      video.ontimeupdate = () => { if (video.currentTime >= seq.fin) fini(); };
      video.onended = fini;
      video.onerror = () => plusTard(suite, 1000);
      video.play().catch(() => {});
    } else if (seq.final) {
      montrerClassement(seq.final, 0);
    } else if (seq.verdict) {
      calque.innerHTML = `<div class="carton"><p class="sur">${html(seq.question)} : les notes</p>
        <div class="verdict">${seq.verdict.map((v, k) => `<div style="animation-delay:${k * 0.15}s">${html(v.nom)}<b>${v.note}</b></div>`).join('')}</div></div>${soustitre}`;
      Lutin.montrer(calque, ...Lutin.selonVerdict(seq.verdict.map(v => v.note)), seq.soustitre ? 'coin' : 'gauche', 0.7);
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
    if (attente) plusTard(attente.action, attente.duree, attente.texte);
    else if (sequences[i].cle) video.play();
  };
  ecran.querySelector('#plein').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : ecran.querySelector('.scene').requestFullscreen();
  ecran.querySelector('#sortir').onclick = () => { nettoyage(); nettoyage = () => {}; emission(); };
  jouer(0);
}
