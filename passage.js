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

  nettoyage = () => {
    parti = true;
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

  function afficherLue(note) {
    voir('.lue', note !== null);
    if (note !== null) $('.lue').textContent = `✓ Note lue : ${note}`;
  }

  // Écran d'attente : on en profite pour vérifier que la caméra voit les cartes.
  $('.question').innerHTML = `<small>${html(config.equipes[j])}</small><b>${html(config.membres[j])}, installez-vous !</b>`;
  $('.aide').textContent = `${questions.length - q} questions, ${config.duree} secondes chacune. Pour noter, montrez votre carte à la caméra. Essayez maintenant !`;
  voir('#partir', true);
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

  async function poser(question) {
    let note = null;
    const morceaux = [];
    afficherLue(null);
    voir('.chrono', false); voir('.jauge', false); voir('.notes', false);
    $('.question').innerHTML = `<small>${html(config.membres[j])} · ${q + 1} sur ${questions.length} · ${html(question.titre)}</small><b>${html(question.texte)}</b>`;
    $('.aide').textContent = 'Écoutez la question…';

    // La caméra tourne dès que la question apparaît.
    const type = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find(t => MediaRecorder.isTypeSupported(t));
    camera = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 2_500_000 });
    camera.ondataavailable = e => e.data.size && morceaux.push(e.data);
    camera.start(1000);
    const depart = performance.now();
    voir('.rec', true);
    if (question.note) guetter(n => { note = n; afficherLue(n); });

    // Même réplique pour les 4 équipes du soir, donc même durée pour tout le monde.
    if (config.voix) await Voix.dire(`${Voix.replique(question.titre, '', s)} ${question.texte}`);
    if (performance.now() - depart < 2000) await attendre(3000); // pas d'enregistrement pour cette phrase : temps de lecture
    else await attendre(3000);
    if (parti) return;
    const debut = (performance.now() - depart) / 1000; // le 24, la séquence commence ici

    voir('.chrono', true); voir('.jauge', true);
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
      await attendre(1000);
      if (parti) return;
    }

    arreterGuet();
    await new Promise(ok => { camera.onstop = ok; camera.stop(); });
    voir('.rec', false); voir('.chrono', false); voir('.jauge', false);

    if (question.note && note === null) note = await rattraper();
    if (parti) return;

    try {
      await Stockage.ecrire(`${s}-${j}-${q}`, { video: new Blob(morceaux, { type: camera.mimeType }), note, debut });
    } catch {
      alert('La vidéo n’a pas pu être enregistrée. La tablette est peut-être pleine.');
      return aller(`#/soir/${s}`);
    }
    $('.aide').textContent = q + 1 < questions.length ? 'Merci ! Question suivante…' : 'Merci !';
    await attendre(2000);
  }

  // Secours si aucune carte n'a été vue : on la remontre (ou on touche la note).
  function rattraper() {
    voir('.notes', true);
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
      $('.plateau').innerHTML = `<div class="carton"><p class="sur">Merci ! Voici vos notes</p>
        <div class="bilan">${lignes.map(r => `<button data-ligne="${r.i}">${html(questions[r.i].titre)} : <b>${r.note}</b></button>`).join('')}</div>
        ${ouverte === null ? '<p class="doux">Une note mal lue ? Touchez-la pour la corriger.</p>'
          : `<div class="notes">${[1,2,3,4,5,6,7,8,9,10].map(n => `<button data-note="${n}">${n}</button>`).join('')}</div>`}
        <button class="principal" data-aller="#/soir/${s}">Passer la tablette à l’équipe suivante</button></div>`;
      ecran.querySelectorAll('[data-ligne]').forEach(b => b.onclick = () => dessiner(Number(b.dataset.ligne)));
      ecran.querySelectorAll('[data-note]').forEach(b => b.onclick = async () => {
        const ligne = lignes.find(r => r.i === ouverte);
        ligne.note = Number(b.dataset.note);
        await Stockage.ecrire(`${s}-${j}-${ouverte}`, { video: ligne.video, note: ligne.note, debut: ligne.debut });
        dessiner(null);
      });
    };
    dessiner(null);
  }
}
