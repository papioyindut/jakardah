// Interior rumah warga: 4 ruang (kamar tidur, ruang tamu, dapur, kamar mandi) dalam denah 2x2.
// Warga menukar letak ruang, memilih warna dinding/lantai per ruang, dan menaruh perabot.
// Ringan: scene dibuat hanya saat masuk rumah dan dibuang saat keluar; data diambil per rumah
// (tabel rumah_dalam, tidak ikut muat kota dan tidak ikut Realtime); dinding setengah tinggi (gaya rumah boneka),
// tanpa bayangan; geometri dan material dipakai bersama.
// Data ringkas: { s: [ruang di petak 0..3], r: { <ruang>: { w: dinding, l: lantai, p: [[kode, x, z, putar], ...] } },
//                t: [ lantai 2, lantai 3, ... : { w, l, p } ] }  (rumah bertingkat: lantai atas = satu ruang terbuka, tanpa jenis ruang)
// Petak: 0 depan-kiri, 1 depan-kanan, 2 belakang-kiri, 3 belakang-kanan (depan = arah jalan / +z).
import * as THREE from "three";

export const RUANG = { tamu: "Ruang Tamu", kamar: "Kamar Tidur", dapur: "Dapur", mandi: "Kamar Mandi" };
// Ruang Tamu + Dapur digabung jadi satu ruang (dua petak bersebelahan, tanpa dinding pemisah; keputusan user 2026-12-14).
// Data tetap per petak (barang tercatat di "tamu" atau "dapur" sesuai letaknya), warna memakai milik "tamu".
export const GABUNG = "Ruang Tamu & Dapur";
export const digabung = k => k === "tamu" || k === "dapur";
export const sebelahan = (a, b) => (a ^ b) === 1 || (a ^ b) === 2;
export const UKURAN = 3.6;                   // sisi satu ruang (m)
export const BATAS = 1.45;                   // perabot dibatasi di dalam ruang (m dari pusat ruang)
export const BATAS_ATAS = 3.3;              // lantai atas: dari pusat rumah
export const MAKS_LANTAI = 5;                // lantai 1 + maks 4 lantai atas (sama dengan validasi server)
export const MAKS_PER_RUANG = 16;            // sama dengan validasi server (cek_rumah_dalam)
const TINGGI = 1.15;                         // dinding setengah tinggi supaya isi rumah terlihat dari atas
const PINTU = 0.95;                          // lebar celah pintu antar ruang

// ---------------------------------------------------------------- bahan & bentuk (dipakai bersama)
const bahan = new Map();
const mat = (c, opsi) => {
  const k = c + (opsi ? JSON.stringify(opsi) : "");
  if (!bahan.has(k)) bahan.set(k, new THREE.MeshLambertMaterial({ color: c, ...opsi }));
  return bahan.get(k);
};
const geo = new Map();
const kotakG = (w, h, d) => { const k = `k${w},${h},${d}`; if (!geo.has(k)) geo.set(k, new THREE.BoxGeometry(w, h, d)); return geo.get(k); };
const tabungG = (r1, r2, h) => { const k = `t${r1},${r2},${h}`; if (!geo.has(k)) geo.set(k, new THREE.CylinderGeometry(r1, r2, h, 14)); return geo.get(k); };
const bolaG = r => { const k = `b${r}`; if (!geo.has(k)) geo.set(k, new THREE.SphereGeometry(r, 12, 8)); return geo.get(k); };
const di = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const kotak = (w, h, d, c, x = 0, y = 0, z = 0, o) => di(new THREE.Mesh(kotakG(w, h, d), mat(c, o)), x, y, z);
const tabung = (r1, r2, h, c, x = 0, y = 0, z = 0) => di(new THREE.Mesh(tabungG(r1, r2, h), mat(c)), x, y, z);
const bola = (r, c, x = 0, y = 0, z = 0) => di(new THREE.Mesh(bolaG(r), mat(c)), x, y, z);
const grup = (...m) => { const g = new THREE.Group(); g.add(...m); return g; };
const nyala = c => ({ emissive: new THREE.Color(c), emissiveIntensity: 0.7 });

// ---------------------------------------------------------------- katalog perabot
// gratis: perabot bawaan (keputusan user 2026-12-14). Barang lain dijual nanti di Toko Interior / Toko Bangunan
// (toko_barang jenis 'perabot'); baru bisa ditaruh setelah dibeli (dicek server).
export const PERABOT = {
  // kamar tidur
  kasur:     { nama: "Kasur", ruang: "kamar", gratis: true, buat: () => grup(kotak(1.3, .32, 1.9, 0x8a6e5a, 0, .16), kotak(1.2, .14, 1.8, 0xffffff, 0, .39),
               kotak(1.2, .15, .9, 0x7fb3e6, 0, .41, .42), kotak(.5, .12, .28, 0xf4e3c8, 0, .52, -.7)) },
  lemari:    { nama: "Lemari", ruang: "kamar", gratis: true, buat: () => grup(kotak(1, 1.8, .5, 0xd9b48a, 0, .9), kotak(.02, 1.7, .02, 0x8a6e5a, 0, .9, .26)) },
  meja:      { nama: "Meja belajar", ruang: "kamar", gratis: true, buat: () => grup(kotak(1, .05, .55, 0xc08a55, 0, .72),
               ...[[-.45, -.22], [.45, -.22], [-.45, .22], [.45, .22]].map(([x, z]) => kotak(.05, .72, .05, 0x8a6e5a, x, .36, z))) },
  kursi:     { nama: "Kursi", ruang: "kamar", gratis: true, buat: () => grup(kotak(.42, .05, .42, 0xc08a55, 0, .44), kotak(.42, .45, .05, 0xc08a55, 0, .68, -.19),
               ...[[-.18, -.18], [.18, -.18], [-.18, .18], [.18, .18]].map(([x, z]) => kotak(.04, .44, .04, 0x8a6e5a, x, .22, z))) },
  lampu:     { nama: "Lampu berdiri", ruang: "kamar", gratis: true, buat: () => grup(tabung(.03, .03, 1.3, 0x3b3b46, 0, .65),
               di(new THREE.Mesh(tabungG(.14, .22, .28), mat(0xfff1b8, nyala(0xffd27a))), 0, 1.38, 0)) },
  // ruang tamu
  sofa:      { nama: "Sofa", ruang: "tamu", gratis: true, buat: () => grup(kotak(1.6, .4, .75, 0x2bb3a3, 0, .2), kotak(1.6, .45, .2, 0x2bb3a3, 0, .6, -.28),
               kotak(.18, .55, .75, 0x23968a, -.75, .28), kotak(.18, .55, .75, 0x23968a, .75, .28)) },
  mejatamu:  { nama: "Meja tamu", ruang: "tamu", gratis: true, buat: () => grup(kotak(1, .06, .55, 0xc08a55, 0, .42),
               ...[[-.42, -.2], [.42, -.2], [-.42, .2], [.42, .2]].map(([x, z]) => kotak(.05, .42, .05, 0x8a6e5a, x, .21, z))) },
  karpet:    { nama: "Karpet", ruang: "tamu", gratis: true, halang: false, buat: () => grup(tabung(.85, .85, .02, 0xe7a1c4, 0, .01)) },
  // dapur
  kompor:    { nama: "Kompor", ruang: "dapur", gratis: true, buat: () => grup(kotak(1, .85, .55, 0xf1e3c6, 0, .425), kotak(.7, .06, .4, 0x3b3b46, 0, .88),
               tabung(.1, .1, .03, 0x15151c, -.17, .92), tabung(.1, .1, .03, 0x15151c, .17, .92)) },
  kulkas:    { nama: "Kulkas", ruang: "dapur", gratis: true, buat: () => grup(kotak(.7, 1.7, .62, 0xe8f1f4, 0, .85), kotak(.04, .5, .04, 0x8aa0aa, .25, 1.25, .32),
               kotak(.04, .3, .04, 0x8aa0aa, .25, .55, .32), kotak(.7, .02, .02, 0xb6c6cc, 0, .95, .32)) },
  mejamakan: { nama: "Meja makan", ruang: "dapur", gratis: true, buat: () => grup(kotak(1.1, .06, .7, 0xd9a066, 0, .74),
               ...[[-.48, -.28], [.48, -.28], [-.48, .28], [.48, .28]].map(([x, z]) => kotak(.06, .74, .06, 0x8a6e5a, x, .37, z))) },
  // kamar mandi
  kloset:    { nama: "Kloset", ruang: "mandi", gratis: true, buat: () => grup(tabung(.18, .14, .4, 0xffffff, 0, .2, .05), kotak(.42, .45, .18, 0xffffff, 0, .45, -.2),
               tabung(.2, .2, .04, 0xdfe8ee, 0, .42, .05)) },
  bakmandi:  { nama: "Bak mandi", ruang: "mandi", gratis: true, buat: () => grup(kotak(.9, .7, .7, 0x7fc8e6, 0, .35), kotak(.76, .02, .56, 0x4fa6d9, 0, .66),
               tabung(.09, .07, .1, 0xff8fb1, .25, .72, .15)) },
  wastafel:  { nama: "Wastafel", ruang: "mandi", gratis: true, buat: () => grup(tabung(.05, .07, .8, 0xffffff, 0, .4), kotak(.55, .14, .4, 0xffffff, 0, .85),
               kotak(.04, .15, .04, 0xb6c6cc, 0, .98, -.14)) },
  cermin:    { nama: "Cermin", ruang: "mandi", gratis: true, buat: () => grup(kotak(.6, .8, .05, 0xc08a55, 0, 1.45),
               kotak(.5, .7, .02, 0xcfe9f5, 0, 1.45, .03, { emissive: new THREE.Color(0x6fa8c8), emissiveIntensity: .25 })) },
  // dijual nanti (Toko Interior): tampil terkunci sampai dibeli
  tv:        { nama: "TV", ruang: "tamu", gratis: false, buat: () => grup(kotak(1.2, .45, .42, 0x8a6e5a, 0, .22),
               kotak(1, .6, .05, 0x15151c, 0, .78, 0, { emissive: new THREE.Color(0x2a4fa8), emissiveIntensity: .4 })) },
  cucipiring:{ nama: "Wastafel dapur", ruang: "dapur", gratis: false, buat: () => grup(kotak(1, .85, .55, 0xd9b48a, 0, .425), kotak(.5, .04, .35, 0x9fb4bd, 0, .87),
               kotak(.04, .25, .04, 0xb6c6cc, 0, 1, -.2)) },
  tanaman:   { nama: "Tanaman", ruang: "tamu", gratis: false, buat: () => grup(tabung(.2, .15, .3, 0xd9774a, 0, .15), bola(.25, 0x4f9e57, 0, .5)) },
  rak:       { nama: "Rak buku", ruang: "kamar", gratis: false, buat: () => { const g = grup(kotak(1, 1.4, .35, 0xc08a55, 0, .7));
               const w = [0xe2704a, 0x2bb3a3, 0xf6d36b, 0x4f6fc2]; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) g.add(kotak(.18, .3, .25, w[(i + j) % 4], -.33 + j * .22, .3 + i * .42, .03)); return g; } },
};

const WARNA_AWAL = {
  tamu: { w: "#f4e3c8", l: "#d9b48a" }, kamar: { w: "#a58ad8", l: "#d9b48a" },
  dapur: { w: "#f6d36b", l: "#ffffff" }, mandi: { w: "#7fb3e6", l: "#ffffff" },
};

// Rumah khusus permintaan warga (2026-12-31). Format data rumah_dalam tidak berubah (validasi server cek_rumah_dalam sama);
// yang berbeda: susunan + warna + perabot awal, perabot diwarnai sesuai palet, dan suite = kamar tidur luas dengan
// kamar mandi di dalam kamar (dinding kamar-kamar mandi jadi sekat setengah, kamar mandi hanya bisa dimasuki dari kamar).
export const RUMAH_KHUSUS = {
  // @p.2299945: rumah panggung, isi serba coklat & cream, kamar luas + kamar mandi di kamar (dapur kotor di kolong = model luar)
  "p.2299945": {
    suite: true,
    palet: [0x4a2e1a, 0x7a4e2d, 0xa8794f, 0xd9bf98, 0xf3e7cf],
    s: ["tamu", "dapur", "kamar", "mandi"],
    r: {
      tamu:  { w: "#f1e4c8", l: "#8a5a34", p: [["sofa", -0.5, -1.25, 0], ["mejatamu", -0.5, 0, 0], ["karpet", -0.5, 0, 0]] },
      dapur: { w: "#f1e4c8", l: "#8a5a34", p: [["kompor", 1, -1.25, 0], ["kulkas", 0, -1.25, 0], ["mejamakan", 0.5, 0.5, 0]] },
      kamar: { w: "#c49a6c", l: "#8a5a34", p: [["kasur", -0.5, -0.5, 0], ["lemari", 0.75, -1.25, 0], ["meja", -1, 1.25, 2],
                                               ["kursi", -1, 0.75, 2], ["lampu", 1.25, 1.25, 0]] },
      mandi: { w: "#f1e4c8", l: "#d9c3a0", p: [["kloset", 1, -1.25, 0], ["bakmandi", 1, 1, 0], ["wastafel", 0, -1.5, 0], ["cermin", 0, -1.5, 0]] },
    },
  },
};
export const rumahKhusus = u => (u && RUMAH_KHUSUS[String(u).toLowerCase()]) || null;
// warna perabot rumah khusus: tiap warna diganti warna palet dengan kecerahan terdekat (air & kaca tidak diubah)
const TETAP_WARNA = new Set(["bakmandi", "cermin"]);
function warnaiPalet(m, kode, palet) {
  if (!palet || TETAP_WARNA.has(kode)) return;
  const urut = [...palet].sort((a, b) => terang(a) - terang(b));
  m.traverse(o => {
    if (!o.isMesh || o.material.emissiveIntensity > 0 && o.material.emissive?.getHex()) return;   // lampu tetap menyala
    const t = terang(o.material.color.getHex());
    o.material = mat(urut[Math.min(urut.length - 1, Math.floor(t * urut.length))]);
  });
}
function terang(h) { return (0.299 * ((h >> 16) & 255) + 0.587 * ((h >> 8) & 255) + 0.114 * (h & 255)) / 255; }

// rumah baru: 4 ruang kosong; semua perabot ada di inventori dulu (keputusan user 2026-12-14). Rumah khusus: isi awal sendiri.
export function desainAwal(u) {
  const k = rumahKhusus(u);
  if (k) return JSON.parse(JSON.stringify({ s: k.s, r: k.r }));
  return { s: ["tamu", "kamar", "dapur", "mandi"],
    r: Object.fromEntries(Object.keys(RUANG).map(k => [k, { ...WARNA_AWAL[k], p: [] }])) };
}

// inventori: stok = 1 tiap perabot gratis per rumah + yang dibeli di toko (milik), dikurangi yang sudah ditata
// (sama dengan validasi server cek_rumah_dalam)
export function inventori(d, milik = {}) {
  const sisa = {};
  for (const [k, def] of Object.entries(PERABOT)) sisa[k] = (def.gratis ? 1 : 0) + (milik[k] || 0);
  for (const r of [...Object.values(d.r), ...(d.t || [])]) for (const [k] of r.p) sisa[k] = (sisa[k] || 0) - 1;
  return sisa;
}

// data dari server/perangkat dibersihkan dulu (data rusak tidak membuat game macet)
const bersihkanBarang = (p, batas) => (Array.isArray(p) ? p : []).filter(b => Array.isArray(b) && PERABOT[b[0]]).slice(0, MAKS_PER_RUANG)
  .map(([k, px, pz, pr]) => [k, jepit(+px || 0, batas), jepit(+pz || 0, batas), ((+pr || 0) % 4 + 4) % 4]);
const warnaSah = (c, cad) => (/^#[0-9a-f]{6}$/i.test(c) ? c : cad);
// jumlahLantai: dari tinggi model rumah di kota (lantaiRumah); lantai atas yang belum pernah ditata dibuat kosong
export function rapikan(d, jumlahLantai = 1, u = null) {
  const n = THREE.MathUtils.clamp(jumlahLantai, 1, MAKS_LANTAI) - 1;
  const t = Array.from({ length: n }, (_, i) => {
    const x = d?.t?.[i] || {};
    return { w: warnaSah(x.w, "#f4e3c8"), l: warnaSah(x.l, "#d9b48a"), p: bersihkanBarang(x.p, BATAS_ATAS) };
  });
  const hasil = rapikanLantai1(d, u);
  if (n) hasil.t = t;
  return hasil;
}
function rapikanLantai1(d, u) {
  const awal = desainAwal(u);
  if (!d || !Array.isArray(d.s) || [...d.s].sort().join() !== "dapur,kamar,mandi,tamu") return awal;
  const r = {};
  for (const k of Object.keys(RUANG)) {
    const x = d.r?.[k] || awal.r[k];
    // ruang gabungan: barang boleh sampai garis tengah (batas pasti per sisi diatur saat menata)
    r[k] = { w: warnaSah(x.w, awal.r[k].w), l: warnaSah(x.l, awal.r[k].l), p: bersihkanBarang(x.p, digabung(k) ? UKURAN / 2 : BATAS) };
  }
  if (!sebelahan(d.s.indexOf("tamu"), d.s.indexOf("dapur"))) return { ...awal, r };   // data lama: susunan bawaan
  return { s: [...d.s], r };
}
export const jepit = (v, batas = BATAS) => Math.round(THREE.MathUtils.clamp(v, -batas, batas) * 4) / 4;

// jumlah lantai dari tinggi model rumah (rumah 1 lantai: atap sampai ~4.7 m; tiap tingkat +2.4 m, tingkat_dua.py)
export function lantaiRumah(node) {
  if (!node) return 1;
  const k = new THREE.Box3().setFromObject(node), s = node.getWorldScale(new THREE.Vector3()).y || 1;
  return THREE.MathUtils.clamp(1 + Math.round(((k.max.y - k.min.y) / s - 4.7) / 2.4), 1, MAKS_LANTAI);
}

// pusat petak i (koordinat interior, pusat rumah = 0,0)
export const pusatPetak = i => ({ x: ((i % 2) - 0.5) * UKURAN, z: (0.5 - Math.floor(i / 2)) * UKURAN });
export function petakDi(x, z) {
  if (Math.abs(x) > UKURAN || Math.abs(z) > UKURAN) return -1;
  return (x < 0 ? 0 : 1) + (z > 0 ? 0 : 2);
}

// ---------------------------------------------------------------- label ruang (kanvas kecil)
const labelCache = new Map();
function label(teks) {
  if (!labelCache.has(teks)) {                    // lebar kanvas mengikuti panjang teks
    const huruf = "800 28px system-ui, sans-serif";
    const ukur = document.createElement("canvas").getContext("2d"); ukur.font = huruf;
    const w = Math.max(256, Math.ceil(ukur.measureText(teks).width) + 56);
    const c = document.createElement("canvas"); c.width = w; c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(29,42,107,.85)"; g.beginPath(); g.roundRect(4, 8, w - 8, 48, 24); g.fill();
    g.fillStyle = "#fff"; g.font = huruf; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(teks, w / 2, 33);
    labelCache.set(teks, { m: new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }), w });
  }
  const { m, w } = labelCache.get(teks);
  const s = new THREE.Sprite(m); s.scale.set(1.9 * w / 256, .48, 1); s.renderOrder = 10; return s;
}

// ---------------------------------------------------------------- bangun scene interior
// opsi.lantai = 1 (4 ruang) atau 2+ (ruang terbuka), opsi.aktif = ruang yang ditata (lantai disorot),
// opsi.terpilih = [ruang, indeks barang] yang disorot. Lantai atas memakai nama ruang "atas".
function tambahPerabot(g, daftar, ruang, opsi) {
  daftar.forEach(([kode, x, z, putar], j) => {
    const m = PERABOT[kode].buat();
    warnaiPalet(m, kode, opsi.khusus?.palet);
    m.position.set(x, 0, z); m.rotation.y = putar * Math.PI / 2;
    m.userData.barang = [ruang, j]; m.userData.kode = kode;
    if (opsi.terpilih && opsi.terpilih[0] === ruang && opsi.terpilih[1] === j) {
      const cincin = new THREE.Mesh(new THREE.RingGeometry(.55, .68, 28), new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide }));
      cincin.rotation.x = -Math.PI / 2; cincin.position.y = .05; m.add(cincin);
    }
    g.add(m);
  });
}
// tangga di pojok belakang-kanan, sama di semua lantai (dekati untuk naik/turun)
export const TANGGA = { x: UKURAN - .6, z: -UKURAN + 1.1 };
function tangga(g) {
  for (let i = 0; i < 6; i++) g.add(kotak(.9, .12, .3, 0xc08a55, TANGGA.x, .06 + i * .18, -UKURAN + .35 + i * .3));
}

// pintu depan rumah = celah dinding luar ruang tamu (lantai 1); keluar rumah hanya dari sini
export function pintuDepan(d) {
  const c = pusatPetak(d.s.indexOf("tamu"));
  return { x: c.x, z: c.z + Math.sign(c.z) * UKURAN / 2, arah: Math.sign(c.z) };
}

// kotak tabrakan interior: dinding + perabot (badan tidak menembus), dan batas halaman lantai 1
export function isiTabrakan(scene, t) {
  const k = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (o.userData.dinding) { k.setFromObject(o); t.tambah(k.min.x, k.min.z, k.max.x, k.max.z, false, k.max.y); }
    else if (o.userData.barang && PERABOT[o.userData.kode]?.halang !== false) {
      k.setFromObject(o);
      if (k.max.y > .1) t.tambah(k.min.x + .05, k.min.z + .05, k.max.x - .05, k.max.z - .05, false, k.max.y);
    }
  });
  const B = UKURAN + 2.6;
  t.tambah(-B - 1, -B - 1, B + 1, -B); t.tambah(-B - 1, B, B + 1, B + 1);
  t.tambah(-B - 1, -B, -B, B); t.tambah(B, -B, B + 1, B);
  return t;
}
export function buatRumahDalam(d, opsi = {}) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x9fd3f0);
  s.add(new THREE.HemisphereLight(0xfff4e2, 0x8a6e5a, 1.6));
  const mt = new THREE.DirectionalLight(0xffffff, 1.4); mt.position.set(4, 10, 6); s.add(mt);
  const lantaiKe = opsi.lantai || 1;
  if (lantaiKe > 1) {                              // lantai atas: satu ruang terbuka
    const r = d.t[lantaiKe - 2], g = new THREE.Group();
    s.background = new THREE.Color(0xbfe3f5);
    g.add(kotak(UKURAN * 2, .08, UKURAN * 2, r.l, 0, -.02, 0,
      opsi.aktif === "atas" ? { emissive: new THREE.Color(0xffd23f), emissiveIntensity: .12 } : undefined));
    const p = UKURAN - .05, L = UKURAN * 2 - .1;
    for (const w of [kotak(L, TINGGI, .1, r.w, 0, TINGGI / 2, -p), kotak(L, TINGGI, .1, r.w, 0, TINGGI / 2, p),
                     kotak(.1, TINGGI, L, r.w, -p, TINGGI / 2, 0), kotak(.1, TINGGI, L, r.w, p, TINGGI / 2, 0)]) { w.userData.dinding = true; g.add(w); }
    tangga(g);
    tambahPerabot(g, r.p, "atas", opsi);
    const lb = label(`Lantai ${lantaiKe}`); lb.position.set(0, TINGGI + .6, 0); g.add(lb);
    s.add(g);
    return s;
  }
  // halaman rumput di sekitar rumah
  s.add(kotak(UKURAN * 2 + 6, .1, UKURAN * 2 + 6, 0x7cc46a, 0, -.08));
  if (d.t?.length) { const g = new THREE.Group(); tangga(g); s.add(g); }
  const iT = d.s.indexOf("tamu"), iD = d.s.indexOf("dapur");
  d.s.forEach((ruang, i) => {
    const gab = digabung(ruang);
    const r = d.r[ruang], rw = gab ? d.r.tamu : r, p = pusatPetak(i), g = new THREE.Group();
    g.position.set(p.x, 0, p.z); g.userData.ruang = ruang;
    const sorot = opsi.aktif === ruang || (gab && digabung(opsi.aktif));
    const lantai = kotak(UKURAN, .08, UKURAN, rw.l, 0, -.02, 0,
      sorot ? { emissive: new THREE.Color(0xffd23f), emissiveIntensity: .18 } : undefined);
    g.add(lantai);
    // 4 dinding ruang (sedikit ke dalam, jadi dinding antar ruang dua warna). Celah pintu: antar ruang selalu ada,
    // dinding luar hanya di ruang tamu (pintu depan/belakang rumah).
    const sisi = [["z", 1], ["z", -1], ["x", -1], ["x", 1]];
    for (const [sumbu, arah] of sisi) {
      const luar = sumbu === "x" ? Math.sign(p.x) === arah : Math.sign(p.z) === arah;
      if (!luar && gab && (i ^ (sumbu === "x" ? 1 : 2)) === (ruang === "tamu" ? iD : iT)) continue;   // tamu-dapur: tanpa dinding
      // rumah khusus suite: kamar-kamar mandi = sekat setengah (kamar luas, kamar mandi di dalam kamar);
      // kamar mandi tertutup dari ruang lain (hanya dimasuki dari kamar)
      const tetangga = luar ? null : d.s[i ^ (sumbu === "x" ? 1 : 2)];
      const suite = !!opsi.khusus?.suite && sebelahan(d.s.indexOf("kamar"), d.s.indexOf("mandi"));
      const sekat = suite && ((ruang === "kamar" && tetangga === "mandi") || (ruang === "mandi" && tetangga === "kamar"));
      const tutup = suite && !luar && !sekat && (ruang === "mandi" || tetangga === "mandi");
      const celah = (!luar && !tutup) || (luar && ruang === "tamu" && sumbu === "z");
      const pos = arah * (UKURAN / 2 - .05);
      const panjang = UKURAN - .1;
      let bagian = celah ? [[-(panjang + PINTU) / 4 - .0, (panjang - PINTU) / 2], [(panjang + PINTU) / 4, (panjang - PINTU) / 2]] : [[0, panjang]];
      if (sekat) { const luarSisi = Math.sign(sumbu === "x" ? p.z : p.x); bagian = bagian.filter(([off]) => Math.sign(off) === luarSisi); }
      for (const [off, len] of bagian) {
        const w = sumbu === "z" ? kotak(len, TINGGI, .1, rw.w, off, TINGGI / 2, pos) : kotak(.1, TINGGI, len, rw.w, pos, TINGGI / 2, off);
        w.userData.dinding = true;
        g.add(w);
      }
    }
    tambahPerabot(g, r.p, ruang, opsi);
    if (ruang === "tamu") {                       // satu label di tengah ruang gabungan
      const q = pusatPetak(iD), lb = label(GABUNG);
      lb.position.set((q.x - p.x) / 2, TINGGI + .55, (q.z - p.z) / 2); g.add(lb);
    } else if (!gab) {
      const nama = opsi.khusus?.suite && ruang === "mandi" ? "Kamar Mandi Dalam" : opsi.khusus?.suite && ruang === "kamar" ? "Kamar Tidur Utama" : RUANG[ruang];
      const lb = label(nama); lb.position.set(0, TINGGI + .55, 0); g.add(lb);
    }
    s.add(g);
  });
  return s;
}

// buang scene lama (geometri & material dipakai bersama, jadi hanya cincin sorot yang dibuang)
export function buangRumahDalam(s) {
  s?.traverse(o => { if (o.geometry?.type === "RingGeometry") { o.geometry.dispose(); o.material.dispose(); } });
}
