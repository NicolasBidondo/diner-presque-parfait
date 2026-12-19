// Le passage filmé : après « C'est parti », tout s'enchaîne sans rien toucher.
async function passage(s, j) {
  const cles = new Set(await Stockage.cles());
  const questions = config.questions;
  let q = questions.findIndex((_, i) => !cles.has(`${s}-${j}-${i}`));
  if (q < 0) return aller(`#/soir/${s}`);

  ecran.innerHTML = `<div class="plateau">
    <video autoplay muted playsinline></video>
    <div class="haut"><button id="quitter">✕</button><div class="question"></div><div class="chrono cache"></div></div>
    <div class="rec cache">● ON FILME</div>
    <div class="jauge cache"><i></i></div>
    <div class="bas">
      <div class="lue cache"></div>
      <p class="aide"></p>
      <div class="notes cache">${[1,2,3,4,5,6,7,8,9,10].map(n => `<button data-note="${n}">${n}</button>`).join('')}</div>
      <div class="actions"><button id="partir" class="principal cache">C’est parti !</button></div>
    </div>
  </div>`;
  const $ = sel => ecran.querySelector(sel);
  const voir = (sel, oui) => $(sel).classList.toggle('cache', !oui);
  let flux, camera, veille, parti = false;
  let regard = null, minuteur = null;
  const arret = new AbortController(); // coupe la réaction en cours si on quitte
  let panne = ''; // pourquoi le père Noël en direct n'a pas réagi
  const empeche = config.direct ? await Direct.empechement() : '';

  nettoyage = () => {
    parti = true;
    arret.abort();
    Voix.taire();
    clearTimeout(minuteur);
    clearTimeout(regard);
    if (camera && camera.state !== 'inactive') { camera.onstop = null; camera.stop(); }
    flux?.getTracks().forEach(t => t.stop());
    veille?.release();
  };
  $('#quitter').onclick = () => aller(`#/soir/${s}`);

  try {
    flux = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch {
    $('.aide').textContent = 'Impossible d’ouvrir la caméra. Autorisez la caméra et le micro, puis revenez sur cet écran.';
    return;
  }
  if (parti) return flux.getTracks().forEach(t => t.stop());
  $('video').srcObject = flux;
  veille = await resterAllume();

  const attendre = ms => new Promise(ok => { minuteur = setTimeout(ok, ms); });

  // Regarde la caméra en continu. Une carte vue 3 fois de suite est retenue.
  function guetter(quandLue) {
    clearTimeout(regard);
    let derniere = 0, fois = 0;
    const voirImage = () => {
      if (!$('video')) return; // on a quitté l’écran
      const vues = Lecture.lireVideo($('video'));
      if (vues.length === 1) {
        fois = vues[0] === derniere ? fois + 1 : 1;
        derniere = vues[0];
      } else fois = 0;
      regard = setTimeout(voirImage, 150);
      if (vues.length > 1) $('.aide').textContent = 'Une seule carte à la fois !';
      if (fois >= 3) quandLue(derniere);
    };
    voirImage();
  }
  const arreterGuet = () => clearTimeout(regard);

  const lutin = (humeur, bulle) => Lutin.montrer($('.plateau'), humeur, bulle);
  let noteMontree = null;

  function afficherLue(note) {
    voir('.lue', note !== null);
    if (note !== null) $('.lue').textContent = `✓ Note lue : ${note}`;
    if (note !== null && note !== noteMontree) lutin('malin', 'Chut ! Rendez-vous le 24.');
    noteMontree = note;
  }

  // Écran d'attente : on en profite pour vérifier que la caméra voit les cartes.
  $('.question').innerHTML = `<small>${html(config.equipes[j])}</small><b>${html(config.membres[j])}, installez-vous !</b>`;
  $('.aide').textContent = `${questions.length - q} questions, ${config.duree} secondes chacune. Pour noter, montrez votre carte à la caméra. Essayez maintenant !`;
  if (empeche) $('.aide').textContent += ` (Le père Noël ne réagira pas en direct : ${empeche}.)`;
  voir('#partir', true);
  lutin('coucou', 'Serrez-vous, qu’on vous voie !');
  guetter(afficherLue);

  $('#partir').onclick = async () => {
    voir('#partir', false);
    arreterGuet();
    while (q < questions.length && !parti) {
      await poser(questions[q]);
      q++;
    }
    if (!parti) await bilan();
  };

  // L'arrêt sur image de la note, pour l'écran des moyennes du 24 (carte à l'endroit, pas en miroir).
  function photographier() {
    const vue = $('video');
    if (!vue?.videoWidth) return null;
    const toile = document.createElement('canvas');
    toile.width = 640;
    toile.height = Math.round(640 * vue.videoHeight / vue.videoWidth);
    toile.getContext('2d').drawImage(vue, 0, 0, toile.width, toile.height);
    return toile.toDataURL('image/jpeg', 0.8);
  }

  async function poser(question) {
    let note = null, micro = null, image = null, vues = 0;
    const morceaux = [];
    $('.soustitre')?.remove();
    afficherLue(null);
    voir('.chrono', false); voir('.jauge', false); voir('.notes', false);
    $('.question').innerHTML = `<small>${html(config.membres[j])} · ${q + 1} sur ${questions.length} · ${html(question.titre)}</small><b>${html(question.texte)}</b>`;
    $('.aide').textContent = 'Écoutez la question…';
    lutin('curieux', Lutin.auHasard(['Attention, question !', 'Ouvrez les oreilles…', 'Pas de langue de bois !']));

    // La caméra tourne dès que la question apparaît.
    const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find(t => MediaRecorder.isTypeSupported(t));
    camera = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 2_500_000 });
    camera.ondataavailable = e => e.data.size && morceaux.push(e.data);
    camera.start(1000);
    const depart = performance.now();
    voir('.rec', true);
    if (question.note) guetter(n => {
      vues = n === note ? vues + 1 : 1;
      if (vues === 1 || vues === 6) image = photographier(); // la 6e : carte bien tenue
      note = n;
      afficherLue(n);
    });

    // Même réplique pour toutes les équipes du soir, donc même durée pour tout le monde.
    if (config.voix) await Voix.dire(`${Voix.replique(question.titre, '', s)} ${question.texte}`);
    if (performance.now() - depart < 2000) await attendre(3000); // pas d'enregistrement pour cette phrase : temps de lecture
    else await attendre(3000);
    if (parti) return;
    const debut = (performance.now() - depart) / 1000; // le 24, la séquence commence ici

    // Un second enregistrement, son seul, pour que le père Noël entende la réponse.
    if (config.direct && !empeche) {
      try { micro = Direct.enregistrer(flux); } catch (e) { panne = 'le micro n’a pas pu être relu'; }
    }
    voir('.chrono', true); voir('.jauge', true);
    if (note === null) lutin('malin', Lutin.auHasard(['Je vous écoute…', 'Allez, balancez !', 'Je note tout.']));
    const jauge = $('.jauge i');
    jauge.style.transition = 'none';
    jauge.style.width = '100%';
    jauge.offsetWidth; // repart de zéro
    jauge.style.transition = `width ${config.duree}s linear`;
    jauge.style.width = '0%';
    for (let reste = config.duree; reste > 0; reste--) {
      $('.chrono').textContent = reste;
      $('.aide').textContent = !question.note ? 'À vous !'
        : reste <= 7 && note === null ? 'Montrez votre carte !'
        : 'Répondez, puis montrez votre carte à la caméra.';
      if (reste === 7 && question.note && note === null) lutin('choc', 'La carte, vite !');
      await attendre(1000);
      if (parti) return;
    }

    // la caméra tourne encore un peu : personne n'est coupé au milieu d'un mot
    $('.chrono').textContent = '0';
    $('.aide').textContent = 'Terminez votre phrase !';
    await attendre(4000);
    if (parti) return;

    arreterGuet();
    const ecoute = micro?.();
    await new Promise(ok => { camera.onstop = ok; camera.stop(); });
    voir('.rec', false); voir('.chrono', false); voir('.jauge', false);

    if (question.note && note === null) {
      note = await rattraper();
      if (!parti) image = photographier();
    }
    if (parti) return;

    const reponse = { video: new Blob(morceaux, { type: camera.mimeType }), note, debut, ...(image && { image }) };
    const garder = async () => {
      try {
        await Stockage.ecrire(`${s}-${j}-${q}`, reponse);
        return true;
      } catch {
        alert('La vidéo n’a pas pu être enregistrée. La tablette est peut-être pleine.');
        aller(`#/soir/${s}`);
        return false;
      }
    };
    if (!(await garder())) return; // la vidéo d'abord : la réaction ne doit rien faire perdre
    if (ecoute) await reagir(await ecoute, question, reponse, garder);
    if (parti) return;
    $('.aide').textContent = q + 1 < questions.length ? 'Merci ! Question suivante…' : 'Merci !';
    await attendre(2000);
  }

  // La pique en direct. En cas de panne, une réplique enregistrée à l'avance prend le relais.
  async function reagir(audio, question, reponse, garder) {
    $('.aide').textContent = '🎅 Le père Noël réfléchit…';
    lutin('dodo', 'Il cherche ses lunettes…');
    let texte = '', son = null;
    try {
      ({ texte, son } = await Direct.reagir({
        audio, question: question.texte,
        jury: config.membres[j], cuisiniers: prenoms(s), potin: config.anecdotes[s], signal: arret.signal,
      }));
      if (parti) return;
      reponse.reaction = texte;
      if (son) reponse.son = son;
      await garder();
    } catch (e) {
      if (parti) return;
      panne = e.message;
    }
    if (parti || !texte) return;
    $('.aide').textContent = '';
    $('.plateau').insertAdjacentHTML('beforeend', `<div class="soustitre">${html(texte)}</div>`);
    lutin('joie', 'Hi hi hi !');
    const debut = performance.now();
    if (son) await Voix.dire(son);
    if (performance.now() - debut < 1000) await attendre(4000); // voix coupée : le temps de lire
    $('.soustitre')?.remove();
  }

  // Secours si aucune carte n'a été vue : on la remontre (ou on touche la note).
  function rattraper() {
    voir('.notes', true);
    lutin('curieux', 'Je n’ai rien vu !');
    $('.aide').textContent = 'Je n’ai pas vu votre carte. Remontrez-la à la caméra (ou touchez la note).';
    return new Promise(ok => {
      const choisir = n => {
        arreterGuet();
        voir('.notes', false);
        afficherLue(n);
        ok(n);
      };
      ecran.querySelectorAll('.bas [data-note]').forEach(b => b.onclick = () => choisir(Number(b.dataset.note)));
      guetter(choisir);
    });
  }

  // Récapitulatif : rien à toucher sauf si une carte a été mal lue.
  async function bilan() {
    nettoyage();
    const lignes = [];
    for (let i = 0; i < questions.length; i++) {
      if (questions[i].note) lignes.push({ i, ...(await Stockage.lire(`${s}-${j}-${i}`)) });
    }
    const dessiner = ouverte => {
      $('.plateau').innerHTML = `<div class="carton"><p class="sur">Vos notes secrètes, à l’abri des regards</p>
        <div class="bilan">${lignes.map(r => `<button data-ligne="${r.i}">${html(questions[r.i].titre)} : <b>${r.note}</b></button>`).join('')}</div>
        ${ouverte === null ? '<p class="doux">Une note mal lue ? Touchez-la pour la corriger.</p>'
          : `<div class="notes">${[1,2,3,4,5,6,7,8,9,10].map(n => `<button data-note="${n}">${n}</button>`).join('')}</div>`}
        ${panne ? `<p class="doux">Le père Noël en direct a eu un souci : ${html(panne)}.</p>` : ''}
        <button class="principal" data-aller="#/soir/${s}">Passer la tablette à l’équipe suivante</button></div>`;
      lutin('joie', 'Bravo la brigade !');
      ecran.querySelectorAll('[data-ligne]').forEach(b => b.onclick = () => dessiner(Number(b.dataset.ligne)));
      ecran.querySelectorAll('[data-note]').forEach(b => b.onclick = async () => {
        const ligne = lignes.find(r => r.i === ouverte);
        ligne.note = Number(b.dataset.note);
        const { i, ...reponse } = ligne;
        await Stockage.ecrire(`${s}-${j}-${i}`, reponse);
        dessiner(null);
      });
    };
    dessiner(null);
  }
}
