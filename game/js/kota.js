// Memuat kota (12 petak glb), papan nama, material malam, daftar rumah warga, dan kotak tabrakan.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

const draco = new DRACOLoader().setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
export const loader = new GLTFLoader().setDRACOLoader(draco);

const MALAM_RE = /lampu|jendela|kaca|emisi|neon|lentera/i;
// datar & bisa diinjak (tidak jadi penghalang)
const DATAR_RE = /^(tanah|jalan|lalulintas|zebra|marka|landasan|rel|helai|trotoar|alas|lapangan|garis)/i;
// datar tapi tidak bisa diinjak (air)
const AIR_RE = /danau|kolam|air|sungai/i;
const POHON_RE = /pohon|hutan/i;

function buatLabel(l) {
  const baris = l.teks.split(/\r?\n/);
  const lebar = Math.max(l.lebar, 0.05), tinggi = Math.max(l.tinggi, 0.05);
  const pxPerM = Math.min(256, 2048 / Math.max(lebar, tinggi));
  const c = document.createElement("canvas");
  c.width = Math.max(8, Math.round(lebar * pxPerM)); c.height = Math.max(8, Math.round(tinggi * pxPerM));
  const ctx = c.getContext("2d");
  let fontPx = c.height / baris.length * 0.9;
  const font = () => `800 ${fontPx}px Nunito, "Arial Rounded MT Bold", system-ui, sans-serif`;
  ctx.font = font();
  const terlebar = Math.max(...baris.map(b => ctx.measureText(b).width));
  if (terlebar > c.width) { fontPx *= c.width / terlebar; ctx.font = font(); }
  ctx.fillStyle = "#" + new THREE.Color(...l.warna).getHexString();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const tiap = c.height / baris.length;
  baris.forEach((b, i) => ctx.fillText(b, c.width / 2, tiap * (i + 0.5)));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    emissive: l.emisi ? 0xffffff : 0x000000, emissiveMap: l.emisi ? tex : null, roughness: 0.8 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(lebar, tinggi), mat);
  const kanan = new THREE.Vector3(...l.kanan), atas = new THREE.Vector3(...l.atas);
  const depan = new THREE.Vector3().crossVectors(kanan, atas).normalize();
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(kanan, atas, depan));
  m.position.set(...l.pos).addScaledVector(depan, 0.01);
  m.renderOrder = 2;
  return m;
}

// ---- tabrakan: kotak 2D (bidang XZ) di grid 4 m
// Pak Parjo login dengan akun IG @virtualworld.id (Wali Kota)
export const WALIKOTA = "virtualworld.id";

// pasangPenghalang tanpa tabrakan (hanya menandai lampu malam)
export const TANPA_TABRAKAN = { tambah() {} };

export class Tabrakan {
  // darat(x, z): opsional, false = air/laut (dipasang saat kota baru dimuat; lihat perluasan.js)
  constructor() { this.sel = new Map(); this.kotak = []; this.darat = null; }
  kunci(x, z) { return `${Math.floor(x / 4)},${Math.floor(z / 4)}`; }
  tambah(minX, minZ, maxX, maxZ, bulat = false, tinggi = 99) {
    const k = { minX, minZ, maxX, maxZ, bulat, tinggi };
    this.kotak.push(k);
    for (let x = Math.floor(minX / 4); x <= Math.floor(maxX / 4); x++)
      for (let z = Math.floor(minZ / 4); z <= Math.floor(maxZ / 4); z++) {
        const s = `${x},${z}`;
        if (!this.sel.has(s)) this.sel.set(s, []);
        this.sel.get(s).push(k);
      }
    return k;
  }
  // dorong lingkaran (x, z, r) keluar dari semua penghalang; kembalikan posisi baru
  selesaikan(p, r) {
    for (let iter = 0; iter < 3; iter++) {
      const dekat = new Set();
      for (let x = Math.floor((p.x - r) / 4); x <= Math.floor((p.x + r) / 4); x++)
        for (let z = Math.floor((p.z - r) / 4); z <= Math.floor((p.z + r) / 4); z++)
          for (const k of this.sel.get(`${x},${z}`) || []) dekat.add(k);
      let geser = false;
      for (const k of dekat) {
        if (k.mati) continue;
        if (k.bulat) {
          const cx = (k.minX + k.maxX) / 2, cz = (k.minZ + k.maxZ) / 2, kr = (k.maxX - k.minX) / 2;
          const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), min = r + kr;
          if (d < min && d > 1e-6) { p.x = cx + dx / d * min; p.z = cz + dz / d * min; geser = true; }
          continue;
        }
        const qx = Math.max(k.minX, Math.min(p.x, k.maxX)), qz = Math.max(k.minZ, Math.min(p.z, k.maxZ));
        const dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          p.x = qx + dx / d * r; p.z = qz + dz / d * r;
        } else {   // pusat di dalam kotak: keluar lewat sisi terdekat
          const kiri = p.x - k.minX, kanan = k.maxX - p.x, bawah = p.z - k.minZ, atas = k.maxZ - p.z;
          const m = Math.min(kiri, kanan, bawah, atas);
          if (m === kiri) p.x = k.minX - r; else if (m === kanan) p.x = k.maxX + r;
          else if (m === bawah) p.z = k.minZ - r; else p.z = k.maxZ + r;
        }
        geser = true;
      }
      if (!geser) break;
    }
    return p;
  }
  // tinggi penghalang tertinggi yang menyentuh lingkaran (x, z, r); 0 = kosong (untuk kamera)
  tinggiDi(x, z, r) {
    let t = 0;
    for (const k of this.sel.get(this.kunci(x, z)) || []) {
      if (k.mati || k.tinggi <= t) continue;
      const qx = Math.max(k.minX, Math.min(x, k.maxX)), qz = Math.max(k.minZ, Math.min(z, k.maxZ));
      if ((x - qx) ** 2 + (z - qz) ** 2 < r * r) t = k.tinggi;
    }
    return t;
  }
  bebas(x, z, r) {
    const p = { x, z };
    this.selesaikan(p, r);
    return Math.hypot(p.x - x, p.z - z) < 1e-3 && (!this.darat || this.darat(x, z));
  }
}

// tandai lampu malam + daftarkan penghalang (kotak tabrakan) dari semua mesh di bawah root
export function pasangPenghalang(root, tabrakan, nyala) {
  const b = new THREE.Box3();
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if ((MALAM_RE.test(m.name) || MALAM_RE.test(o.name)) && !m.userData.malam) {
        m.userData.malam = true;
        m.userData.dasar = m.emissive.clone();
        if (m.emissive.getHex() === 0) m.emissive.copy(m.color);
        m.userData.emisi = m.emissive.clone();
        nyala.push(m);
      }
    }
    // penghalang
    b.setFromObject(o);
    if (b.isEmpty()) return;
    const tinggi = b.max.y - b.min.y;
    let atasNama = o; while (atasNama.parent && atasNama.parent !== root) atasNama = atasNama.parent;
    const n2 = atasNama.name + " " + o.name;
    if (POHON_RE.test(n2)) {
      // pohon: hanya batangnya
      const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
      tabrakan.tambah(cx - 0.35, cz - 0.35, cx + 0.35, cz + 0.35, true, 0);   // pohon tidak mengangkat kamera: tajuknya dibuat tembus pandang
    } else if (AIR_RE.test(n2) && tinggi < 1.5) {
      tabrakan.tambah(b.min.x, b.min.z, b.max.x, b.max.z, false, 0);
    } else if (!DATAR_RE.test(atasNama.name) && !DATAR_RE.test(o.name) && tinggi > 0.35 && b.min.y < 1.6) {
      tabrakan.tambah(b.min.x, b.min.z, b.max.x, b.max.z, false, b.max.y);
    }
  });
}

// ---- penghalang rinci untuk bangunan besar (mall, waterpark)
// Kotak pembatas satu mesh besar (mis. gedung mall berbentuk cincin) menutup seluruh plaza di depannya.
// Di sini tiap segitiga digambar ke grid 0,75 m: dinding/tiang (segitiga tegak yang memotong tinggi badan)
// dan atap/lantai atas (segitiga datar di atas kepala = di dalam gedung) jadi penghalang;
// lantai, plaza, dek, dan tanah tetap bisa dilewati. Sel berurutan per baris digabung jadi satu kotak.
const POHON_R = /pohon|hutan|kelapa/i, DATAR_R = /^(tanah|jalan|lalulintas|zebra|marka|trotoar|alas|lapangan|garis|rumput|lantai|plaza)/i;
export function penghalangRinci(root, tabrakan, lubang = [], sel = 0.75, hanya = null) {
  const grid = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), mi = new THREE.Matrix4(), mw = new THREE.Matrix4();
  const tandai = (x, z, y) => { const k = `${Math.floor(x / sel)},${Math.floor(z / sel)}`; if (!(grid.get(k) >= y)) grid.set(k, y); };
  const kotak = new THREE.Box3();
  root.traverse(o => {
    if (!o.isMesh || (hanya && !hanya.has(o))) return;
    let atas = o; while (atas.parent && atas.parent !== root) atas = atas.parent;
    const nama = atas.name + " " + o.name;
    if (POHON_R.test(nama)) {        // pohon: hanya batangnya
      kotak.setFromObject(o); if (kotak.isEmpty()) return;
      const cx = (kotak.min.x + kotak.max.x) / 2, cz = (kotak.min.z + kotak.max.z) / 2;
      tabrakan.tambah(cx - 0.35, cz - 0.35, cx + 0.35, cz + 0.35, true, 0);
      return;
    }
    if (DATAR_R.test(o.name) || DATAR_R.test(atas.name)) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index;
    const n = idx ? idx.count : pos.count;
    const jumlah = o.isInstancedMesh ? o.count : 1;
    for (let ins = 0; ins < jumlah; ins++) {
      mw.copy(o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(ins, mi); mw.multiply(mi); }
      for (let t = 0; t + 2 < n; t += 3) {
        const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw); b.fromBufferAttribute(pos, i1).applyMatrix4(mw); c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        const minY = Math.min(a.y, b.y, c.y), maxY = Math.max(a.y, b.y, c.y);
        ab.subVectors(b, a); ac.subVectors(c, a);
        const nrm = ab.clone().cross(ac), L = nrm.length();
        if (L < 1e-8) continue;
        const tegak = Math.abs(nrm.y) / L < 0.6;
        const kena = tegak ? (minY < 1.8 && maxY > 0.3) : ((minY + maxY) / 2 > 2.2 && minY < 60);
        if (!kena) continue;
        const panjang = Math.max(ab.length(), ac.length(), b.distanceTo(c));
        const m = Math.max(1, Math.ceil(panjang / (sel * 0.6)));
        for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) {
          p.copy(a).addScaledVector(ab, i / m).addScaledVector(ac, j / m);
          tandai(p.x, p.z, maxY);
        }
      }
    }
  });
  // gabung sel berurutan per baris z jadi satu kotak; sel di dalam "lubang" (gerbang, jembatan; koordinat Blender) dibuang
  const baris = new Map();
  for (const [k, y] of grid) {
    const [x, z] = k.split(",").map(Number), bx = (x + 0.5) * sel, by = -(z + 0.5) * sel;
    if (lubang.some(([x0, y0, x1, y1]) => bx >= x0 && bx <= x1 && by >= y0 && by <= y1)) continue;
    (baris.get(z) || baris.set(z, []).get(z)).push([x, y]);
  }
  let jml = 0;
  for (const [z, xs] of baris) {
    xs.sort((u, v) => u[0] - v[0]);
    for (let i = 0; i < xs.length;) {
      let j = i, ting = xs[i][1];
      while (j + 1 < xs.length && xs[j + 1][0] === xs[j][0] + 1) { j++; ting = Math.max(ting, xs[j][1]); }
      tabrakan.tambah(xs[i][0] * sel, z * sel, (xs[j][0] + 1) * sel, (z + 1) * sel, false, ting);
      jml++; i = j + 1;
    }
  }
  return jml;
}


export async function muatKota(scene, saatProgres) {
  const [petak, label] = await Promise.all([
    fetch("model/petak.json").then(r => r.json()),
    fetch("model/label.json").then(r => r.json()),
  ]);
  const nama = Object.keys(petak);
  // petak tengah dulu (pemain mulai di tengah kota)
  nama.sort((a, b) => Math.hypot(petak[a].x, petak[a].z) - Math.hypot(petak[b].x, petak[b].z));
  const nyala = [], rumah = {}, bangunan = {};
  const tabrakan = new Tabrakan();
  const akarKota = [];
  const kotakDunia = new THREE.Box3(), b = new THREE.Box3();
  let selesai = 0;
  await Promise.all(nama.map(async n => {
    const g = await loader.loadAsync(`model/${n}.glb`);
    const root = g.scene;
    root.position.set(petak[n].x, petak[n].y, petak[n].z);
    root.name = n;
    root.updateMatrixWorld(true);
    for (const anak of root.children) {
      const nm = anak.name;
      if (nm.startsWith("Rumah_") && !/_Jalan_Setapak$/i.test(nm)) rumah[nm.slice(6).toLowerCase()] = anak;   // jalan setapak bukan rumah
      else if (nm === "Rumah" && n === "tanah1") rumah[WALIKOTA] = anak;   // Rumah Pak Parjo (Wali Kota)
      else if (!DATAR_RE.test(nm) && !POHON_RE.test(nm)) {
        const kunci = nm.replace(/[._]\d+$/, "").split("_")[0];
        (bangunan[kunci] = bangunan[kunci] || []).push(anak);
      }
    }
    pasangPenghalang(root, tabrakan, nyala);
    kotakDunia.expandByObject(root);
    for (const l of label[n] || []) root.add(buatLabel(l));
    scene.add(root);
    akarKota.push(root);
    selesai++;
    saatProgres?.(selesai / nama.length);
  }));
  // batas dunia
  const { min, max } = kotakDunia;
  // dibuka (mati) saat kota baru dimuat; batasnya lalu daratan + laut (perluasan.js)
  tabrakan.batasPusat = [
    tabrakan.tambah(min.x - 2, min.z - 2, max.x + 2, min.z),
    tabrakan.tambah(min.x - 2, max.z, max.x + 2, max.z + 2),
    tabrakan.tambah(min.x - 2, min.z, min.x, max.z),
    tabrakan.tambah(max.x, min.z, max.x + 2, max.z)];
  return { petak, nyala, rumah, bangunan, tabrakan, batas: kotakDunia, akar: akarKota };
}

// cari titik bebas terdekat (spiral) untuk memunculkan pemain
export function titikBebas(tabrakan, x, z, r = 0.45) {
  for (let rad = 0; rad < 40; rad += 0.75)
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
      if (tabrakan.bebas(px, pz, r)) return new THREE.Vector3(px, 0, pz);
      if (rad === 0) break;
    }
  return new THREE.Vector3(x, 0, z);
}
