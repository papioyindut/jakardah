// Tata Rumah (pemilik rumah) dan Tata Unit (warga apartemen/rusun).
// Rumah: warna dinding/atap/pintu + dekorasi di halaman sendiri (posisi relatif rumah, dibatasi halaman).
// Unit: ruangan dalam (warna dinding/lantai + perabot). Disimpan di rumah_warga.tata_rumah.
import * as THREE from "three";

export const HALAMAN = 4.5;             // meter dari pusat rumah, batas dekorasi
const MAKS_BARANG = 24;
export const WARNA = ["#f4e3c8", "#f7c6a3", "#f2a07b", "#e2704a", "#c94f4f", "#f6d36b", "#b9d98a",
  "#7cc4a4", "#2bb3a3", "#7fb3e6", "#4f6fc2", "#a58ad8", "#e7a1c4", "#ffffff", "#8a6e5a", "#3b3b46"];

// ---------------------------------------------------------------- barang clay (prosedural, ringan)
const mat = (c, kasar = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: kasar });
function bulat(r, c) { return new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat(c)); }
function kotak(w, h, d, c) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); }
function tabung(r1, r2, h, c) { return new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 14), mat(c)); }
const di = (m, x, y, z) => { m.position.set(x, y, z); return m; };

export const BARANG_RUMAH = {
  pot:    { nama: "Pot bunga", buat: () => { const g = new THREE.Group(); g.add(di(tabung(.22, .17, .32, 0xd9774a), 0, .16, 0));
            for (const [x, z, c] of [[0, 0, 0xff8fb1], [.1, .06, 0xffd23f], [-.09, .05, 0xff6b6b]]) g.add(di(bulat(.09, c), x, .42, z));
            g.add(di(bulat(.16, 0x5dae5b), 0, .34, 0)); return g; } },
  bangku: { nama: "Bangku taman", buat: () => { const g = new THREE.Group(); g.add(di(kotak(1.2, .08, .4, 0xc08a55), 0, .42, 0));
            g.add(di(kotak(1.2, .3, .06, 0xc08a55), 0, .7, -.18)); for (const x of [-.5, .5]) g.add(di(kotak(.08, .42, .36, 0x5a4636), x, .21, 0)); return g; } },
  lampu:  { nama: "Lampu taman", buat: () => { const g = new THREE.Group(); g.add(di(tabung(.04, .05, 1.1, 0x3b3b46), 0, .55, 0));
            const k = di(bulat(.14, 0xfff1b8), 0, 1.15, 0); k.material.emissive = new THREE.Color(0xffd27a); k.userData.malam = true; g.add(k); return g; } },
  semak:  { nama: "Semak", buat: () => { const g = new THREE.Group(); for (const [x, z, r] of [[0, 0, .32], [.25, .1, .24], [-.22, .08, .22]]) g.add(di(bulat(r, 0x4f9e57), x, r * .8, z)); return g; } },
  pohon:  { nama: "Pohon kecil", buat: () => { const g = new THREE.Group(); g.add(di(tabung(.07, .09, .9, 0x7a5236), 0, .45, 0));
            g.add(di(bulat(.5, 0x3f9a62), 0, 1.15, 0)); return g; } },
  kolam:  { nama: "Kolam ikan", buat: () => { const g = new THREE.Group(); g.add(di(tabung(.75, .75, .12, 0xb9a48d), 0, .06, 0));
            const a = di(tabung(.62, .62, .13, 0x4fa6d9), 0, .07, 0); a.material.roughness = .2; g.add(a);
            g.add(di(bulat(.07, 0xff8c42), .2, .15, .1)); return g; } },
  pagar:  { nama: "Pagar kayu", buat: () => { const g = new THREE.Group(); g.add(di(kotak(1.4, .08, .05, 0xf1e3c6), 0, .45, 0));
            g.add(di(kotak(1.4, .08, .05, 0xf1e3c6), 0, .25, 0)); for (let x = -.6; x <= .61; x += .3) g.add(di(kotak(.08, .6, .06, 0xf1e3c6), x, .3, 0)); return g; } },
  // sembunyi: tidak tampil di Tata Rumah (keputusan user 2026-12-14: sepeda nanti jadi kendaraan yang bisa dipakai)
  sepeda: { nama: "Sepeda", sembunyi: true, buat: () => { const g = new THREE.Group(); for (const x of [-.38, .38]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.24, .035, 8, 18), mat(0x2f2f3a)); r.position.set(x, .26, 0); g.add(r); }
            g.add(di(kotak(.8, .05, .05, 0xe2704a), 0, .42, 0)); g.add(di(kotak(.05, .35, .05, 0xe2704a), .25, .55, 0)); return g; } },
};

export const BARANG_UNIT = {
  kasur:  { nama: "Kasur", buat: () => { const g = new THREE.Group(); g.add(di(kotak(1.4, .35, 2, 0x8a6e5a), 0, .18, 0));
            g.add(di(kotak(1.3, .15, 1.9, 0xffffff), 0, .42, 0)); g.add(di(kotak(1.3, .16, .9, 0x7fb3e6), 0, .44, .45)); g.add(di(kotak(.5, .12, .3, 0xf4e3c8), 0, .55, -.75)); return g; } },
  sofa:   { nama: "Sofa", buat: () => { const g = new THREE.Group(); g.add(di(kotak(1.6, .4, .8, 0x2bb3a3), 0, .2, 0));
            g.add(di(kotak(1.6, .5, .2, 0x2bb3a3), 0, .6, -.3)); for (const x of [-.75, .75]) g.add(di(kotak(.18, .55, .8, 0x23968a), x, .3, 0)); return g; } },
  meja:   { nama: "Meja", buat: () => { const g = new THREE.Group(); g.add(di(kotak(1, .06, .6, 0xc08a55), 0, .72, 0));
            for (const [x, z] of [[-.45, -.25], [.45, -.25], [-.45, .25], [.45, .25]]) g.add(di(kotak(.06, .72, .06, 0x8a6e5a), x, .36, z)); return g; } },
  lemari: { nama: "Lemari", buat: () => { const g = new THREE.Group(); g.add(di(kotak(1, 1.9, .55, 0xd9b48a), 0, .95, 0));
            g.add(di(kotak(.02, 1.8, .02, 0x8a6e5a), 0, .95, .28)); return g; } },
  tv:     { nama: "TV", buat: () => { const g = new THREE.Group(); g.add(di(kotak(1.2, .45, .45, 0x8a6e5a), 0, .22, 0));
            const l = di(kotak(1, .6, .05, 0x15151c), 0, .8, 0); l.material.emissive = new THREE.Color(0x2a4fa8); l.material.emissiveIntensity = .4; g.add(l); return g; } },
  karpet: { nama: "Karpet", buat: () => di(new THREE.Group().add(di(tabung(.9, .9, .02, 0xe7a1c4), 0, .01, 0)), 0, 0, 0) },
  tanaman:{ nama: "Tanaman", buat: () => BARANG_RUMAH.pot.buat() },
  lampu:  { nama: "Lampu berdiri", buat: () => { const g = new THREE.Group(); g.add(di(tabung(.03, .03, 1.4, 0x3b3b46), 0, .7, 0));
            const k = di(tabung(.15, .25, .3, 0xfff1b8), 0, 1.45, 0); k.material.emissive = new THREE.Color(0xffd27a); k.material.emissiveIntensity = .6; g.add(k); return g; } },
  rak:    { nama: "Rak buku", buat: () => { const g = new THREE.Group(); g.add(di(kotak(1, 1.4, .35, 0xc08a55), 0, .7, 0));
            const w = [0xe2704a, 0x2bb3a3, 0xf6d36b, 0x4f6fc2]; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) g.add(di(kotak(.18, .3, .25, w[(i + j) % 4]), -.33 + j * .22, .3 + i * .42, .03)); return g; } },
};

// ---------------------------------------------------------------- terapkan desain ke rumah di kota
const asli = new WeakMap();
export function terapkanRumah(node, desain) {
  if (!node) return;
  desain = desain && desain.jenis === "rumah" ? desain : {};
  node.traverse(o => {
    if (!o.isMesh) return;
    if (!asli.has(o)) asli.set(o, o.material);
    const mats = (Array.isArray(asli.get(o)) ? asli.get(o) : [asli.get(o)]).map(m => {
      const n = m.name || "";
      const warna = /dinding/i.test(n) ? desain.dinding : /atap/i.test(n) ? desain.atap : /pintu/i.test(n) ? desain.pintu : null;
      if (!warna) return m;
      const c = m.clone(); c.color.set(warna); return c;
    });
    o.material = Array.isArray(asli.get(o)) ? mats : mats[0];
  });
  // dekorasi
  let grup = node.getObjectByName("__dekor");
  if (grup) { node.remove(grup); grup.traverse(o => o.geometry?.dispose()); }
  grup = new THREE.Group(); grup.name = "__dekor";
  for (const b of (desain.dekor || []).slice(0, MAKS_BARANG)) {
    const def = BARANG_RUMAH[b.jenis];
    if (!def) continue;
    const m = def.buat();
    // dibatasi halaman sendiri, apa pun isi datanya
    m.position.set(THREE.MathUtils.clamp(+b.x || 0, -HALAMAN, HALAMAN), 0, THREE.MathUtils.clamp(+b.z || 0, -HALAMAN, HALAMAN));
    m.rotation.y = (+b.r || 0) * Math.PI / 2;
    m.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    grup.add(m);
  }
  node.add(grup);
}

// ---------------------------------------------------------------- ruangan unit (scene terpisah)
export function buatRuangUnit(desain) {
  desain = desain && desain.jenis === "unit" ? desain : {};
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x1d2a6b);
  s.add(new THREE.HemisphereLight(0xfff4e2, 0x8a6e5a, 1.4));
  const l = new THREE.PointLight(0xfff1d0, 30, 14); l.position.set(0, 2.6, 0); l.castShadow = true; s.add(l);
  const L = 6, T = 2.9;
  const lantai = new THREE.Mesh(new THREE.BoxGeometry(L, .1, L), mat(desain.lantai || "#d9b48a", .9));
  lantai.position.y = -.05; lantai.receiveShadow = true; s.add(lantai);
  const dm = mat(desain.dinding || "#f4e3c8", .95);
  for (const [x, z, ry] of [[0, -L / 2, 0], [-L / 2, 0, Math.PI / 2], [L / 2, 0, -Math.PI / 2]]) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(L, T, .1), dm); d.position.set(x, T / 2, z); d.rotation.y = ry; d.receiveShadow = true; s.add(d);
  }
  // jendela dengan pemandangan kota
  const j = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshBasicMaterial({ color: 0x9fd3f0 }));
  j.position.set(0, 1.6, -L / 2 + .06); s.add(j);
  const grup = new THREE.Group(); grup.name = "__perabot"; s.add(grup);
  for (const b of (desain.perabot || []).slice(0, MAKS_BARANG)) {
    const def = BARANG_UNIT[b.jenis]; if (!def) continue;
    const m = def.buat();
    m.position.set(THREE.MathUtils.clamp(+b.x || 0, -L / 2 + .5, L / 2 - .5), 0, THREE.MathUtils.clamp(+b.z || 0, -L / 2 + .5, L / 2 - .5));
    m.rotation.y = (+b.r || 0) * Math.PI / 2;
    m.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    m.userData.barang = b; grup.add(m);
  }
  return { scene: s, lantai, dindingMat: dm, ukuran: L };
}
