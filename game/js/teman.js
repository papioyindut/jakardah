// Pemain lain yang sedang online: avatar + nama @username, bergerak halus (Supabase Realtime, channel privat "kota").
// Hanya warga yang login yang mengirim posisi; tamu ikut melihat. Hemat kuota Realtime gratis:
// posisi dikirim maks ~3x/detik saat bergerak, saat diam hanya denyut tiap 5 detik.
import * as THREE from "three";
import { klien } from "./akun.js";
import { buatAvatar, animasiJalan } from "./avatar.js";

const KIRIM_MS = 330;          // jeda minimal antar kiriman saat bergerak
const DENYUT_MS = 5000;        // kiriman saat diam (supaya pemain baru tetap melihat kita)
const HILANG_MS = 16000;       // tidak ada kabar selama ini -> avatar dihapus

function papanNama(teks) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 96;
  const ctx = c.getContext("2d");
  ctx.font = '800 46px Nunito, "Arial Rounded MT Bold", system-ui, sans-serif';
  const w = Math.min(500, ctx.measureText(teks).width + 44);
  ctx.fillStyle = "rgba(29,42,107,.85)";
  ctx.beginPath(); ctx.roundRect((512 - w) / 2, 14, w, 68, 34); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(teks, 256, 50, 470);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  s.scale.set(2.6, 0.49, 1);
  s.position.y = 2.25;
  s.renderOrder = 3;
  return s;
}

export class Teman {
  /** @param kunciAvatar username -> kunci warna avatar (objek 3D) */
  constructor(scene, kunciAvatar) {
    this.scene = scene;
    this.kunciAvatar = kunciAvatar;
    this.lain = new Map();       // username -> { av, tujuan:{x,z,r}, laju, kabar }
    this.saya = null;
    this.ch = null;
    this.tKirim = 0;
    this.terkirim = null;
    this.paksa = false;
    this.saatJumlah = () => {};
  }

  async mulai(saya, terlogin) {
    try {
      const sb = await klien();
      this.saya = terlogin ? saya : null;
      await sb.realtime.setAuth();                  // token sesi warga (atau kunci publik untuk tamu)
      const ch = sb.channel("kota", { config: { private: true, broadcast: { self: false },
        presence: { key: this.saya || "" } } });
      ch.on("broadcast", { event: "pos" }, ({ payload }) => this.#terima(payload));
      ch.on("presence", { event: "join" }, ({ key }) => { if (key && key !== this.saya) this.paksa = true; });
      ch.on("presence", { event: "leave" }, ({ key }) => this.#hapus(key));
      ch.on("presence", { event: "sync" }, () => this.#hitung());
      ch.subscribe(async status => {
        this.siap = status === "SUBSCRIBED";
        if (this.siap && this.saya) { await ch.track({ u: this.saya }); this.paksa = true; }
      });
      this.ch = ch;
    } catch (e) { console.warn("Pemain online tidak tersambung:", e); }
  }

  #hitung() {
    const st = this.ch?.presenceState() || {};
    this.saatJumlah(Object.keys(st).filter(k => k).length);
  }

  async #terima(p) {
    if (!p || typeof p.u !== "string" || p.u === this.saya) return;
    if (![p.x, p.z, p.r].every(Number.isFinite)) return;
    let t = this.lain.get(p.u);
    if (!t) {
      t = { av: null, tujuan: { x: p.x, z: p.z, r: p.r }, laju: 0, kabar: performance.now() };
      this.lain.set(p.u, t);
      const av = await buatAvatar(this.kunciAvatar(p.u));
      if (this.lain.get(p.u) !== t) return;         // sudah pergi saat model dimuat
      av.add(papanNama("@" + p.u));
      av.position.set(p.x, 0, p.z);
      av.rotation.y = p.r;
      this.scene.add(av);
      t.av = av;
    }
    t.tujuan = { x: p.x, z: p.z, r: p.r };
    t.laju = Math.max(0, Math.min(2, Number(p.l) || 0));
    t.kabar = performance.now();
  }

  #hapus(u) {
    const t = this.lain.get(u);
    if (!t) return;
    if (t.av) this.scene.remove(t.av);
    this.lain.delete(u);
  }

  /** dipanggil tiap frame dari loop game */
  perbarui(dt, pemain, laju) {
    const kini = performance.now();
    for (const [u, t] of this.lain) {
      if (kini - t.kabar > HILANG_MS) { this.#hapus(u); continue; }
      if (!t.av) continue;
      const a = Math.min(1, dt * 8);
      t.av.position.x += (t.tujuan.x - t.av.position.x) * a;
      t.av.position.z += (t.tujuan.z - t.av.position.z) * a;
      let d = t.tujuan.r - t.av.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      t.av.rotation.y += d * a;
      const dekat = Math.hypot(t.tujuan.x - t.av.position.x, t.tujuan.z - t.av.position.z) > 0.05;
      animasiJalan(t.av, dt, dekat ? Math.max(t.laju, 0.6) : 0);
    }
    if (!this.saya || !this.siap || !pemain) return;
    const p = { u: this.saya, x: +pemain.position.x.toFixed(2), z: +pemain.position.z.toFixed(2),
      r: +pemain.rotation.y.toFixed(2), l: +(laju || 0).toFixed(2) };
    const s = this.terkirim;
    const berubah = !s || Math.hypot(p.x - s.x, p.z - s.z) > 0.05 || Math.abs(p.r - s.r) > 0.05 || (p.l > 0) !== (s.l > 0);
    const jeda = kini - this.tKirim;
    if ((berubah && jeda > KIRIM_MS) || jeda > DENYUT_MS || this.paksa) {
      this.ch.send({ type: "broadcast", event: "pos", payload: p });
      this.terkirim = p; this.tKirim = kini; this.paksa = false;
    }
  }
}
