// Ikon barang tata rumah: dirender dari model 3D barang itu sendiri (tanpa file gambar, tanpa unduhan).
// Satu renderer kecil (96x96) dibuat saat ikon pertama diminta, semua ikon dibuat sekaligus dalam satu frame,
// lalu renderer dibuang lagi. Hasil (data URL) disimpan di memori selama game terbuka.
import * as THREE from "three";

const UK = 96;
const simpanan = new Map();          // kunci -> data URL
let r = null, s = null, kam = null, tBuang = 0;

function siapkan() {
  if (r) return;
  r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(UK, UK, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.setClearColor(0x000000, 0);
  s = new THREE.Scene();
  s.add(new THREE.HemisphereLight(0xfff4e2, 0x8a6e5a, 2.2));
  const m = new THREE.DirectionalLight(0xffffff, 1.6); m.position.set(3, 5, 4); s.add(m);
  kam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
}

// buang renderer kecil sesaat setelah ikon terakhir dibuat (hemat memori HP)
function jadwalBuang() {
  clearTimeout(tBuang);
  tBuang = setTimeout(() => { r?.dispose(); r?.forceContextLoss(); r = s = kam = null; }, 1500);
}

// buat(): fungsi pembuat model barang (THREE.Object3D) dari katalog
export function ikon(kunci, buat) {
  if (simpanan.has(kunci)) return simpanan.get(kunci);
  siapkan();
  const m = buat();
  s.add(m);
  // pas di bingkai, dilihat miring dari depan-kanan atas
  const kotak = new THREE.Box3().setFromObject(m), pusat = kotak.getCenter(new THREE.Vector3());
  const besar = kotak.getSize(new THREE.Vector3()).length() || 1;
  const jarak = besar / 2 / Math.tan(THREE.MathUtils.degToRad(kam.fov / 2)) * 1.05;
  kam.position.copy(pusat).add(new THREE.Vector3(0.62, 0.55, 0.85).normalize().multiplyScalar(jarak));
  kam.lookAt(pusat);
  r.render(s, kam);
  const url = r.domElement.toDataURL("image/png");
  s.remove(m);
  m.traverse(o => { if (o.isMesh && o.geometry?.type === "RingGeometry") o.geometry.dispose(); });
  simpanan.set(kunci, url);
  jadwalBuang();
  return url;
}

// tombol barang: ikon di atas, nama di bawah
export function tombolBarang(kunci, nama, buat, { kunciIkon = kunci, terkunci = false, jumlah = null } = {}) {
  const b = document.createElement("button");
  b.className = "barang-ikon" + (terkunci ? " terkunci" : "");
  b.title = nama;
  const img = document.createElement("img");
  img.alt = ""; img.width = img.height = 56; img.src = ikon(kunciIkon, buat);
  const t = document.createElement("span");
  t.textContent = (terkunci ? "🔒 " : "") + nama;
  b.append(img, t);
  if (jumlah !== null) {                 // stok inventori
    const j = document.createElement("i"); j.className = "jumlah"; j.textContent = "×" + jumlah; b.appendChild(j);
    b.classList.toggle("habis", jumlah < 1);
  }
  return b;
}
