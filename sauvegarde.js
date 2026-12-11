// Copie de secours : un fichier .zip (sans compression) lisible sur n'importe quel ordinateur.
const Sauvegarde = (() => {
  const table = new Uint32Array(256).map((_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  async function crc32(blob) {
    const octets = new Uint8Array(await blob.arrayBuffer());
    let c = 0xffffffff;
    for (let i = 0; i < octets.length; i++) c = table[(c ^ octets[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const entier = (taille, valeur) => {
    const o = new Uint8Array(taille);
    for (let i = 0; i < taille; i++) o[i] = (valeur >>> (8 * i)) & 255;
    return o;
  };
  const u16 = v => entier(2, v);
  const u32 = v => entier(4, v);

  async function creerZip(fichiers) {
    const morceaux = [], index = [];
    let position = 0;
    for (const { nom, blob } of fichiers) {
      const n = new TextEncoder().encode(nom);
      const crc = await crc32(blob);
      const commun = [u16(20), u16(0x800), u16(0), u32(0), u32(crc), u32(blob.size), u32(blob.size), u16(n.length), u16(0)];
      const entete = new Blob([u32(0x04034b50), ...commun, n]);
      index.push(new Blob([u32(0x02014b50), u16(20), ...commun, u16(0), u16(0), u16(0), u32(0), u32(position), n]));
      morceaux.push(entete, blob);
      position += entete.size + blob.size;
    }
    const repertoire = new Blob(index);
    const fin = new Blob([u32(0x06054b50), u32(0), u16(index.length), u16(index.length), u32(repertoire.size), u32(position), u16(0)]);
    return new Blob([...morceaux, repertoire, fin], { type: 'application/zip' });
  }

  async function lireZip(zip) {
    const vue = async (debut, taille) => new DataView(await zip.slice(debut, debut + taille).arrayBuffer());
    const fin = await vue(zip.size - 22, 22);
    if (fin.getUint32(0, true) !== 0x06054b50) throw new Error('Ce fichier n’est pas une copie de secours.');
    const nombre = fin.getUint16(10, true);
    let p = fin.getUint32(16, true);
    const fichiers = new Map();
    for (let i = 0; i < nombre; i++) {
      const e = await vue(p, 46);
      const taille = e.getUint32(20, true);
      const longueurNom = e.getUint16(28, true);
      const local = e.getUint32(42, true);
      const nom = await zip.slice(p + 46, p + 46 + longueurNom).text();
      const l = await vue(local, 30);
      const debut = local + 30 + l.getUint16(26, true) + l.getUint16(28, true);
      fichiers.set(nom, zip.slice(debut, debut + taille));
      p += 46 + longueurNom + e.getUint16(30, true) + e.getUint16(32, true);
    }
    return fichiers;
  }

  // soir = numéro de soirée, ou null pour tout sauvegarder
  async function exporter(config, soir) {
    const fichiers = [], reponses = {};
    for (const cle of await Stockage.cles()) {
      const parts = cle.split('-');
      const scene = parts[0] === 'scene';
      const s = Number(parts[scene ? 1 : 0]);
      if (soir !== null && s !== soir) continue;
      const { video, son, segments, ...fiche } = await Stockage.lire(cle);
      const ext = video.type.includes('webm') ? 'webm' : video.type.includes('quicktime') ? 'mov' : 'mp4';
      const nom = scene ? `soiree/soiree-${19 + s}_${parts[2]}_${parts[3]}.${ext}`
        : `videos/soiree-${19 + s}_jury-equipe-${Number(parts[1]) + 1}_question-${Number(parts[2]) + 1}.${ext}`;
      fichiers.push({ nom, blob: video });
      reponses[cle] = { ...fiche, fichier: nom, type: video.type };
      if (son) {
        reponses[cle].son = nom.replace('videos/', 'pere-noel/').replace(/\w+$/, 'mp3');
        fichiers.push({ nom: reponses[cle].son, blob: son });
      }
    }
    const donnees = new Blob([JSON.stringify({ config, reponses }, null, 2)], { type: 'application/json' });
    fichiers.push({ nom: 'donnees.json', blob: donnees });
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(await creerZip(fichiers));
    lien.download = soir === null ? 'diner-chalet-tout.zip' : `diner-chalet-soiree-${19 + soir}.zip`;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
    return Object.keys(reponses).length;
  }

  async function restaurer(zip) {
    const fichiers = await lireZip(zip);
    if (!fichiers.has('donnees.json')) throw new Error('Ce fichier n’est pas une copie de secours.');
    const { config, reponses } = JSON.parse(await fichiers.get('donnees.json').text());
    for (const [cle, r] of Object.entries(reponses)) {
      const video = new Blob([fichiers.get(r.fichier)], { type: r.type });
      const son = r.son && new Blob([fichiers.get(r.son)], { type: 'audio/mpeg' });
      const { fichier, type, son: _, ...fiche } = r;
      await Stockage.ecrire(cle, { ...fiche, video, ...(son && { son }) });
    }
    await Stockage.ecrireReglages(config);
    return { config, nombre: Object.keys(reponses).length };
  }

  return { exporter, restaurer, creerZip, lireZip };
})();
