// Tout reste sur la tablette : réglages, notes et vidéos dans la base locale du navigateur.
const Stockage = (() => {
  let base;
  const ouvrir = () => base || (base = new Promise((ok, ko) => {
    const demande = indexedDB.open('diner-chalet', 1);
    demande.onupgradeneeded = () => {
      demande.result.createObjectStore('reglages');
      demande.result.createObjectStore('reponses'); // clé "soir-jury-question"
    };
    demande.onsuccess = () => ok(demande.result);
    demande.onerror = () => ko(demande.error);
  }));

  async function faire(magasin, mode, action) {
    const db = await ouvrir();
    return new Promise((ok, ko) => {
      const tx = db.transaction(magasin, mode);
      const demande = action(tx.objectStore(magasin));
      tx.oncomplete = () => ok(demande && demande.result);
      tx.onerror = tx.onabort = () => ko(tx.error);
    });
  }

  return {
    lireReglages: () => faire('reglages', 'readonly', s => s.get('config')),
    ecrireReglages: config => faire('reglages', 'readwrite', s => s.put(config, 'config')),
    // Les clés des deux IA, à part : elles ne partent jamais dans les copies de secours.
    lireCles: () => faire('reglages', 'readonly', s => s.get('cles')),
    ecrireCles: cles => faire('reglages', 'readwrite', s => (cles ? s.put(cles, 'cles') : s.delete('cles'))),
    // Le montage préparé pour chaque soirée
    lireMontage: s => faire('reglages', 'readonly', m => m.get(`montage-${s}`)),
    ecrireMontage: (s, montage) => faire('reglages', 'readwrite', m => (montage ? m.put(montage, `montage-${s}`) : m.delete(`montage-${s}`))),
    // Les photos du menu (la carte comme au restaurant), et ce que le père Noël en a lu
    lireCarte: s => faire('reglages', 'readonly', m => m.get(`carte-${s}`)),
    ecrireCarte: (s, carte) => faire('reglages', 'readwrite', m => (carte ? m.put(carte, `carte-${s}`) : m.delete(`carte-${s}`))),
    // Les réactions du père Noël aux notes qui détonnent
    lirePiques: s => faire('reglages', 'readonly', m => m.get(`piques-${s}`)),
    ecrirePiques: (s, piques) => faire('reglages', 'readwrite', m => (piques ? m.put(piques, `piques-${s}`) : m.delete(`piques-${s}`))),
    // Les liaisons du père Noël, enregistrées une fois pour toutes les soirées
    lireTransitions: () => faire('reglages', 'readonly', m => m.get('transitions')),
    ecrireTransitions: t => faire('reglages', 'readwrite', m => m.put(t, 'transitions')),
    cles: () => faire('reponses', 'readonly', s => s.getAllKeys()),
    lire: cle => faire('reponses', 'readonly', s => s.get(cle)),
    ecrire: (cle, valeur) => faire('reponses', 'readwrite', s => s.put(valeur, cle)),
    effacer: cle => faire('reponses', 'readwrite', s => s.delete(cle)),
  };
})();
