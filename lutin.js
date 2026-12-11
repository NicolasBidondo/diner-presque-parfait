// Le lutin, fil rouge comique : un dessin animé qui surgit pendant les passages et l'émission.
// Il ne parle qu'en bulles : la seule voix reste celle du père Noël.
const Lutin = (() => {
  const oeil = (x, r = 9) => `<circle cx="${x}" cy="102" r="${r}" fill="#fff"/><circle class="pupille" cx="${x + 1}" cy="103" r="4.5" fill="#23150c"/><circle cx="${x + 3}" cy="100" r="1.5" fill="#fff"/>`;
  const trait = (d, l = 4) => `<path d="${d}" fill="none" stroke="#23150c" stroke-width="${l}" stroke-linecap="round"/>`;

  // yeux et bouche de chaque humeur
  const VISAGES = {
    joie: trait('M72 104q9-12 18 0') + trait('M110 104q9-12 18 0') + '<path d="M76 122q24 32 48 0z" fill="#7a1018"/><path d="M90 136q10-7 20 0q-10 9-20 0z" fill="#ff8d8d"/>',
    choc: oeil(81, 13) + oeil(119, 13) + '<ellipse cx="100" cy="133" rx="11" ry="15" fill="#7a1018"/>' + trait('M68 80l20-4') + trait('M132 80l-20-4'),
    malin: oeil(81) + oeil(119) + trait('M70 86l22 4') + trait('M110 84q10-8 20-2') + trait('M82 128q22 14 40-6', 5),
    curieux: oeil(81, 10) + oeil(119, 12) + trait('M70 84q11-8 21-2') + '<circle cx="104" cy="130" r="7" fill="#7a1018"/>',
    dodo: trait('M72 102q9 7 18 0') + trait('M110 102q9 7 18 0') + trait('M90 130q10 6 20 0') + '<text x="146" y="62" font-size="26" font-weight="700" fill="#fdf3dc">z</text><text x="162" y="42" font-size="34" font-weight="700" fill="#fdf3dc">Z</text>',
    triste: oeil(81) + oeil(119) + trait('M70 90l20-8') + trait('M130 90l-20-8') + trait('M82 138q18-18 36 0', 5) + '<path d="M72 114q-8 14 0 16q8-2 0-16z" fill="#8fd0ff"/>',
  };
  // bras : levés, en l'air d'un côté (coucou) ou le long du corps
  const BRAS = { haut: ['M70 170L34 122', 'M130 170L166 122'], coucou: ['M70 170L46 204', 'M130 170L168 128'], bas: ['M70 170L46 204', 'M130 170L154 204'] };
  const POSE = { joie: 'haut', choc: 'haut', malin: 'bas', curieux: 'coucou', dodo: 'bas', triste: 'bas', coucou: 'coucou' };

  function dessin(humeur) {
    const visage = VISAGES[humeur] || VISAGES.joie;
    const [g, d] = BRAS[POSE[humeur] || 'bas'];
    const bras = (chemin, classe) => {
      const [x, y] = chemin.split('L')[1].split(' ').map(Number);
      return `<g class="${classe}"><path d="${chemin}" stroke="#1f7a45" stroke-width="15" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="11" fill="#f6c39a"/></g>`;
    };
    return `<svg viewBox="0 0 200 270" aria-hidden="true">
      <path d="M86 214v34M114 214v34" stroke="#b3161d" stroke-width="15"/>
      <path d="M94 250q-8 14-34 8q-14-4-6-14q6 8 20-2zM106 250q8 14 34 8q14-4 6-14q-6 8-20-2z" fill="#5a2e16"/>
      ${bras(g, 'bras-g')}${bras(d, 'bras-d')}
      <path d="M72 152h56l16 66l-14-8l-10 12l-10-12l-10 12l-10-12l-10 12l-14-12z" fill="#1f7a45"/>
      <path d="M74 190h52v11h-52z" fill="#23150c"/><rect x="92" y="187" width="16" height="17" fill="none" stroke="#f0bd55" stroke-width="4"/>
      <path d="M62 94L20 70q6 40 46 50zM138 94l42-24q-6 40-46 50z" fill="#f6c39a"/>
      <ellipse cx="100" cy="108" rx="46" ry="48" fill="#f6c39a"/>
      <circle cx="70" cy="120" r="9" fill="#ff8d7a" opacity=".6"/><circle cx="130" cy="120" r="9" fill="#ff8d7a" opacity=".6"/>
      ${visage}
      <circle cx="100" cy="116" r="7" fill="#ef9f7c"/>
      <path d="M68 150l12 18l9-14l11 18l11-18l9 14l12-18q-32 12-64 0z" fill="#b3161d"/>
      <g class="bonnet"><path d="M52 80Q70 6 128 14q40 8 46 52q-22-22-40-10q8 8 14 24q-48-20-96 0z" fill="#1f7a45"/>
      <path d="M50 82q50-24 100 0l-3 13q-47-22-94 0z" fill="#b3161d"/>
      <circle class="grelot" cx="174" cy="70" r="11" fill="#f0bd55"/></g>
    </svg>`;
  }

  const auHasard = liste => liste[Math.floor(Math.random() * liste.length)];

  // Fait apparaître le lutin dans un écran. place : gauche, droite, traverse ou coin.
  function montrer(dans, humeur, bulle = '', place = 'gauche', retard = 0) {
    if (!dans) return;
    const signature = `${humeur}|${bulle}|${place}`;
    const deja = dans.querySelector(':scope > .lutin');
    if (deja?.dataset.etat === signature) return;
    deja?.remove();
    const lutin = document.createElement('div');
    lutin.className = `lutin ${place} ${humeur}`;
    lutin.dataset.etat = signature;
    lutin.style.animationDelay = `${retard}s`;
    lutin.innerHTML = `${bulle ? '<p></p>' : ''}${dessin(humeur)}`;
    if (bulle) lutin.querySelector('p').textContent = bulle;
    dans.append(lutin);
  }

  // Sa tête et son mot selon une note
  function selonNote(note) {
    if (note === null || note === undefined) return ['malin', auHasard(['Oh la balance !', 'Ça, c’est envoyé.', 'Je répète tout !'])];
    if (note <= 4) return ['triste', auHasard(['Aïe aïe aïe !', 'Je me cache !', 'Snif…'])];
    if (note <= 6) return ['malin', auHasard(['Mouais…', 'Diplomate !', 'Ça se discute.'])];
    if (note <= 8) return ['joie', auHasard(['Pas mal !', 'Miam !', 'On en reprend ?'])];
    return ['choc', auHasard(['WAOUH !', 'Combien ?!', 'C’est louche !'])];
  }

  // Devant les quatre notes d'un critère : il remarque surtout les écarts.
  function selonVerdict(notes) {
    const bas = Math.min(...notes), haut = Math.max(...notes);
    if (haut - bas >= 4) return ['choc', 'Ils ont mangé la même chose ?!'];
    if (bas >= 7) return ['joie', 'Carton plein !'];
    if (haut <= 5) return ['triste', 'Appelez les secours !'];
    return ['malin', auHasard(['Tous d’accord… suspect.', 'Ça sent l’arrangement.'])];
  }

  function confettis(dans) {
    const couleurs = ['#f0bd55', '#b3161d', '#1f7a45', '#fdf3dc', '#8fd0ff'];
    dans.insertAdjacentHTML('beforeend', `<div class="confettis">${Array.from({ length: 90 }, (_, k) =>
      `<i style="left:${Math.random() * 100}%;background:${couleurs[k % 5]};animation-delay:${Math.random() * 2}s;animation-duration:${2.5 + Math.random() * 2}s"></i>`).join('')}</div>`);
  }

  return { montrer, selonNote, selonVerdict, confettis, auHasard };
})();
