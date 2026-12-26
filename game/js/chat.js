// Chat dalam game (2026-12-26). Pesan dikirim hanya lewat RPC kirim_chat di Supabase: di sana disaring
// (kata kasar, SARA, bully-an, tautan, nomor telepon, kode/SQL/HTML), dibatasi kecepatannya, dan pelanggar
// berulang dikunci otomatis. Tamu hanya membaca. Semua teks ditampilkan dengan textContent / canvas, tidak pernah
// sebagai HTML, dan klien tidak pernah menyusun query: chat tidak bisa dipakai untuk menyentuh database.
import * as THREE from "three";
import { klien, pesan as pesanGalat } from "./akun.js";

const MAKS = 120;
const RIWAYAT = 40;
const GELEMBUNG_MS = 7000;

function gelembung(teks) {
  const c = document.createElement("canvas");
  c.width = 640; c.height = 200;
  const ctx = c.getContext("2d");
  ctx.font = '700 34px Nunito, "Arial Rounded MT Bold", system-ui, sans-serif';
  // bungkus maks 3 baris
  const kata = teks.split(" "), baris = [];
  let b = "";
  for (const k of kata) {
    const coba = b ? b + " " + k : k;
    if (ctx.measureText(coba).width > 580 && b) { baris.push(b); b = k; } else b = coba;
  }
  if (b) baris.push(b);
  if (baris.length > 3) { baris.length = 3; baris[2] = baris[2].slice(0, -1) + "…"; }
  const w = Math.min(620, Math.max(...baris.map(s => ctx.measureText(s).width)) + 40);
  const h = baris.length * 42 + 26;
  ctx.fillStyle = "rgba(255,255,255,.96)";
  ctx.beginPath(); ctx.roundRect((640 - w) / 2, 180 - h - 16, w, h, 22); ctx.fill();
  ctx.beginPath(); ctx.moveTo(305, 164); ctx.lineTo(335, 164); ctx.lineTo(320, 184); ctx.fill();
  ctx.fillStyle = "#1d2a6b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  baris.forEach((s, i) => ctx.fillText(s, 320, 180 - h - 16 + 13 + 21 + i * 42, 600));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false }));
  s.scale.set(3.2, 1.0, 1);
  s.position.y = 3.05;
  s.renderOrder = 5;
  s.name = "GelembungChat";
  return s;
}

export class Chat {
  /** @param cariAvatar username -> Object3D avatar (pemain sendiri atau pemain lain) atau null */
  constructor(cariAvatar) {
    this.cariAvatar = cariAvatar;
    this.saya = null;
    this.sudah = new Set();
    this.belumDibaca = 0;
    this.gelembung = new Map();   // username -> {sprite, sampai}
    this.$ = {
      tombol: document.querySelector("#tombol-chat"),
      badge: document.querySelector("#chat-baru"),
      panel: document.querySelector("#chat"),
      daftar: document.querySelector("#chat-daftar"),
      form: document.querySelector("#chat-form"),
      isi: document.querySelector("#chat-isi"),
      info: document.querySelector("#chat-info"),
      tutup: document.querySelector("#chat-tutup"),
    };
    this.$.isi.maxLength = MAKS;
    this.$.tombol.addEventListener("click", () => this.buka(this.$.panel.hidden));
    this.$.tutup.addEventListener("click", () => this.buka(false));
    this.$.form.addEventListener("submit", e => { e.preventDefault(); this.kirim(); });
    this.$.isi.addEventListener("keydown", e => { if (e.key === "Escape") this.buka(false); });
  }

  async mulai(saya, terlogin) {
    this.saya = terlogin ? saya : null;
    this.$.isi.disabled = !this.saya;
    this.$.form.querySelector("button").disabled = !this.saya;
    this.$.isi.placeholder = this.saya ? "Tulis pesan sopan…" : "Masuk sebagai warga untuk ikut chat";
    try {
      const sb = await klien();
      const { data } = await sb.from("chat").select("id, username, isi, dibuat").order("dibuat", { ascending: false }).limit(RIWAYAT);
      (data || []).reverse().forEach(m => this.#tampil(m, false));
      sb.channel("chat-kota")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat" }, ({ new: m }) => this.#tampil(m, true))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat" }, ({ old }) => this.#hapus(old?.id))
        .subscribe();
    } catch (e) { console.warn("Chat tidak tersambung:", e); }
  }

  buka(ya) {
    this.$.panel.hidden = !ya;
    this.$.tombol.classList.toggle("aktif", ya);
    if (ya) {
      this.belumDibaca = 0; this.$.badge.hidden = true;
      this.$.daftar.scrollTop = this.$.daftar.scrollHeight;
      if (this.saya && matchMedia("(pointer: fine)").matches) this.$.isi.focus();
    }
  }

  async kirim() {
    const isi = this.$.isi.value.replace(/\s+/g, " ").trim();
    if (!isi || !this.saya) return;
    const tombol = this.$.form.querySelector("button");
    tombol.disabled = true;
    try {
      const sb = await klien();
      // hasil null = terkirim; teks = alasan ditolak (kata kasar, SARA, bully-an, dsb.)
      const { data: ditolak, error } = await sb.rpc("kirim_chat", { p_isi: isi.slice(0, MAKS) });
      if (error) throw error;
      if (ditolak) { this.#info(String(ditolak)); return; }
      this.$.isi.value = "";
      this.#info("");
    } catch (e) {
      this.#info(pesanGalat(e));
    } finally { tombol.disabled = false; }
  }

  #info(t) { this.$.info.textContent = t; this.$.info.hidden = !t; }

  #tampil(m, baru) {
    if (!m || this.sudah.has(m.id) || typeof m.isi !== "string" || typeof m.username !== "string") return;
    this.sudah.add(m.id);
    const li = document.createElement("li");
    li.dataset.id = m.id;
    const nama = document.createElement("b");
    nama.textContent = "@" + m.username;
    if (m.username === "virtualworld.id") li.classList.add("wali");
    if (m.username === this.saya) li.classList.add("saya");
    const isi = document.createElement("span");
    isi.textContent = " " + m.isi;
    li.append(nama, isi);
    this.$.daftar.appendChild(li);
    while (this.$.daftar.children.length > RIWAYAT) this.$.daftar.firstElementChild.remove();
    this.$.daftar.scrollTop = this.$.daftar.scrollHeight;
    if (baru) {
      this.#gelembung(m.username, m.isi);
      if (this.$.panel.hidden && m.username !== this.saya) {
        this.belumDibaca++;
        this.$.badge.textContent = this.belumDibaca > 9 ? "9+" : this.belumDibaca;
        this.$.badge.hidden = false;
      }
    }
  }

  #hapus(id) {
    if (id == null) return;
    this.$.daftar.querySelector(`li[data-id="${Number(id)}"]`)?.remove();
  }

  #gelembung(u, isi) {
    const av = this.cariAvatar(u);
    if (!av) return;
    const lama = this.gelembung.get(u);
    if (lama) lama.sprite.parent?.remove(lama.sprite);
    const s = gelembung(isi);
    av.add(s);
    this.gelembung.set(u, { sprite: s, sampai: performance.now() + GELEMBUNG_MS });
  }

  /** dipanggil tiap frame: hapus gelembung yang sudah lewat waktunya */
  perbarui() {
    const kini = performance.now();
    for (const [u, g] of this.gelembung) {
      if (kini > g.sampai) {
        g.sprite.parent?.remove(g.sprite);
        g.sprite.material.map.dispose(); g.sprite.material.dispose();
        this.gelembung.delete(u);
      }
    }
  }
}
