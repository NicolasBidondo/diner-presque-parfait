// L'émission du 24 : les séquences s'enchaînent toutes seules, sans montage.
const virgule = n => n.toFixed(1).replace('.', ',');

async function emission() {
  const cles = new Set(await Stockage.cles());
  const disponibles = DATES.map((_, s) => s).filter(s => [...cles].some(c => c.startsWith(`${s}-`)));
  ecran.innerHTML = `<div class="page">
    <div class="entete"><button data-aller="#/">← Retour</button><h2>L’émission</h2></div>
    <p class="doux">${disponibles.length ? 'Attention : les notes sont révélées pendant la diffusion.' : 'Rien à diffuser pour l’instant : aucune équipe n’a encore été filmée.'}</p>
    <div class="entete"><button class="principal" id="tout" ${disponibles.length ? '' : 'disabled'}>▶ Lancer toute l’émission</button></div>
    <div class="grille">${disponibles.map(s => `<button class="carte" data-revoir="${s}"><span class="date">${DATES[s]}</span><span class="equipe">${html(cuisine(s))}</span><span class="nom">${html(prenoms(s))}</span><span class="etat">Cette soirée seulement</span></button>`).join('')}</div>
  </div>`;
  document.getElementById('tout').onclick = () => diffuser(disponibles, cles, true);
  ecran.querySelectorAll('[data-revoir]').forEach(b => b.onclick = () => diffuser([Number(b.dataset.revoir)], cles, false));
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
  const carton = (sur, grand, voix = '', duree = 3500, potin = '') => sequences.push({ sur, grand, voix, duree, potin });
  if (avecClassement) carton('Spécial Noël en famille', 'Le Dîner Presque Parfait', Voix.replique('ouverture'), 5000);
  for (const s of soirs) {
    carton(`${DATES[s]} · ${cuisine(s)} aux fourneaux`, prenoms(s), Voix.replique('soiree', prenoms(s), s), config.anecdotes[s] ? 7000 : 4500, config.anecdotes[s]);
    config.questions.forEach((question, q) => {
      const passages = jurys(s).filter(j => cles.has(`${s}-${j}-${q}`));
      if (!passages.length) return;
      carton(question.titre, question.texte, `${Voix.replique(question.titre, '', s)} ${question.texte}`);
      passages.forEach(j => sequences.push({ cle: `${s}-${j}-${q}`, jury: config.membres[j], titre: `${question.titre} · ${config.equipes[j]}` }));
    });
  }
  if (avecClassement) {
    carton('Et maintenant…', 'Le classement !', Voix.replique('classement'), 4000);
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
    video.onended = video.onerror = null;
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

    if (seq.cle) {
      const { video: blob, note, debut, reaction, son } = await Stockage.lire(seq.cle);
      if (moi !== tour) return;
      if (adresse) URL.revokeObjectURL(adresse);
      adresse = URL.createObjectURL(blob);
      calque.innerHTML = `<div class="bandeau"><small>${html(seq.titre)}</small>${html(seq.jury)}</div>`;
      video.src = adresse;
      video.onended = () => {
        // La réaction dite en direct ce soir-là est rejouée telle quelle.
        if (reaction) {
          calque.insertAdjacentHTML('beforeend', `${note === null ? '' : `<div class="pastille">${note}/10</div>`}<div class="soustitre">${html(reaction)}</div>`);
          return plusTard(suite, son ? 1500 : 4500, son || '');
        }
        if (note === null) return suite();
        // Un commentaire sur les notes extrêmes, et de temps en temps sur les autres.
        const genre = note <= 5 ? 'note_basse' : note >= 9 ? 'note_haute' : 'note_moyenne';
        const pique = genre !== 'note_moyenne' || i % 3 === 0 ? Voix.replique(genre) : '';
        calque.insertAdjacentHTML('beforeend', `<div class="pastille">${note}/10</div>${pique ? `<div class="soustitre">${html(pique)}</div>` : ''}`);
        plusTard(suite, 2500, pique);
      };
      video.onerror = () => plusTard(suite, 1500);
      // saute la lecture de la question, déjà posée par la voix off
      video.onloadedmetadata = () => { video.currentTime = debut || 0; };
      video.play().catch(() => {});
    } else if (seq.final) {
      montrerClassement(seq.final, 0);
    } else {
      calque.innerHTML = `<div class="carton"><p class="sur">${html(seq.sur)}</p><p class="grand">${html(seq.grand)}</p>${seq.potin ? `<p class="potin">${html(seq.potin)}</p>` : ''}</div>`;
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
