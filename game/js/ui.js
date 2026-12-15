// HUD khas Jakardah: jam WIB, Kas Daerah, peta mini dari denah, kartu warga, cari warga.
import { DENAH_PNG, RENCANA_JPG, RENCANA_BATAS, UKURAN_PETAK, IG } from "./konfig.js";

const $ = s => document.querySelector(s);
// mata uang game Jakardah: Receh (virtual), ditulis "Rc", contoh Rc 50.000
export const receh = n => "Rc " + Math.round(n).toLocaleString("id-ID");
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const tgl = s => { if (!s) return ""; const [y, m, d] = s.split("-").map(Number); return `${d} ${BULAN[m - 1]} ${y}`; };
const IKON_FASE = { pagi: "🌤", siang: "☀️", sore: "🌇", malam: "🌙" };

export class UI {
  constructor({ data, kota }) {
    this.data = data; this.kota = kota;
    $("#kas").textContent = receh(data.kas.saldo || 0);
    $("#jumlah-warga").textContent = Object.keys(data.warga).length;
    $("#peta-gambar").style.backgroundImage = `url(${DENAH_PNG})`;
    this.ukuranDenah = { w: 1600, h: 2133 };
    const img = new Image();
    img.onload = () => { this.ukuranDenah = { w: img.naturalWidth, h: img.naturalHeight }; };
    img.src = DENAH_PNG;
    // di luar Jakardah Pusat peta mini memakai peta rencana (kota baru, jalan raya, mall)
    this.petaAktif = "denah";
    this.ukuranRencana = { w: 1800, h: 1632 };
    const img2 = new Image();
    img2.onload = () => { this.ukuranRencana = { w: img2.naturalWidth, h: img2.naturalHeight }; };
    img2.src = RENCANA_JPG;
    this.#cari();
  }

  waktu(w) {
    $("#jam").textContent = w.jam;
    $("#fase").textContent = `${IKON_FASE[w.fase]} ${w.fase}`;
  }

  // posisi dunia -> koordinat denah (0..1)
  keDenah(x, z) {
    let terbaik = null, jarak = Infinity;
    for (const [n, t] of Object.entries(this.kota.petak)) {
      const d = Math.max(Math.abs(x - t.x), Math.abs(z - t.z));
      if (d < jarak && this.data.petak[n]) { jarak = d; terbaik = n; }
    }
    if (!terbaik) return null;
    const t = this.kota.petak[terbaik], p = this.data.petak[terbaik];
    return { u: p.x + ((x - t.x) / UKURAN_PETAK + 0.5) * p.w, v: p.y + ((z - t.z) / UKURAN_PETAK + 0.5) * p.h };
  }

  // posisi dunia -> koordinat peta rencana (0..1); three z = -y Blender
  keRencana(x, z) {
    const b = RENCANA_BATAS;
    return { u: (x - b.x0) / (b.x1 - b.x0), v: (b.y1 + z) / (b.y1 - b.y0) };
  }

  peta(pemain, arahKamera, penanda) {
    const el = $("#peta-gambar"), box = $("#peta");
    // Jakardah Pusat: x -90..90, z -150..90 (petak tanah1..12)
    const { x, z } = pemain.position;
    const pusat = x > -90 && x < 90 && z > -150 && z < 90;
    const mode = pusat ? "denah" : "rencana";
    if (mode !== this.petaAktif) {
      this.petaAktif = mode;
      el.style.backgroundImage = `url(${pusat ? DENAH_PNG : RENCANA_JPG})`;
    }
    const ke = pusat ? (a, b) => this.keDenah(a, b) : (a, b) => this.keRencana(a, b);
    const ukuran = pusat ? this.ukuranDenah : this.ukuranRencana;
    const d = ke(x, z);
    if (!d) return;
    const W = box.clientWidth;
    // skala meter sama dengan denah Pusat (W*2.2 px per 180 m), sedikit diperkecil di kota baru
    const lebar = pusat ? W * 2.2 : W * 2.2 * (RENCANA_BATAS.x1 - RENCANA_BATAS.x0) / 180 * 0.6;
    const tinggi = lebar * ukuran.h / ukuran.w;
    el.style.backgroundSize = `${lebar}px ${tinggi}px`;
    el.style.backgroundPosition = `${W / 2 - d.u * lebar}px ${W / 2 - d.v * tinggi}px`;
    $("#peta-panah").style.transform = `translate(-50%,-50%) rotate(${-pemain.rotation.y + Math.PI}rad)`;
    for (const [id, pos] of Object.entries(penanda)) {
      const m = document.getElementById(id);
      if (!m) continue;
      if (!pos) { m.hidden = true; continue; }
      const q = ke(pos.x, pos.z);
      if (!q) { m.hidden = true; continue; }
      let dx = (q.u - d.u) * lebar, dy = (q.v - d.v) * tinggi;
      const r = W / 2 - 10, l = Math.hypot(dx, dy);
      if (l > r) { dx *= r / l; dy *= r / l; }
      m.hidden = false;
      m.style.transform = `translate(${W / 2 + dx}px, ${W / 2 + dy}px) translate(-50%,-50%)`;
    }
    void arahKamera;
  }

  kartu(username) {
    const k = $("#kartu");
    if (!username) { k.hidden = true; this.kartuAktif = null; return; }
    if (this.kartuAktif === username) return;
    this.kartuAktif = username;
    const w = this.data.warga[username];
    k.hidden = false;
    k.querySelector(".k-nama").textContent = "@" + username;
    k.querySelector(".k-detail").textContent = w
      ? [w.hunian || "Rumah sendiri", w.lokasi, w.tanggal && "warga sejak " + tgl(w.tanggal)].filter(Boolean).join(" · ")
      : "Warga Jakardah";
    k.querySelector(".k-ig").href = `https://instagram.com/${encodeURIComponent(username)}`;
  }

  #cari() {
    const input = $("#cari-input"), hasil = $("#cari-hasil");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase().replace(/^@/, "");
      hasil.innerHTML = "";
      if (q.length < 2) return;
      const cocok = Object.keys(this.data.warga).filter(u => u.includes(q)).slice(0, 8);
      for (const u of cocok) {
        const b = document.createElement("button");
        b.textContent = "@" + u;
        b.onclick = () => { this.saatPilihWarga?.(u); $("#panel-cari").hidden = true; input.value = ""; hasil.innerHTML = ""; };
        hasil.appendChild(b);
      }
      if (!cocok.length) {
        // textContent: teks ketikan tidak pernah dibaca sebagai HTML
        const p = document.createElement("p");
        p.textContent = `Belum ada warga "@${q}". Follow @${IG} dan tunggu rumahmu dibangun!`;
        hasil.appendChild(p);
      }
    });
  }

  pesan(teks, lama = 2600) {
    const p = $("#pesan");
    p.textContent = teks; p.hidden = false;
    clearTimeout(this.tPesan);
    this.tPesan = setTimeout(() => { p.hidden = true; }, lama);
  }
}
