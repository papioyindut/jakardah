// Siang, sore, malam mengikuti jam Jakarta (WIB) untuk semua pemain.
import * as THREE from "three";

export function jamWIB(manual = -1) {
  if (manual >= 0) return manual;
  const s = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "numeric", minute: "numeric", hourCycle: "h23" })
    .formatToParts(new Date());
  return +s.find(p => p.type === "hour").value + +s.find(p => p.type === "minute").value / 60;
}

const W = {
  malam: new THREE.Color(0x0b1430), fajar: new THREE.Color(0xf3b88a),
  siang: new THREE.Color(0xcfe8f5), sore: new THREE.Color(0xf39a5b),
};

export class Waktu {
  constructor(scene, renderer) {
    this.scene = scene;
    this.langit = new THREE.HemisphereLight(0xdff1ff, 0x8a7a5a, 1.2);
    this.matahari = new THREE.DirectionalLight(0xffffff, 2.5);
    this.matahari.castShadow = true;
    const hp = matchMedia("(pointer: coarse)").matches;
    this.matahari.shadow.mapSize.set(hp ? 1024 : 2048, hp ? 1024 : 2048);
    Object.assign(this.matahari.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 400 });
    this.matahari.shadow.bias = -0.0005;
    scene.add(this.langit, this.matahari, this.matahari.target);
    scene.fog = new THREE.Fog(0xcfe8f5, 120, 420);
    this.nyala = [];
    this.manual = -1;
    this.arahMatahari = new THREE.Vector3();
  }

  // bayangan tajam di sekitar pemain saja (murah)
  ikuti(p) {
    this.matahari.target.position.copy(p);
    this.matahari.position.copy(p).addScaledVector(this.arahMatahari, 150);
  }

  perbarui() {
    const h = jamWIB(this.manual);
    const t = (h - 6) / 12;                    // 06.00 terbit, 18.00 terbenam
    const sudut = t * Math.PI, tinggi = Math.sin(sudut);
    this.arahMatahari.set(Math.cos(sudut), Math.max(tinggi, 0.05), 0.4).normalize();
    const terang = THREE.MathUtils.clamp(tinggi * 3, 0, 1);
    this.matahari.intensity = 0.45 + 2.35 * terang;
    this.langit.intensity = 0.55 + 0.75 * terang;
    this.langit.color.set(terang > 0.2 ? 0xdff1ff : 0x7d93c9);
    let warna;
    if (tinggi <= -0.1) warna = W.malam;
    else if (tinggi < 0.25) warna = (h < 12 ? W.fajar : W.sore).clone().lerp(W.malam, THREE.MathUtils.clamp(-tinggi * 10, 0, 1));
    else warna = W.siang.clone().lerp(h < 12 ? W.fajar : W.sore, THREE.MathUtils.clamp((0.5 - tinggi) * 2, 0, 1) * 0.5);
    this.scene.background = warna;
    this.scene.fog.color.copy(warna);
    this.matahari.color.set(terang <= 0 ? 0x9db2ff : tinggi < 0.3 ? 0xffc48a : 0xffffff);
    const gelap = 1 - terang;
    for (const m of this.nyala) {
      m.emissive.copy(m.userData.dasar).lerp(m.userData.emisi, gelap);
      m.emissiveIntensity = 0.2 + gelap * 1.8;
    }
    const fase = h < 4 || h >= 19 ? "malam" : h < 10 ? "pagi" : h < 15 ? "siang" : "sore";
    const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    return { jam: `${String(hh).padStart(2, "0")}.${String(mm).padStart(2, "0")}`, fase, gelap };
  }
}
