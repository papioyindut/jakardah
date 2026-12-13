// Avatar gaya clay: Pak Parjo + 6 model dasar warga, diwarnai ulang per warga (avatar/warna.json).
import * as THREE from "three";
import { loader } from "./kota.js";

let warnaWarga = {};
const model = {}, teksWajah = {};
const texLoader = new THREE.TextureLoader();

export async function muatWarnaWarga() {
  warnaWarga = await fetch("avatar/warna.json").then(r => r.json());
  return warnaWarga;
}

// tamu: avatar polos dengan warna netral Jakardah
const TAMU = { dasar: "polos", wajah: "-0.36_0", baju: [0.17, 0.70, 0.64], celana: [0.20, 0.25, 0.45],
  rambut: [0.12, 0.09, 0.07], hijab: [0.12, 0.09, 0.07], kulit: [0.88, 0.68, 0.52], sepatu: [0.36, 0.21, 0.13],
  sol: [0.18, 0.1, 0.06], kerah: [0.15, 0.63, 0.58], manset: [0.17, 0.70, 0.64], ikat: [1, 0.82, 0.25],
  topi_m: [1, 0.82, 0.25], kumis: [0.12, 0.09, 0.07] };

function wajah(kunci) {
  if (!teksWajah[kunci]) {
    const t = texLoader.load(`avatar/wajah_${kunci}.png`);
    t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    teksWajah[kunci] = t;
  }
  return teksWajah[kunci];
}

function pasangWajah(mat, tex) {
  mat.map = tex;
  mat.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `
      #ifdef USE_MAP
        vec4 w = texture2D(map, vMapUv);
        float di = step(0.0, vMapUv.x) * step(vMapUv.x, 1.0) * step(0.0, vMapUv.y) * step(vMapUv.y, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, w.rgb, w.a * di);
      #endif`);
  };
  mat.customProgramCacheKey = () => "wajah";
  mat.needsUpdate = true;
}

export async function buatAvatar(username) {
  const w = (username === "parjo" || username === "virtualworld.id") ? null : (warnaWarga[username] || TAMU);
  const jenis = w ? w.dasar : "parjo";
  if (!model[jenis]) model[jenis] = loader.loadAsync(`avatar/${jenis}.glb`);
  const isi = (await model[jenis]).scene.clone(true);
  const av = new THREE.Group();
  av.add(isi);
  const sendi = {};
  isi.traverse(o => {
    if (o.name.startsWith("sendi_")) sendi[o.name] = o;
    if (!o.isMesh) return;
    o.castShadow = true;
    o.material = o.material.clone();
    const nm = o.material.name.replace(/\.\d+$/, "");
    if (w && Array.isArray(w[nm])) o.material.color.setRGB(...w[nm], THREE.SRGBColorSpace);
    if (o.name.startsWith("kepala") && nm === "wajah") {
      if (w) o.material.color.setRGB(...w.kulit, THREE.SRGBColorSpace);
      pasangWajah(o.material, wajah(w ? w.wajah : "parjo"));
    }
  });
  av.userData = { sendi, isi, username, fase: 0 };
  return av;
}

// ayunan kaki & lengan; laju 0 = diam (kembali tegak pelan-pelan)
export function animasiJalan(av, dt, laju) {
  const u = av.userData;
  if (laju > 0) u.fase += dt * 9 * laju;
  const amp = laju > 0 ? 0.55 * Math.min(1, laju) : 0;
  u.amp = THREE.MathUtils.lerp(u.amp || 0, amp, 0.2);
  const a = Math.sin(u.fase) * u.amp;
  for (const k of [-1, 1]) {
    if (u.sendi[`sendi_kaki_${k}`]) u.sendi[`sendi_kaki_${k}`].rotation.x = a * k;
    if (u.sendi[`sendi_lengan_${k}`]) u.sendi[`sendi_lengan_${k}`].rotation.x = -a * k * 0.8;
  }
  u.isi.position.y = Math.abs(Math.sin(u.fase)) * 0.05 * (u.amp / 0.55);
}
