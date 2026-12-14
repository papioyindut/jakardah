// HUD khas Jakardah: jam WIB, Kas Daerah, peta mini dari denah, kartu warga, cari warga.
import { DENAH_PNG, UKURAN_PETAK, IG } from "./konfig.js";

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

  peta(pemain, arahKamera, penanda) {
    const el = $("#peta-gambar"), box = $("#peta");
    const d = this.keDenah(pemain.position.x, pemain.position.z);
    if (!d) return;
    const zoom = 2.2, W = box.clientWidth;
    const lebar = W * zoom, tinggi = lebar * this.ukuranDenah.h / this.ukuranDenah.w;
    el.style.backgroundSize = `${lebar}px ${tinggi}px`;
    el.style.backgroundPosition = `${W / 2 - d.u * lebar}px ${W / 2 - d.v * tinggi}px`;
    $("#peta-panah").style.transform = `translate(-50%,-50%) rotate(${-pemain.rotation.y + Math.PI}rad)`;
    for (const [id, pos] of Object.entries(penanda)) {
      const m = document.getElementById(id);
      if (!m) continue;
      if (!pos) { m.hidden = true; continue; }
      const q = this.keDenah(pos.x, pos.z);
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
      if (!cocok.length) hasil.innerHTML = `<p>Belum ada warga "@${q}". Follow @${IG} dan tunggu rumahmu dibangun!</p>`;
    });
  }

  pesan(teks, lama = 2600) {
    const p = $("#pesan");
    p.textContent = teks; p.hidden = false;
    clearTimeout(this.tPesan);
    this.tPesan = setTimeout(() => { p.hidden = true; }, lama);
  }
}
