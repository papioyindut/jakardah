// Kendali pemain: WASD/panah + Shift (laptop), joystick sentuh (HP). Kamera mengikuti dari belakang;
// geser layar (drag) untuk memutar kamera, roda mouse / cubit untuk zoom.
import * as THREE from "three";
import { animasiJalan } from "./avatar.js";

const KEC = 4.2, LARI = 2, R = 0.42;

export class Kendali {
  constructor(camera, dom, tabrakan) {
    this.camera = camera;
    this.tabrakan = tabrakan;
    this.tombol = {};
    this.stik = { x: 0, y: 0 };
    this._pitchNyata = 0.42;
    this.yaw = 0;              // sudut kamera mengelilingi pemain (0 = kamera di selatan, menghadap utara)
    this.pitch = 0.42;
    this.jarak = 8;
    this.aktif = true;
    this.pemain = null;
    addEventListener("keydown", e => {
      if (e.target.closest?.("input, textarea")) return;
      this.tombol[e.code] = true;
    });
    addEventListener("keyup", e => { this.tombol[e.code] = false; });
    addEventListener("blur", () => { this.tombol = {}; });
    this.#seret(dom);
    this.#joystick();
  }

  #seret(dom) {
    const titik = new Map();
    let jarakCubit = 0;
    dom.addEventListener("pointerdown", e => { titik.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    addEventListener("pointerup", e => { titik.delete(e.pointerId); jarakCubit = 0; });
    addEventListener("pointercancel", e => { titik.delete(e.pointerId); jarakCubit = 0; });
    dom.addEventListener("pointermove", e => {
      const lama = titik.get(e.pointerId);
      if (!lama) return;
      if (titik.size === 2) {
        const [a, b] = [...titik.values()];
        titik.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [c, d] = [...titik.values()];
        const baru = Math.hypot(c.x - d.x, c.y - d.y);
        if (jarakCubit) this.jarak = THREE.MathUtils.clamp(this.jarak * jarakCubit / baru, 3.5, 60);
        jarakCubit = baru;
        void a; void b;
        return;
      }
      this.yaw -= (e.clientX - lama.x) * 0.006;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - lama.y) * 0.004, 0.12, 1.25);
      titik.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    dom.addEventListener("wheel", e => {
      this.jarak = THREE.MathUtils.clamp(this.jarak * (1 + Math.sign(e.deltaY) * 0.1), 3.5, 60);
      e.preventDefault();
    }, { passive: false });
  }

  #joystick() {
    const jw = document.getElementById("joystick");
    if (!jw) return;
    const jk = jw.firstElementChild;
    let aktif = false;
    jw.addEventListener("pointerdown", e => { aktif = true; try { jw.setPointerCapture(e.pointerId); } catch { /* sebagian browser HP menolak */ } e.stopPropagation(); });
    jw.addEventListener("pointermove", e => {
      if (!aktif) return;
      const r = jw.getBoundingClientRect();
      let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.42), y = (e.clientY - r.top - r.height / 2) / (r.height * 0.42);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.stik.x = x; this.stik.y = y;
      jk.style.transform = `translate(${x * r.width * 0.3}px, ${y * r.height * 0.3}px)`;
    });
    const lepas = () => { aktif = false; this.stik.x = this.stik.y = 0; jk.style.transform = ""; };
    jw.addEventListener("pointerup", lepas);
    jw.addEventListener("pointercancel", lepas);
  }

  pasangPemain(av) { this.pemain = av; }

  perbarui(dt) {
    const p = this.pemain;
    if (!p) return 0;
    const t = this.tombol;
    let maju = 0, geser = 0, lari = 1;
    if (this.aktif) {
      maju = (t.KeyW || t.ArrowUp ? 1 : 0) - (t.KeyS || t.ArrowDown ? 1 : 0) - this.stik.y;
      geser = (t.KeyD || t.ArrowRight ? 1 : 0) - (t.KeyA || t.ArrowLeft ? 1 : 0) + this.stik.x;
      lari = t.ShiftLeft || t.ShiftRight || Math.hypot(this.stik.x, this.stik.y) > 0.95 ? LARI : 1;
    }
    let laju = 0;
    if (Math.abs(maju) > 0.05 || Math.abs(geser) > 0.05) {
      const depan = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const kanan = new THREE.Vector3(-depan.z, 0, depan.x);
      const arah = depan.multiplyScalar(maju).add(kanan.multiplyScalar(geser));
      const kuat = Math.min(1, arah.length());
      arah.normalize();
      const langkah = KEC * lari * kuat * dt;
      const pos = { x: p.position.x + arah.x * langkah, z: p.position.z + arah.z * langkah };
      this.tabrakan.selesaikan(pos, R);
      // tidak bisa masuk air/laut (kota baru): geser di sepanjang tepi, atau diam
      const darat = this.tabrakan.darat;
      if (darat && !darat(pos.x, pos.z)) {
        if (darat(pos.x, p.position.z)) pos.z = p.position.z;
        else if (darat(p.position.x, pos.z)) pos.x = p.position.x;
        else { pos.x = p.position.x; pos.z = p.position.z; }
      }
      p.position.x = pos.x; p.position.z = pos.z;
      // putar badan pelan ke arah jalan
      const ingin = Math.atan2(arah.x, arah.z);
      let d = ingin - p.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      p.rotation.y += d * Math.min(1, dt * 12);
      laju = kuat * lari;
    }
    animasiJalan(p, dt, laju);
    // kamera
    const fokus = p.position.clone().add(new THREE.Vector3(0, 1.3, 0));
    // kamera tidak boleh masuk ke dalam rumah/gedung: kalau terhalang, naik melewati atap (tidak maju mendekat)
    const terhalang = pitch => {
      const a = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch));
      for (let d = 1.2; d <= this.jarak; d += 0.5) {
        const q = fokus.clone().addScaledVector(a, d);
        if (this.tabrakan.tinggiDi(q.x, q.z, 0.3) > q.y) return a;
      }
      return null;
    };
    let pitch = this.pitch;
    while (pitch < 1.3 && terhalang(pitch)) pitch += 0.08;
    this._pitchNyata += ((pitch - this._pitchNyata) || 0) * 0.15;
    const pn = this._pitchNyata;
    const arahK = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pn), Math.sin(pn), Math.cos(this.yaw) * Math.cos(pn));
    const ingin = fokus.clone().addScaledVector(arahK, this.jarak);
    this.camera.position.lerp(ingin, Math.min(1, dt * 8));
    this.camera.lookAt(fokus);
    return laju;
  }
}
