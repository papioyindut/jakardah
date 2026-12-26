// Kota baru Jakardah (rencana perluasan): Pesisir Utara, Jakardah Barat/Timur/Selatan, Kepulauan Kecil,
// jalan raya + marka + tiang listrik + jembatan, dan Jakardah Mall. Data dari model/perluasan.json
// (dibuat PY/perluasan_kota.py dari Blender). Dibangun di sini dengan geometri gabungan dan InstancedMesh
// supaya ringan di HP: dimuat SESUDAH kota Pusat siap, tidak menunda layar mulai.
import * as THREE from "three";
import { loader, pasangPenghalang, penghalangRinci, TANPA_TABRAKAN } from "./kota.js";

const Y_TANAH = -0.03, Y_AIR = 0.0, Y_ASPAL = 0.03, Y_MARKA = 0.045, Y_TROTOAR = 0.09;
const KE = (x, y) => [x, -y];          // Blender (x timur, y utara) -> three (x, z)

// kumpulan segitiga satu material -> satu BufferGeometry
class Kumpul {
  constructor() { this.p = []; this.n = []; }
  segitiga(a, b, c, keluar) {
    const ab = new THREE.Vector3().subVectors(b, a), ac = new THREE.Vector3().subVectors(c, a);
    const n = ab.cross(ac).normalize();
    if (keluar && n.dot(keluar) < 0) { [b, c] = [c, b]; n.negate(); }
    for (const v of [a, b, c]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); }
  }
  segiempat(a, b, c, d, keluar) { this.segitiga(a, b, c, keluar); this.segitiga(a, c, d, keluar); }
  // balok sepanjang a->b (koordinat Blender), lebar, dari y0 ke y1 (sama = bidang datar)
  ruas(a, b, lebar, y0, y1) {
    const [ax, az] = KE(...a), [bx, bz] = KE(...b);
    const L = Math.hypot(bx - ax, bz - az) || 1e-6;
    const nx = -(bz - az) / L * lebar / 2, nz = (bx - ax) / L * lebar / 2;
    const alas = [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]];
    const V = (q, y) => new THREE.Vector3(q[0], y, q[1]);
    const atas = new THREE.Vector3(0, 1, 0);
    this.segiempat(...alas.map(q => V(q, y1)), atas);
    if (y1 - y0 < 1e-4) return;
    const cx = (ax + bx) / 2, cz = (az + bz) / 2;
    for (let i = 0; i < 4; i++) {
      const p = alas[i], q = alas[(i + 1) % 4];
      const kel = new THREE.Vector3((p[0] + q[0]) / 2 - cx, 0, (p[1] + q[1]) / 2 - cz);
      this.segiempat(V(p, y0), V(q, y0), V(q, y1), V(p, y1), kel);
    }
  }
  poligon(cx, cy, titik, y) {
    const [x0, z0] = KE(cx, cy), atas = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3(x0, y, z0);
    for (let i = 0; i < titik.length; i++) {
      const p = titik[i], q = titik[(i + 1) % titik.length];
      this.segitiga(c, new THREE.Vector3(x0 + p[0], y, z0 - p[1]), new THREE.Vector3(x0 + q[0], y, z0 - q[1]), atas);
    }
  }
  geometri() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const lambert = warna => new THREE.MeshLambertMaterial({ color: warna });

// material yang sama dengan kota Pusat (nama material dari Blender), kalau ada
function materialPusat(akar) {
  const peta = {};
  for (const r of akar) r.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m?.name && !peta[m.name]) peta[m.name] = m;
  });
  return peta;
}

// contoh pohon dari kota Pusat: { bagian: [{geo, mat, lokal}], skala }
function contohPohon(akar) {
  const hasil = [], dilihat = new Set();
  for (const r of akar) for (const anak of r.children) {
    if (hasil.length >= 3 || !/^pohon/i.test(anak.name)) continue;
    const bagian = [];
    const balik = new THREE.Matrix4().copy(anak.matrixWorld).invert();
    anak.traverse(o => { if (o.isMesh) bagian.push({ geo: o.geometry, mat: o.material, lokal: new THREE.Matrix4().multiplyMatrices(balik, o.matrixWorld) }); });
    if (!bagian.length || dilihat.has(bagian[0].geo.uuid)) continue;
    dilihat.add(bagian[0].geo.uuid);
    hasil.push({ bagian, skala: new THREE.Vector3().setFromMatrixScale(anak.matrixWorld).x });
  }
  return hasil;
}

function jarakRuas(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}

export async function muatPerluasan(scene, kota) {
  const d = await fetch("model/perluasan.json").then(r => r.json());
  const akar = new THREE.Group();
  akar.name = "Perluasan";
  const P = materialPusat(kota.akar);
  const mat = {
    rumput: P.Rumput || lambert(0x8cc56a), aspal: P.Jalan_Aspal || lambert(0x5b6270),
    ubin: P.IG_Trotoar_Ubin || lambert(0xd9d4c7), marka: P.Jalan_Marka || lambert(0xffffff),
    air: P.Air || lambert(0x5ab4f0), laut: lambert(0x3d8fdc), pasir: lambert(0xeedca3), tanah: lambert(0xa8855a),
    beton: lambert(0xc7c7c2), reling: lambert(0xd94d38), tiang: lambert(0x8c8c8c), isolator: lambert(0xeeeee0),
    batang: lambert(0x73502a), kelapa: lambert(0x339e40), semak: lambert(0x4da638), bukit: P.Gunung_Rumput || lambert(0x5aa64a),
  };
  const tambah = (k, m, nama) => { const o = new THREE.Mesh(k.geometri(), m); o.name = nama; o.receiveShadow = true; akar.add(o); return o; };

  // laut (di bawah semuanya), tanah kuadran, pantai, tanah lapang, pulau
  const laut = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), mat.laut);
  laut.position.set(15, -1.2, -20); laut.name = "Laut_PK"; akar.add(laut);
  const darat = new Set(d.darat.map(([c, r]) => `${c},${r}`)), pusat = new Set(d.pusat.map(([c, r]) => `${c},${r}`));
  const petak = d.petak, pp = (c, r) => [(c - 6) * petak, 300 - petak * r];
  let k = new Kumpul();
  for (const [c, r] of d.darat) { const [x, y] = pp(c, r); k.ruas([x - 30, y], [x + 30, y], petak, Y_TANAH, Y_TANAH); }
  tambah(k, mat.rumput, "Tanah_PK_Rumput");
  k = new Kumpul();
  for (const [x, y, w, h] of d.pantai) k.ruas([x - w / 2, y], [x + w / 2, y], h, Y_TANAH + 0.01, Y_TANAH + 0.01);
  tambah(k, mat.pasir, "Tanah_PK_Pantai");
  k = new Kumpul();
  for (const t of d.tanah) k.poligon(t.x, t.y, t.titik, Y_TANAH + 0.012);
  tambah(k, mat.tanah, "Tanah_PK_Lapang");
  for (const [x, y, r] of d.pulau) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.4, 14), mat.pasir);
    const [px, pz] = KE(x, y); o.position.set(px, -0.7 + Y_TANAH, pz); o.name = "Tanah_PK_Pulau"; o.receiveShadow = true; akar.add(o);
  }

  // air: danau + sungai
  k = new Kumpul();
  for (const t of d.danau) k.poligon(t.x, t.y, t.titik, Y_AIR);
  const S = d.sungai.titik, W = d.sungai.lebar;
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1];
    k.ruas(a, b, (W[i] + W[i + 1]) / 2 + 0.6, Y_AIR, Y_AIR);   // sedikit lebih lebar: sambungan antar ruas tanpa celah
  }
  tambah(k, mat.air, "Danau_Sungai_PK");

  // jalan: aspal, trotoar, marka
  const JH = d.ukuran_jalan.setengah, TR = d.ukuran_jalan.trotoar;
  k = new Kumpul(); for (const a of d.aspal) k.ruas(a.slice(0, 2), a.slice(2, 4), 2 * JH, Y_ASPAL, Y_ASPAL); tambah(k, mat.aspal, "Jalan_PK_Aspal");
  k = new Kumpul(); for (const t of d.trotoar) k.ruas(t.slice(0, 2), t.slice(2, 4), TR, 0, Y_TROTOAR); tambah(k, mat.ubin, "Trotoar_PK");
  k = new Kumpul(); for (const m of d.marka) k.ruas(m.slice(0, 2), m.slice(2, 4), m[4], Y_MARKA, Y_MARKA); tambah(k, mat.marka, "Marka_PK");

  // jembatan
  const kb = new Kumpul(), kr = new Kumpul();
  for (const j of d.jembatan) {
    const { a, b, lebar } = j, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    if (j.laut) {
      kb.ruas(a, b, lebar, -0.6, Y_ASPAL - 0.005);
      const n = Math.max(1, Math.floor(L / 8));
      for (let i = 0; i <= n; i++) {
        const px = a[0] + (b[0] - a[0]) * i / n, py = a[1] + (b[1] - a[1]) * i / n;
        kb.ruas([px - 0.5, py], [px + 0.5, py], 1, -1.3, -0.6);
      }
    }
    for (const s of [-1, 1]) {
      const o = lebar / 2 - 0.15;
      kr.ruas([a[0] + nx * o * s, a[1] + ny * o * s], [b[0] + nx * o * s, b[1] + ny * o * s], 0.18, Y_TROTOAR, 1.0);
    }
  }
  tambah(kb, mat.beton, "Jembatan_PK_Beton"); tambah(kr, mat.reling, "Jembatan_PK_Reling");

  // tiang listrik (instancing) + kabel melendut (garis)
  const H = d.tiang_tinggi;
  const kt = new Kumpul(); kt.ruas([-0.12, 0], [0.12, 0], 0.24, 0, H); kt.ruas([0, -0.7], [0, 0.7], 0.12, H - 0.35, H - 0.23);
  const ki = new Kumpul(); for (const s of [-0.55, 0.55]) ki.ruas([-0.05, s], [0.05, s], 0.1, H - 0.23, H - 0.05);
  const tg = new THREE.InstancedMesh(kt.geometri(), mat.tiang, d.tiang.length), is = new THREE.InstancedMesh(ki.geometri(), mat.isolator, d.tiang.length);
  tg.name = "TiangListrik_PK"; is.name = "TiangListrik_PK_Isolator";
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sb = new THREE.Vector3(0, 1, 0), satu = new THREE.Vector3(1, 1, 1);
  const ujung = [];
  d.tiang.forEach(([x, y, rot], i) => {
    const [px, pz] = KE(x, y);
    q.setFromAxisAngle(sb, rot);           // lengan (sumbu z lokal) tegak lurus arah jalan
    m4.compose(new THREE.Vector3(px, 0, pz), q, satu);
    tg.setMatrixAt(i, m4); is.setMatrixAt(i, m4);
    ujung.push([-0.55, 0.55].map(s => new THREE.Vector3(0, H - 0.05, s).applyMatrix4(m4)));
    kota.tabrakan.tambah(px - 0.2, pz - 0.2, px + 0.2, pz + 0.2, true, 0);
  });
  for (const o of [tg, is]) { o.castShadow = true; o.computeBoundingSphere(); akar.add(o); }
  const garis = [];
  for (const [i0, i1] of d.kabel) for (let s = 0; s < 2; s++) {
    const p0 = ujung[i0][s], p1 = ujung[i1][s];
    for (let j = 0; j < 8; j++) {
      for (const t of [j / 8, (j + 1) / 8]) {
        const v = p0.clone().lerp(p1, t); v.y -= 0.6 * 4 * t * (1 - t);
        garis.push(v.x, v.y, v.z);
      }
    }
  }
  const gk = new THREE.BufferGeometry(); gk.setAttribute("position", new THREE.Float32BufferAttribute(garis, 3));
  const kabel = new THREE.LineSegments(gk, new THREE.LineBasicMaterial({ color: 0x1a1a1c })); kabel.name = "KabelListrik_PK"; akar.add(kabel);

  // pohon (bentuk sama dengan Pusat), dikelompokkan per blok 180 m supaya kamera hanya menggambar yang terlihat
  const contoh = contohPohon(kota.akar);
  const blok = new Map();
  for (const t of d.pohon) {
    const kunci = `${Math.floor(t[0] / 180)},${Math.floor(t[1] / 180)},${t[4] % Math.max(1, contoh.length)}`;
    (blok.get(kunci) || blok.set(kunci, []).get(kunci)).push(t);
  }
  const posisi = new THREE.Vector3(), skala = new THREE.Vector3();
  for (const [kunci, daftar] of blok) {
    const c = contoh[+kunci.split(",")[2]];
    if (!c) break;
    for (const b of c.bagian) {
      const im = new THREE.InstancedMesh(b.geo, b.mat, daftar.length);
      im.name = "Pohon_PK";
      daftar.forEach(([x, y, rot, s], i) => {
        const [px, pz] = KE(x, y);
        posisi.set(px, Y_TANAH, pz); q.setFromAxisAngle(sb, rot); skala.setScalar(s * c.skala);
        im.setMatrixAt(i, m4.compose(posisi, q, skala).multiply(b.lokal));
      });
      im.castShadow = true; im.computeBoundingSphere(); akar.add(im);
    }
  }
  for (const [x, y] of d.pohon) { const [px, pz] = KE(x, y); kota.tabrakan.tambah(px - 0.35, pz - 0.35, px + 0.35, pz + 0.35, true, 0); }

  // kelapa, semak, bukit
  const kk = new Kumpul(), kd = new Kumpul();
  kk.ruas([-0.22, 0], [0.22, 0], 0.45, 0, 6.8);
  for (let i = 0; i < 6; i++) {
    const a = 2 * Math.PI * i / 6, cx = 1.6 * Math.cos(a), cy = 1.6 * Math.sin(a);
    kd.ruas([cx - 1.8 * Math.cos(a), cy - 1.8 * Math.sin(a)], [cx + 1.8 * Math.cos(a), cy + 1.8 * Math.sin(a)], 0.9, 6.6, 6.75);
  }
  const instans = (geo, m, data, nama, f) => {
    const im = new THREE.InstancedMesh(geo, m, data.length); im.name = nama;
    data.forEach((t, i) => im.setMatrixAt(i, f(t)));
    im.castShadow = true; im.computeBoundingSphere(); akar.add(im);
  };
  const atur = (x, y, rot, s, dy = 0) => { const [px, pz] = KE(x, y); q.setFromAxisAngle(sb, rot); return m4.compose(posisi.set(px, Y_TANAH + dy, pz), q, skala.setScalar(s)).clone(); };
  instans(kk.geometri(), mat.batang, d.kelapa, "Pohon_PK_Kelapa", ([x, y, r, s]) => atur(x, y, r, s));
  instans(kd.geometri(), mat.kelapa, d.kelapa, "Pohon_PK_KelapaDaun", ([x, y, r, s]) => atur(x, y, r, s));
  for (const [x, y] of d.kelapa) { const [px, pz] = KE(x, y); kota.tabrakan.tambah(px - 0.3, pz - 0.3, px + 0.3, pz + 0.3, true, 0); }
  instans(new THREE.ConeGeometry(1.6, 1.4, 5).translate(0, 0.7, 0), mat.semak, d.semak, "Pohon_PK_Semak", ([x, y, s]) => atur(x, y, 0, s));
  for (const [x, y, s] of d.bukit) {
    const o = new THREE.Mesh(new THREE.ConeGeometry(16, 7, 8).translate(0, 3.5, 0), mat.bukit);
    o.position.set(x, Y_TANAH - 0.2, -y); o.scale.setScalar(s); o.name = "Bukit_PK"; akar.add(o);
    kota.tabrakan.tambah(x - 9 * s, -y - 9 * s, x + 9 * s, -y + 9 * s, true, 4);
  }

  // pohon Pusat yang terkena jalan sambungan / jalan lingkar: disembunyikan (pad 4,5 m: daun ikut, bukan hanya batang)
  const jalanDi = (x, y, pad) => d.aspal.some(a => jarakRuas(x, y, a.slice(0, 2), a.slice(2, 4)) < JH + pad);
  const pohonPusat = [];
  for (const r of kota.akar) { r.updateMatrixWorld(true); r.traverse(o => { if (o !== r && /pohon/i.test(o.name) && !/_PK/.test(o.name)) pohonPusat.push(o); }); }
  for (const anak of pohonPusat) {
    const w = new THREE.Vector3().setFromMatrixPosition(anak.matrixWorld);
    if (jalanDi(w.x, -w.z, 4.5)) {
      anak.visible = false;
      for (const kt2 of kota.tabrakan.kotak)
        if (kt2.bulat && Math.hypot((kt2.minX + kt2.maxX) / 2 - w.x, (kt2.minZ + kt2.maxZ) / 2 - w.z) < 1) kt2.mati = true;
    }
  }

  // daratan: kuadran darat/Pusat/pulau/jembatan, bukan air
  const jembatan = d.jembatan.map(j => ({ a: j.a, b: j.b, r: j.lebar / 2 }));
  const danau = d.danau.map(t => ({ x: t.x, y: t.y, r: t.titik.reduce((s, p) => s + Math.hypot(...p), 0) / t.titik.length * 0.9 }));
  const selAir = new Map();     // indeks ruas sungai per sel 20 m
  for (let i = 0; i < S.length - 1; i++)
    for (const [x, y] of [S[i], S[i + 1]])
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const kunci = `${Math.floor(x / 20) + a},${Math.floor(y / 20) + b}`;
        (selAir.get(kunci) || selAir.set(kunci, new Set()).get(kunci)).add(i);
      }
  kota.tabrakan.darat = (tx, tz) => {
    const x = tx, y = -tz;
    for (const j of jembatan) if (jarakRuas(x, y, j.a, j.b) < j.r) return true;
    const c = Math.round(x / petak) + 6, r = Math.round((300 - y) / petak), kunci = `${c},${r}`;
    if (pusat.has(kunci)) return true;
    let di = darat.has(kunci);
    if (!di) for (const [px, py, pr] of d.pulau) if (Math.hypot(x - px, y - py) < pr - 1) { di = true; break; }
    if (!di) return false;
    for (const t of danau) if (Math.hypot(x - t.x, y - t.y) < t.r) return false;
    for (const i of selAir.get(`${Math.floor(x / 20)},${Math.floor(y / 20)}`) || [])
      if (jarakRuas(x, y, S[i], S[i + 1]) < W[i] / 2) return false;
    return true;
  };
  for (const kt2 of kota.tabrakan.batasPusat || []) kt2.mati = true;   // Pusat tidak lagi berpagar

  scene.add(akar);

  // Jakardah Mall: halaman, taman, dan plaza bisa dijelajahi; gedungnya tidak bisa dimasuki
  try {
    const g = await loader.loadAsync(`model/${d.mall.file}`);
    const mall = g.scene;
    const [mx, mz] = KE(d.mall.x, d.mall.y);
    mall.position.set(mx, 0, mz); mall.rotation.y = d.mall.rot; mall.scale.setScalar(d.mall.skala);
    mall.name = "Mall";
    mall.updateMatrixWorld(true);
    pasangPenghalang(mall, TANPA_TABRAKAN, kota.nyala);   // hanya tandai lampu malam
    penghalangRinci(mall, kota.tabrakan);
    scene.add(mall);
    kota.akar.push(mall);
  } catch (e) { console.warn("Mall gagal dimuat", e); }

  // Waterpark Jakardah (Day 16, Pesisir Utara K10): dek bisa dijelajahi, kolam dan wahana tidak
  if (d.waterpark?.file) try {
    const wp = (await loader.loadAsync(`model/${d.waterpark.file}`)).scene;   // koordinat dunia
    wp.name = "Waterpark"; wp.updateMatrixWorld(true);
    pasangPenghalang(wp, TANPA_TABRAKAN, kota.nyala);
    penghalangRinci(wp, kota.tabrakan, d.waterpark.lubang || []);
    scene.add(wp); kota.akar.push(wp);
  } catch (e) { console.warn("Waterpark gagal dimuat", e); }

  // Gedung Orkestra Jakardah (Day 17, Jakardah Timur): tapak padat, plaza bisa dijelajahi
  if (d.orkestra?.file) try {
    const go = (await loader.loadAsync(`model/${d.orkestra.file}`)).scene;   // koordinat dunia
    go.name = "GedungOrkestra"; go.updateMatrixWorld(true);
    pasangPenghalang(go, TANPA_TABRAKAN, kota.nyala);
    penghalangRinci(go, kota.tabrakan, d.orkestra.lubang || []);
    scene.add(go); kota.akar.push(go);
  } catch (e) { console.warn("Gedung Orkestra gagal dimuat", e); }

  // Tempat gym BAIM FIT (Day 18, Jakardah Barat K1, usulan rafa_akmalw): gedung padat, halaman latihan bisa dijelajahi
  if (d.gym?.file) try {
    const gy = (await loader.loadAsync(`model/${d.gym.file}`)).scene;   // koordinat dunia
    gy.name = "GymJakardah"; gy.updateMatrixWorld(true);
    pasangPenghalang(gy, TANPA_TABRAKAN, kota.nyala);
    penghalangRinci(gy, kota.tabrakan, d.gym.lubang || []);
    scene.add(gy); kota.akar.push(gy);
  } catch (e) { console.warn("Gym BAIM FIT gagal dimuat", e); }

  // SMPN 1 Jakardah (Day 19, Jakardah Timur K9, usulan muhammadfairusnizam): gedung padat, halaman bisa dijelajahi
  if (d.smp?.file) try {
    const sm = (await loader.loadAsync(`model/${d.smp.file}`)).scene;   // koordinat dunia
    sm.name = "SMPN1Jakardah"; sm.updateMatrixWorld(true);
    pasangPenghalang(sm, TANPA_TABRAKAN, kota.nyala);
    penghalangRinci(sm, kota.tabrakan, d.smp.lubang || []);
    scene.add(sm); kota.akar.push(sm);
  } catch (e) { console.warn("SMPN 1 Jakardah gagal dimuat", e); }

  if (d.sma?.file) try {   // SMAN 1 Jakardah (Day 20, Jakardah Timur)
    const sa = (await loader.loadAsync(`model/${d.sma.file}`)).scene;   // koordinat dunia
    sa.name = "SMAN1Jakardah"; sa.updateMatrixWorld(true);
    pasangPenghalang(sa, TANPA_TABRAKAN, kota.nyala);
    penghalangRinci(sa, kota.tabrakan, d.sma.lubang || []);
    scene.add(sa); kota.akar.push(sa);
  } catch (e) { console.warn("SMAN 1 Jakardah gagal dimuat", e); }

  // tujuh apartemen Jakardah Timur (Day 19): satu file untuk semua gedung, padat
  const fileApt = d.apartemen_timur?.[0]?.file;
  if (fileApt) try {
    const ap = (await loader.loadAsync(`model/${fileApt}`)).scene;   // koordinat dunia
    ap.name = "ApartemenTimur"; ap.updateMatrixWorld(true);
    pasangPenghalang(ap, kota.tabrakan, kota.nyala);
    scene.add(ap); kota.akar.push(ap);
  } catch (e) { console.warn("Apartemen Jakardah Timur gagal dimuat", e); }

  // 2026-12-26: apartemen Jakardah Selatan (follower baru) + fasilitas umum & pemerintah, satu file per kelompok, padat
  for (const [daftar, nama] of [[d.apartemen_selatan, "ApartemenSelatan"], [d.fasilitas, "FasilitasUmum"]]) {
    const file = daftar?.[0]?.file;
    if (!file) continue;
    try {
      const g = (await loader.loadAsync(`model/${file}`)).scene;   // koordinat dunia
      g.name = nama; g.updateMatrixWorld(true);
      if (nama === "FasilitasUmum") {            // tabrakan rinci: halaman, taman, dan pulau pompa bisa dijelajahi
        pasangPenghalang(g, TANPA_TABRAKAN, kota.nyala);
        penghalangRinci(g, kota.tabrakan);
      } else pasangPenghalang(g, kota.tabrakan, kota.nyala);
      scene.add(g); kota.akar.push(g);
    } catch (e) { console.warn(nama + " gagal dimuat", e); }
  }

  // banner iklan bertiang (2026-12-26): model dari banner_iklan.glb, gambar iklan terbaru dari game/iklan/
  // (PY/iklan.py), jadi mengganti iklan tidak perlu ekspor ulang model. Tabrakan hanya di kedua tiang.
  if (d.banner?.file) {
    try {
      const g = (await loader.loadAsync(`model/${d.banner.file}`)).scene;
      g.name = "BannerIklan";
      const info = await fetch("iklan/iklan.json", { cache: "no-cache" }).then(r => r.json()).catch(() => ({}));
      const v = encodeURIComponent(info.versi || "0");
      const tl = new THREE.TextureLoader();
      const tekstur = new Map();
      const ambilTekstur = nama => {
        if (!tekstur.has(nama)) {
          const t = tl.load(`iklan/${nama}.png?v=${v}`);
          t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
          tekstur.set(nama, t);
        }
        return tekstur.get(nama);
      };
      g.traverse(o => {
        const m = o.material, cocok = m?.name?.match(/^Iklan_(Banner|Spanduk)_(\d+)/);
        if (!cocok) return;
        const t = ambilTekstur(`${cocok[1].toLowerCase()}_${cocok[2]}`);
        m.map = t;
        if (m.emissiveMap !== undefined) { m.emissiveMap = t; m.emissive?.setScalar(0.35); }
        m.needsUpdate = true;
      });
      for (const b of d.banner.titik || []) {
        for (const lx of [-2.75, 2.75]) {
          const x = b.x + Math.cos(b.rot) * lx, y = b.y + Math.sin(b.rot) * lx;
          const [px, pz] = KE(x, y);
          kota.tabrakan.tambah(px - 0.3, pz - 0.3, px + 0.3, pz + 0.3, true, 0);
        }
      }
      scene.add(g); kota.akar.push(g);
    } catch (e) { console.warn("Banner iklan gagal dimuat", e); }
  }

  // rumah warga Jakardah Barat (Day 16): satu rumah per warga, kartu warga + "rumahku" seperti di Pusat
  if (d.rumah_file) try {
    const rb = (await loader.loadAsync(`model/${d.rumah_file}`)).scene;   // koordinat dunia
    rb.name = "RumahBarat"; rb.updateMatrixWorld(true);
    pasangPenghalang(rb, kota.tabrakan, kota.nyala);
    const asli = new Map((d.rumah_warga || []).map(r => [String(r[3]).replace(/[[\]./:]/g, "").toLowerCase(), String(r[3]).toLowerCase()]));
    for (const anak of rb.children) {
      if (!anak.name.startsWith("Rumah_")) continue;
      const k = anak.name.slice(6).toLowerCase();
      kota.rumah[asli.get(k) || k] = anak;
    }
    scene.add(rb); kota.akar.push(rb);
  } catch (e) { console.warn("Rumah Barat gagal dimuat", e); }
  return akar;
}
