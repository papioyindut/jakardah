// Game Jakardah: perekat semua modul.
import * as THREE from "three";
import { muatKota, titikBebas, Tabrakan } from "./kota.js";
import { muatPerluasan } from "./perluasan.js";
import { muatDataKota, muatRumah, dengarRumah } from "./data.js";
import { Waktu } from "./waktu.js";
import { muatWarnaWarga, buatAvatar, animasiJalan } from "./avatar.js";
import { Teman } from "./teman.js";
import { Chat } from "./chat.js";
import { Kendali } from "./kendali.js";
import { UI, receh } from "./ui.js";
import * as akun from "./akun.js";
import { terapkanRumah, buatRuangUnit, BARANG_RUMAH, BARANG_UNIT, WARNA, HALAMAN } from "./tatarumah.js";
import { tombolBarang } from "./ikon.js";
import { RUANG, PERABOT, UKURAN, BATAS, BATAS_ATAS, MAKS_PER_RUANG, TANGGA, rapikan, jepit, lantaiRumah, pusatPetak, petakDi,
  buatRumahDalam, buangRumahDalam, pintuDepan, isiTabrakan, inventori, GABUNG, digabung, rumahKhusus } from "./rumahdalam.js";

const $ = s => document.querySelector(s);
const HP = matchMedia("(pointer: coarse)").matches;
const LOKAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: !HP, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, HP ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = HP ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
$("#dunia").appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.3, 900);
camera.position.set(0, 60, 80);
const waktu = new Waktu(scene, renderer);
ukurUlang();

function ukurUlang() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 44 : 50;     // layar tegak (HP): karakter tidak tampak terlalu kecil
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", ukurUlang);
addEventListener("orientationchange", () => setTimeout(ukurUlang, 300));

// ---------------------------------------------------------------- memuat
const progres = v => { $("#muat-isi").style.width = Math.round(v * 100) + "%"; };
const [data, kota, , rumahDesain] = await Promise.all([
  muatDataKota(),
  muatKota(scene, v => progres(v * 0.9)),
  muatWarnaWarga(),
  muatRumah(),
]);
waktu.nyala = kota.nyala;
// kota baru (rencana perluasan + Jakardah Mall): dimuat di belakang layar sesudah Pusat siap
setTimeout(() => muatPerluasan(scene, kota).catch(e => console.warn("Kota baru gagal dimuat", e)), 1500);
// GLTFLoader membuang . : / [ ] dari nama node ("Rumah_anggizerlina.dr" -> "anggizerlinadr"):
// kembalikan kunci rumah ke username/objek aslinya supaya rumah, kartu warga, dan titik muncul cocok
const tanpaTanda = s => s.replace(/[[\]./:]/g, "");
for (const [u, w] of Object.entries(data.warga)) {
  for (const asli of new Set([u, w?.objek].filter(Boolean).map(s => s.toLowerCase()))) {
    const s = tanpaTanda(asli);
    if (s !== asli && kota.rumah[s] && !kota.rumah[asli]) { kota.rumah[asli] = kota.rumah[s]; delete kota.rumah[s]; }
  }
}
const ui = new UI({ data, kota });
// username IG -> kunci objek 3D (Rumah_<objek>, warna avatar). Bisa beda: salah ketik lama atau ganti username IG.
const objekDari = u => (data.warga[u]?.objek || u).toLowerCase();
const rumahDari = u => kota.rumah[objekDari(u)] || kota.rumah[u];
// pemain lain yang sedang online (avatar + nama), Pak Parjo tetap model Parjo
const teman = new Teman(scene, u => (u === "virtualworld.id" ? u : objekDari(u)));
// chat dalam game: gelembung muncul di atas avatar pengirim
const chat = new Chat(u => (u === saya ? pemain : teman.lain.get(u)?.av) || null);
teman.saatJumlah = n => {
  $("#jumlah-online").textContent = n;
  $("#chip-online").hidden = n < 1;
};

for (const [u, d] of Object.entries(rumahDesain)) terapkanRumah(rumahDari(u), d);
dengarRumah((u, d) => {
  rumahDesain[u] = d;
  terapkanRumah(rumahDari(u), d);
  if (u !== saya) ui.pesan(`@${u} baru saja menata rumahnya ✨`);
}).catch(e => console.warn("Realtime tidak tersambung:", e));
progres(1);

// lokasi tempat tinggal tiap warga: rumah sendiri, atau gedung apartemen/rusun
function tempatTinggal(u) {
  if (rumahDari(u)) return { jenis: "rumah", node: rumahDari(u) };
  const w = data.warga[u];
  if (w?.hunian) {
    const kunci = w.hunian.replace(/\s*unit.*$/i, "").replace(/\s+/g, "");
    const g = kota.bangunan[kunci];
    if (g) return { jenis: "unit", node: g[0], unit: w.hunian };
  }
  return null;
}
const posisiDunia = node => node.getWorldPosition(new THREE.Vector3());

// ---------------------------------------------------------------- layar awal
let saya = null;                // username warga yang login (langkah 5: verifikasi komentar)
const kendali = new Kendali(camera, renderer.domElement, kota.tabrakan);
// layar memuat hilang sepenuhnya dulu, baru kartu awal muncul (tidak bertumpuk)
$("#muat").classList.add("selesai");
await new Promise(r => setTimeout(r, 520));
$("#muat").hidden = true;
$("#awal").hidden = false;

const coba = new URLSearchParams(location.search).get("coba");
let terlogin = false;           // true = login sungguhan (Supabase Auth); false = tamu / uji lokal
if (LOKAL && coba) $("#tombol-tamu").textContent = `Uji sebagai @${coba}`;
$("#tombol-tamu").onclick = () => mulai(LOKAL && coba ? coba.toLowerCase() : null);

// sesi tersimpan di perangkat: langsung tawarkan "Masuk sebagai @username"
akun.sesi().then(u => {
  if (!u) return;
  $("#tombol-masuk").textContent = `Masuk sebagai @${u}`;
  $("#tombol-masuk").dataset.sesi = u;
  $("#tombol-keluar").hidden = false;
}).catch(() => {});
$("#tombol-keluar").onclick = async () => {
  await akun.keluar();
  delete $("#tombol-masuk").dataset.sesi;
  $("#tombol-masuk").textContent = "Masuk sebagai Warga";
  $("#tombol-keluar").hidden = true;
  ui.pesan("Sudah keluar.");
};
$("#tombol-masuk").onclick = () => {
  const u = $("#tombol-masuk").dataset.sesi;
  if (u) { terlogin = true; mulai(u); return; }
  bukaAkun(localStorage.getItem("jakardah_tiket") ? "kode" : "masuk");
};

akun.saatKeluar(() => {
  if (!terlogin) return;
  terlogin = false;
  $("#chip-saldo").hidden = true;
  ui.pesan("Kamu sudah keluar dari akun. Muat ulang halaman untuk masuk lagi.");
}).catch(() => {});

// ---------------------------------------------------------------- panel akun: masuk / daftar / lupa password
const TIKET = "jakardah_tiket";           // kode yang sedang menunggu komentar (tetap ada walau pindah ke app IG)
// kode-kode sebelumnya yang diminta DARI PERANGKAT INI (warga sering minta kode lagi sebelum bot sempat cek).
// Kalau salah satunya sudah terverifikasi, itu yang dipakai. Hanya tiket milik perangkat ini yang dihitung:
// tiket orang lain tidak pernah dipakai, jadi verifikasi warga tidak bisa ditumpangi orang lain.
const TIKET_LAMA = "jakardah_tiket_lama";
const bacaJson = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const hapusTiket = () => { localStorage.removeItem(TIKET); localStorage.removeItem(TIKET_LAMA); };
let pantau = null;
function tampil(bagian) {
  for (const b of ["masuk", "minta", "kode", "sandi"]) $(`#akun-${b}`).hidden = b !== bagian;
  $("#akun-galat").textContent = "";
}
function galat(e) { $("#akun-galat").textContent = e.message || String(e); }
function bukaAkun(bagian) {
  $("#awal").hidden = true; $("#panel-akun").hidden = false;
  if (bagian === "kode") tampilkanKode(); else tampil(bagian);
}
$("#akun-tutup").onclick = () => { clearInterval(pantau); $("#panel-akun").hidden = true; $("#awal").hidden = false; };
$("#ke-daftar").onclick = () => { $("#minta-judul").textContent = "Daftar warga"; $("#minta-kirim").dataset.tujuan = "daftar"; tampil("minta"); };
$("#ke-lupa").onclick = () => { $("#minta-judul").textContent = "Lupa password"; $("#minta-kirim").dataset.tujuan = "reset"; tampil("minta"); };
for (const b of document.querySelectorAll(".ke-masuk")) b.onclick = () => { hapusTiket(); clearInterval(pantau); tampil("masuk"); };

$("#akun-masuk").onsubmit = async e => {
  e.preventDefault();
  const tombol = e.submitter; tombol.disabled = true;
  try {
    const u = await akun.masuk($("#masuk-user").value, $("#masuk-sandi").value);
    terlogin = true; $("#panel-akun").hidden = true; mulai(u);
  } catch (err) { galat(err); } finally { tombol.disabled = false; }
};
$("#akun-minta").onsubmit = async e => {
  e.preventDefault();
  const tombol = e.submitter; tombol.disabled = true;
  try {
    const tujuan = $("#minta-kirim").dataset.tujuan || "daftar";
    const k = await akun.mintaKode($("#minta-user").value, tujuan);
    const baru = { ...k, username: akun.rapikan($("#minta-user").value), tujuan };
    // kode sebelumnya untuk username + tujuan yang sama disimpan, maksimal 5, yang kedaluwarsa dibuang
    const lama = bacaJson(TIKET);
    const daftar = [...(bacaJson(TIKET_LAMA) || []), ...(lama ? [lama] : [])]
      .filter(x => x?.tiket && x.username === baru.username && x.tujuan === tujuan && new Date(x.kadaluarsa) > new Date())
      .slice(-5);
    localStorage.setItem(TIKET_LAMA, JSON.stringify(daftar));
    localStorage.setItem(TIKET, JSON.stringify(baru));
    tampilkanKode();
  } catch (err) {
    galat(err);
    // belum punya rumah: tawarkan daftar tunggu calon warga
    if (/belum jadi warga/.test(err.message)) { $("#calon-user").textContent = "@" + akun.rapikan($("#minta-user").value); $("#calon").hidden = false; }
  } finally { tombol.disabled = false; }
};
$("#minta-user").oninput = () => { $("#calon").hidden = true; };
$("#calon-daftar").onclick = async () => {
  const b = $("#calon-daftar"); b.disabled = true;
  try {
    const hasil = await akun.daftarCalon($("#minta-user").value);
    $("#akun-galat").textContent = "";
    $("#calon-isi").innerHTML = hasil === "sudah_warga"
      ? "Kamu ternyata sudah warga! Coba minta kode lagi."
      : "✅ Kamu masuk daftar tunggu. Follow <b>@virtualworld.id</b> dan tulis usulan bangunan di komentar reel terbaru, biar Pak Parjo membangunkan rumahmu di video berikutnya!";
    window.open("https://www.instagram.com/virtualworld.id/", "_blank", "noopener");
  } catch (err) { galat(err); } finally { b.disabled = false; }
};
function tampilkanKode() {
  const t = JSON.parse(localStorage.getItem(TIKET) || "null");
  if (!t) { tampil("masuk"); return; }
  tampil("kode");
  $("#kode-besar").textContent = t.kode;
  $("#kode-user").textContent = "@" + t.username;
  $("#kode-status").textContent = "Menunggu komentarmu… (dicek otomatis)";
  const lanjutSandi = x => {
    clearInterval(pantau);
    localStorage.setItem(TIKET, JSON.stringify(x));   // tiket terverifikasi ini yang dipakai saat membuat password
    tampil("sandi"); $("#sandi-user").textContent = "@" + x.username;
  };
  const cek = async () => {
    try {
      const s = await akun.statusKode(t.tiket);
      const masihBerlaku = s && new Date(s.kadaluarsa) > new Date() && !s.dipakai;
      if (masihBerlaku && s.terverifikasi) return lanjutSandi(t);
      // kode terbaru belum lolos: cek kode-kode sebelumnya dari perangkat ini
      const sisa = [];
      for (const x of bacaJson(TIKET_LAMA) || []) {
        if (x.username !== t.username || x.tujuan !== t.tujuan) continue;
        const sx = await akun.statusKode(x.tiket).catch(() => null);
        if (!sx || sx.dipakai || new Date(sx.kadaluarsa) < new Date()) continue;
        if (sx.terverifikasi) { localStorage.removeItem(TIKET_LAMA); return lanjutSandi(x); }
        sisa.push(x);
      }
      localStorage.setItem(TIKET_LAMA, JSON.stringify(sisa));
      if (!masihBerlaku) {
        if (sisa.length) {                 // kode terbaru habis, tapi masih ada kode lain yang menunggu: tampilkan itu
          localStorage.setItem(TIKET, JSON.stringify(sisa.pop()));
          localStorage.setItem(TIKET_LAMA, JSON.stringify(sisa));
          return tampilkanKode();
        }
        clearInterval(pantau); hapusTiket();
        galat(new Error("Kode sudah kedaluwarsa atau sudah dipakai. Minta kode baru ya."));
        tampil("masuk"); return;
      }
    } catch (err) { $("#kode-status").textContent = "Belum tersambung, mencoba lagi…"; }
  };
  clearInterval(pantau); pantau = setInterval(cek, 10000); cek();
}
$("#kode-salin").onclick = async () => {
  try { await navigator.clipboard.writeText($("#kode-besar").textContent); ui.pesan("Kode disalin 📋"); }
  catch { ui.pesan("Salin manual: " + $("#kode-besar").textContent); }
};
$("#akun-sandi").onsubmit = async e => {
  e.preventDefault();
  const t = JSON.parse(localStorage.getItem(TIKET) || "null");
  const a = $("#sandi-1").value, b = $("#sandi-2").value;
  if (a.length < 8) return galat(new Error("Password minimal 8 karakter."));
  if (a !== b) return galat(new Error("Kedua password tidak sama."));
  const tombol = e.submitter; tombol.disabled = true;
  try {
    const r = await akun.aturPassword(t.tiket, a);
    hapusTiket();
    const u = await akun.masuk(r.username, a);
    terlogin = true; $("#panel-akun").hidden = true; mulai(u);
  } catch (err) { galat(err); } finally { tombol.disabled = false; }
};
// kembali dari app Instagram: langsung cek lagi
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !$("#akun-kode").hidden) tampilkanKode();
});

let pemain;
async function mulai(username) {
  if (username && terlogin && !data.warga[username]) {   // cache kota lama (warga baru belum ada): ambil ulang
    Object.assign(data, await muatDataKota(true));
  }
  saya = username && data.warga[username] ? username : null;
  if (saya && !terlogin && !rumahDesain[saya]) {   // mode uji lokal: desain yang tersimpan di perangkat ini
    try {
      const d = JSON.parse(localStorage.getItem("jakardah_desain_" + saya) || "null");
      if (d) { rumahDesain[saya] = d; terapkanRumah(rumahDari(saya), d); }
    } catch { /* abaikan */ }
  }
  $("#awal").hidden = true;
  $("#hud").hidden = false;
  if (HP) $("#joystick").hidden = false;
  pemain = await buatAvatar(saya ? (saya === "virtualworld.id" ? saya : objekDari(saya)) : "tamu");
  const tt = saya && tempatTinggal(saya);
  const awal = tt ? posisiDunia(tt.node) : new THREE.Vector3(0, 0, 0);
  pemain.position.copy(titikBebas(kota.tabrakan, awal.x, awal.z + (tt ? 5 : 0)));
  scene.add(pemain);
  kendali.pasangPemain(pemain);
  teman.mulai(saya, terlogin);
  chat.mulai(saya, terlogin);
  $("#nama-saya").textContent = saya ? "@" + saya : "Tamu";
  $("#tombol-rumahku").hidden = !saya;
  ui.pesan(saya ? `Selamat datang di rumah, @${saya}!` : "Selamat datang di Jakardah! Jalan-jalan yuk.");
  if (saya && terlogin && await akun.sayaWali()) $("#tombol-wali").hidden = false;   // Pak Parjo
  if (saya && terlogin) {                 // bonus login harian + saldo Receh
    try {
      const g = await akun.klaimGaji();
      $("#saldo").textContent = receh(g.saldo);
      $("#chip-saldo").hidden = false;
      if (g.dibayar > 0) setTimeout(() => ui.pesan(`Bonus login hari ini +${receh(g.dibayar)} 🎉`), 2500);
    } catch (e) { console.warn("Saldo tidak terbaca:", e); }
  }
}

// ---------------------------------------------------------------- lagu latar "Pak Parjo Walikota"
// pelan (15%), berulang; mulai setelah ketukan/klik/tombol pertama (aturan autoplay browser).
// Pilihan matikan disimpan di perangkat.
const lagu = new Audio("audio/pak_parjo_walikota.mp3");
lagu.loop = true; lagu.volume = 0.15; lagu.preload = "auto";
const KUNCI_MUSIK = "jakardah_musik";
let musikNyala = localStorage.getItem(KUNCI_MUSIK) !== "mati";
const tampilMusik = () => { $("#tombol-musik").textContent = musikNyala ? "🔊" : "🔇"; };
const putarLagu = () => { if (musikNyala && lagu.paused) lagu.play().catch(() => {}); };
for (const ev of ["pointerdown", "keydown", "touchstart"]) addEventListener(ev, putarLagu, { passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) lagu.pause(); else putarLagu(); });
$("#tombol-musik").onclick = e => {
  e.stopPropagation();
  musikNyala = !musikNyala;
  localStorage.setItem(KUNCI_MUSIK, musikNyala ? "nyala" : "mati");
  if (musikNyala) lagu.play().catch(() => {}); else lagu.pause();
  tampilMusik();
};
tampilMusik();

// ---------------------------------------------------------------- tombol HUD
function antarKe(node, pesan) {
  const p = posisiDunia(node);
  pemain.position.copy(titikBebas(kota.tabrakan, p.x, p.z + 5));
  ui.pesan(pesan);
}
$("#tombol-rumahku").onclick = () => {
  const tt = tempatTinggal(saya);
  if (tt) antarKe(tt.node, tt.jenis === "rumah" ? "Sampai di rumah 🏠" : `Sampai di ${tt.unit} 🏢`);
};
$("#tombol-cari").onclick = () => { $("#panel-cari").hidden = !$("#panel-cari").hidden; if (!$("#panel-cari").hidden) $("#cari-input").focus(); };
let tujuan = null;
ui.saatPilihWarga = u => {
  const tt = tempatTinggal(u);
  if (!tt) { ui.pesan(`@${u} belum punya tempat tinggal di kota.`); return; }
  tujuan = tt.node;
  antarKe(tt.node, tt.jenis === "rumah" ? `Ini rumah @${u}` : `@${u} tinggal di ${tt.unit}`);
};

// ---------------------------------------------------------------- Meja Wali Kota (hanya Pak Parjo)
$("#tombol-wali").onclick = () => { $("#panel-wali").hidden = !$("#panel-wali").hidden; $("#panel-cari").hidden = true; };
$("#wali-tutup").onclick = () => { $("#panel-wali").hidden = true; };
$("#form-umumkan").onsubmit = async e => {
  e.preventDefault();
  const b = e.submitter; b.disabled = true;
  try { await akun.umumkan($("#umum-teks").value.trim()); $("#umum-teks").value = ""; ui.pesan("Pengumuman terkirim ke semua pemain 📣"); }
  catch (err) { ui.pesan(err.message); } finally { b.disabled = false; }
};
$("#form-receh").onsubmit = async e => {
  e.preventDefault();
  const jumlah = Math.round(Number($("#receh-jumlah").value));
  const u = akun.rapikan($("#receh-user").value);
  if (!confirm(`Kirim ${receh(jumlah)} ke @${u}?`)) return;
  const b = e.submitter; b.disabled = true;
  try {
    const r = await akun.beriReceh(u, jumlah, $("#receh-alasan").value.trim());
    ui.pesan(`Terkirim ${receh(jumlah)} ke @${r.username} 💰`);
    $("#receh-jumlah").value = ""; $("#receh-alasan").value = "";
  } catch (err) { ui.pesan(err.message); } finally { b.disabled = false; }
};

// pengumuman: tampil untuk semua pemain (juga tamu); yang sudah ditutup tidak muncul lagi
const SUDAH = "jakardah_pengumuman_dibaca";
akun.dengarPengumuman((p, baru) => {
  if (!baru && Number(localStorage.getItem(SUDAH) || 0) >= p.id) return;
  $("#pengumuman-teks").textContent = p.teks;
  $("#pengumuman").hidden = false;
  $("#pengumuman").dataset.id = p.id;
}).catch(e => console.warn("Pengumuman tidak tersambung:", e));
$("#pengumuman-tutup").onclick = () => {
  localStorage.setItem(SUDAH, $("#pengumuman").dataset.id || "0");
  $("#pengumuman").hidden = true;
};

// ---------------------------------------------------------------- Tata Rumah / Tata Unit
let mode = "jalan";            // jalan | rumah | unit
let draf = null, terpilih = null, ruang = null;
const ray = new THREE.Raycaster(), bidang = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function bukaTata() {
  const tt = tempatTinggal(saya);
  if (!tt) return;
  const lama = rumahDesain[saya];
  if (tt.jenis === "rumah") {
    mode = "rumah";
    draf = lama?.jenis === "rumah" ? structuredClone(lama) : { jenis: "rumah", dekor: [] };
    draf.dekor = draf.dekor || [];
    isiPanel(BARANG_RUMAH, [["dinding", "Dinding"], ["atap", "Atap"], ["pintu", "Pintu"]], "dekor");
  } else {
    mode = "unit";
    draf = lama?.jenis === "unit" ? structuredClone(lama) : { jenis: "unit", perabot: [] };
    draf.perabot = draf.perabot || [];
    ruang = buatRuangUnit(draf);
    isiPanel(BARANG_UNIT, [["dinding", "Dinding"], ["lantai", "Lantai"]], "perabot");
  }
  kendali.aktif = false;
  $("#hud").classList.add("menata");
  $("#panel-tata").hidden = false;
  $("#judul-tata").textContent = mode === "rumah" ? "Tata Rumah" : `Tata Unit · ${tt.unit}`;
}

function isiPanel(barang, bagianWarna, kunciDaftar) {
  const w = $("#tata-warna"); w.innerHTML = "";
  for (const [k, label] of bagianWarna) {
    const baris = document.createElement("div"); baris.className = "baris-warna";
    baris.innerHTML = `<span>${label}</span>`;
    for (const c of WARNA) {
      const b = document.createElement("button");
      b.className = "swatch"; b.style.background = c; b.title = c;
      b.onclick = () => { draf[k] = c; perbaruiDraf(); };
      baris.appendChild(b);
    }
    w.appendChild(baris);
  }
  const d = $("#tata-barang"); d.innerHTML = "";
  for (const [k, def] of Object.entries(barang)) {
    if (def.sembunyi) continue;
    const b = tombolBarang(k, def.nama, def.buat, { kunciIkon: (mode === "rumah" ? "rumah:" : "unit:") + k });
    b.onclick = () => {
      if (draf[kunciDaftar].length >= 24) { ui.pesan("Maksimal 24 barang."); return; }
      const n = draf[kunciDaftar].length;          // barang baru di petak kosong berikutnya, tidak menumpuk
      const item = mode === "rumah"
        ? { jenis: k, x: ((n % 5) - 2) * 1.6, z: 3 - Math.floor(n / 5) % 2 * 1.4, r: 0 }
        : { jenis: k, x: ((n % 3) - 1) * 1.7, z: (Math.floor(n / 3) % 3 - 1) * 1.7, r: 0 };
      draf[kunciDaftar].push(item); terpilih = item; perbaruiDraf();
      ui.pesan("Ketuk tanah untuk memindahkan barang.");
    };
    d.appendChild(b);
  }
}

function perbaruiDraf() {
  if (mode === "rumah") terapkanRumah(rumahDari(saya), draf);
  else {
    const kam = ruang?.kamera;
    ruang = buatRuangUnit(draf);
    if (kam) ruang.kamera = kam;
  }
  $("#tata-aksi").hidden = !terpilih;
}

function tutupTata(simpan) {
  if (simpan) {
    rumahDesain[saya] = draf;
    if (terlogin) {                       // warga login: simpan ke Supabase, pemain lain melihatnya langsung (Realtime)
      const d = draf;
      akun.simpanDesain(saya, d).then(() => ui.pesan("Tersimpan ✅ Warga lain sudah bisa melihatnya."))
        .catch(e => ui.pesan("Gagal menyimpan: " + e.message));
    } else {                              // uji lokal (?coba=): hanya di perangkat ini
      localStorage.setItem("jakardah_desain_" + saya, JSON.stringify(draf));
      ui.pesan("Tersimpan di perangkat ini (mode uji) ✅");
    }
  } else if (mode === "rumah") terapkanRumah(rumahDari(saya), rumahDesain[saya]);
  mode = "jalan"; draf = null; terpilih = null; ruang = null;
  kendali.aktif = true;
  $("#hud").classList.remove("menata");
  $("#panel-tata").hidden = true;
}
$("#tombol-tata").onclick = bukaTata;
const zoom = f => { kendali.jarak = THREE.MathUtils.clamp(kendali.jarak * f, 3.5, 60); };
$("#zoom-masuk").onclick = () => zoom(0.75);
$("#zoom-keluar").onclick = () => zoom(1.33);
$("#tata-simpan").onclick = () => tutupTata(true);
$("#tata-batal").onclick = () => tutupTata(false);
$("#tata-putar").onclick = () => { if (terpilih) { terpilih.r = ((terpilih.r || 0) + 1) % 4; perbaruiDraf(); } };
$("#tata-hapus").onclick = () => {
  const daftar = draf[mode === "rumah" ? "dekor" : "perabot"];
  const i = daftar.indexOf(terpilih); if (i >= 0) daftar.splice(i, 1);
  terpilih = null; perbaruiDraf();
};

// ketuk tanah (rumah) / lantai (unit) untuk memindahkan barang terpilih, atau memilih barang lain
renderer.domElement.addEventListener("pointerup", e => {
  if (mode === "jalan" || !draf || e.target !== renderer.domElement) return;
  const nd = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  const kam = mode === "unit" ? ruang.kamera : camera;
  ray.setFromCamera(nd, kam);
  const titik = ray.ray.intersectPlane(bidang, new THREE.Vector3());
  if (!titik) return;
  const daftar = draf[mode === "rumah" ? "dekor" : "perabot"];
  let lokal;
  if (mode === "rumah") {
    const pusat = posisiDunia(rumahDari(saya));
    lokal = { x: titik.x - pusat.x, z: titik.z - pusat.z };
    if (Math.abs(lokal.x) > HALAMAN || Math.abs(lokal.z) > HALAMAN) { ui.pesan("Itu di luar halamanmu."); return; }
  } else lokal = { x: titik.x, z: titik.z };
  // dekat barang lain? pilih barang itu
  const dekat = daftar.find(b => b !== terpilih && Math.hypot(b.x - lokal.x, b.z - lokal.z) < 0.6);
  if (dekat) { terpilih = dekat; perbaruiDraf(); return; }
  if (!terpilih) return;
  terpilih.x = Math.round(lokal.x * 4) / 4; terpilih.z = Math.round(lokal.z * 4) / 4;
  perbaruiDraf();
});

// ---------------------------------------------------------------- Dalam rumah (hanya rumah sendiri)
// Masuk lewat tombol saat dekat rumah sendiri; keluar hanya di dekat pintu lantai 1; naik/turun di dekat tangga.
// Scene interior dibuat saat masuk dan dibuang saat keluar; data diambil sekali (rumah_dalam, hanya pemilik).
let dalam = null;              // { d, draf, jumlah, lantai, node, scene, aktif, terpilih, tukar, simpan }
const KUNCI_DALAM = u => "jakardah_dalam_" + u;
const ruangData = k => (k === "atas" ? dalam.draf.t[dalam.lantai - 2] : dalam.draf.r[k]);
const satuRuang = k => (k === "dapur" ? "tamu" : k);              // Ruang Tamu & Dapur = satu ruang (kunci "tamu")
const namaRuang = k => (digabung(k) ? GABUNG : RUANG[k]);

function bangunDalam() {
  const lama = dalam.scene;
  const tata = mode === "dalamtata";
  dalam.scene = buatRumahDalam(tata ? dalam.draf : dalam.d,
    { lantai: dalam.lantai, aktif: tata ? dalam.aktif : null, terpilih: tata ? dalam.terpilih : null, khusus: rumahKhusus(saya) });
  dalam.scene.add(pemain);
  pemain.visible = !tata;                    // saat menata, avatar tidak menutupi barang
  kendali.tabrakan = isiTabrakan(dalam.scene, new Tabrakan());
  buangRumahDalam(lama);
  $("#label-lantai").textContent = dalam.jumlah > 1 ? `Rumahku · Lantai ${dalam.lantai}` : "Rumahku";
}

async function masukRumah() {
  const tt = tempatTinggal(saya);
  if (!tt || tt.jenis !== "rumah" || mode !== "jalan") return;
  const b = $("#tombol-masuk-rumah"); b.disabled = true;
  let isi = null;
  try {
    isi = terlogin ? await akun.muatDalam(saya) : JSON.parse(localStorage.getItem(KUNCI_DALAM(saya)) || "null");
  } catch (e) { ui.pesan("Gagal membuka rumah: " + e.message); return; } finally { b.disabled = false; }
  const milik = terlogin ? await akun.milikSaya() : {};          // barang toko yang sudah dibeli (stok tambahan)
  const jumlah = lantaiRumah(tt.node);
  dalam = { d: rapikan(isi, jumlah, saya), jumlah, lantai: 1, node: tt.node, milik,
    simpan: { jarak: kendali.jarak, pitch: kendali.pitch, tabrakan: kendali.tabrakan } };
  mode = "dalam";
  kendali.jarak = 7; kendali.pitch = 0.95;
  bangunDalam();
  const p = pintuDepan(dalam.d);
  pemain.position.set(p.x, 0, p.z - p.arah * 1.1);
  pemain.rotation.y = p.arah > 0 ? Math.PI : 0;
  kendali.yaw = p.arah > 0 ? 0 : Math.PI;
  $("#hud").classList.add("didalam");
  $("#dok-dalam").hidden = false; $("#label-lantai").hidden = false;
  ui.kartu(null);
  ui.pesan("Selamat datang di rumah 🏠");
}

function keluarRumah() {
  if (!dalam || mode !== "dalam") return;
  buangRumahDalam(dalam.scene);
  scene.add(pemain); pemain.visible = true;
  const p = posisiDunia(dalam.node);
  pemain.position.copy(titikBebas(dalam.simpan.tabrakan, p.x, p.z + 5));
  Object.assign(kendali, dalam.simpan);
  dalam = null; mode = "jalan";
  $("#hud").classList.remove("didalam");
  $("#dok-dalam").hidden = true; $("#label-lantai").hidden = true;
}

function gantiLantai(n) {
  dalam.lantai = THREE.MathUtils.clamp(n, 1, dalam.jumlah);
  bangunDalam();
  pemain.position.set(TANGGA.x - 1.1, 0, TANGGA.z + .9);
  ui.pesan(`Lantai ${dalam.lantai}`);
}

// ---- tata ruang
function bukaTataDalam() {
  if (!dalam || mode !== "dalam") return;
  mode = "dalamtata";
  dalam.draf = structuredClone(dalam.d);
  const i = petakDi(pemain.position.x, pemain.position.z);
  dalam.aktif = dalam.lantai > 1 ? "atas" : satuRuang(i >= 0 ? dalam.draf.s[i] : "tamu");
  dalam.terpilih = null; dalam.tukar = false;
  kendali.aktif = false;
  $("#hud").classList.add("menata");
  $("#panel-dalam").hidden = false;
  isiPanelDalam(); bangunDalam();
}

function isiPanelDalam() {
  const atas = dalam.lantai > 1;
  $("#judul-dalam").textContent = atas ? `Tata Lantai ${dalam.lantai}` : `Tata ${namaRuang(dalam.aktif)}`;
  // tab ruang (urut letak petak) + tukar letak
  const tab = $("#dalam-ruang"); tab.innerHTML = ""; tab.hidden = atas; $("#dalam-tukar").hidden = atas;
  for (const k of dalam.draf.s) {
    if (k === "dapur") continue;
    const b = document.createElement("button");
    b.textContent = namaRuang(k); b.classList.toggle("aktif", k === dalam.aktif);
    b.onclick = () => pilihRuang(k);
    tab.appendChild(b);
  }
  $("#dalam-tukar").classList.toggle("aktif", !!dalam.tukar);
  $("#dalam-tukar").textContent = dalam.tukar ? `Pilih ruang untuk ditukar dengan ${namaRuang(dalam.aktif)}…` : "⇄ Tukar letak ruang";
  // warna dinding & lantai ruang aktif
  const w = $("#dalam-warna"); w.innerHTML = "";
  for (const [k, label] of [["w", "Dinding"], ["l", "Lantai"]]) {
    const baris = document.createElement("div"); baris.className = "baris-warna";
    baris.innerHTML = `<span>${label}</span>`;
    for (const c of WARNA) {
      const b = document.createElement("button");
      b.className = "swatch"; b.style.background = c; b.title = c;
      b.onclick = () => { ruangData(dalam.aktif)[k] = c; bangunDalam(); };
      baris.appendChild(b);
    }
    w.appendChild(baris);
  }
  // inventori: stok tiap barang (gratis 1 per rumah + yang dibeli), barang cocok ruang aktif lebih dulu.
  // Barang toko yang belum dimiliki tampil terkunci.
  const sisa = inventori(dalam.draf, dalam.milik);
  const cocok = def => satuRuang(def.ruang) === dalam.aktif;
  const daftar = Object.entries(PERABOT).sort(([, a], [, b]) => cocok(b) - cocok(a));
  const d = $("#dalam-barang"); d.innerHTML = "";
  const t = $("#dalam-toko"); t.innerHTML = "";
  for (const [kode, def] of daftar) {
    const punya = def.gratis || (dalam.milik[kode] || 0) > 0;
    if (punya) {
      const b = tombolBarang(kode, def.nama, def.buat, { kunciIkon: "dalam:" + kode, jumlah: Math.max(0, sisa[kode]) });
      b.onclick = () => sisa[kode] > 0 ? tambahPerabot(kode)
        : ui.pesan(`${def.nama} sudah ditata. Simpan ke inventori dulu untuk memindahkannya ke ruang lain.`);
      d.appendChild(b);
    } else {
      const b = tombolBarang(kode, def.nama, def.buat, { kunciIkon: "dalam:" + kode, terkunci: true });
      b.onclick = () => ui.pesan("Toko Interior belum dibuka. Nantikan di video berikutnya!");
      t.appendChild(b);
    }
  }
  $("#dalam-aksi").hidden = !dalam.terpilih;
}

function pilihRuang(k) {
  k = satuRuang(k);
  if (dalam.tukar && k !== dalam.aktif) {
    const s = dalam.draf.s;
    if (!digabung(k) && !digabung(dalam.aktif)) {           // kamar tidur <-> kamar mandi
      const a = s.indexOf(dalam.aktif), b = s.indexOf(k);
      [s[a], s[b]] = [s[b], s[a]];
    } else {                                                // ruang gabungan pindah ke sisi seberang (cermin)
      const m = (s.indexOf("tamu") ^ s.indexOf("dapur")) === 1 ? 2 : 1;
      dalam.draf.s = s.map((_, i) => s[i ^ m]);
    }
    ui.pesan(`${namaRuang(dalam.aktif)} ⇄ ${namaRuang(k)}`);
  } else dalam.aktif = k;
  dalam.tukar = false; dalam.terpilih = null;
  isiPanelDalam(); bangunDalam();
}

function tambahPerabot(kode) {
  if (inventori(dalam.draf, dalam.milik)[kode] < 1) return;
  const p = ruangData(dalam.aktif).p;
  if (p.length >= MAKS_PER_RUANG) { ui.pesan(`Maksimal ${MAKS_PER_RUANG} barang per ruang.`); return; }
  const n = p.length, jarak = dalam.aktif === "atas" ? 2 : 1;          // petak kosong berikutnya, tidak menumpuk
  p.push([kode, ...jepitRuang(dalam.aktif, ((n % 3) - 1) * jarak, (Math.floor(n / 3) % 3 - 1) * jarak), 0]);
  dalam.terpilih = [dalam.aktif, p.length - 1];
  isiPanelDalam(); bangunDalam();
  ui.pesan("Seret barang atau pakai tombol panah untuk mengatur posisinya.");
}

function tutupTataDalam(simpan) {
  if (simpan) {
    const isi = dalam.draf;
    dalam.d = isi;
    if (terlogin) {
      akun.simpanDalam(saya, isi).then(() => ui.pesan("Rumah tersimpan ✅"))
        .catch(e => ui.pesan("Gagal menyimpan: " + e.message));
    } else {
      localStorage.setItem(KUNCI_DALAM(saya), JSON.stringify(isi));
      ui.pesan("Tersimpan di perangkat ini (mode uji) ✅");
    }
  }
  mode = "dalam"; dalam.draf = null; dalam.terpilih = null; dalam.tukar = false;
  camera.clearViewOffset();
  kendali.aktif = true;
  $("#hud").classList.remove("menata");
  $("#panel-dalam").hidden = true;
  bangunDalam();
}

$("#tombol-masuk-rumah").onclick = masukRumah;
$("#dalam-keluar").onclick = keluarRumah;
$("#dalam-naik").onclick = () => gantiLantai(dalam.lantai + 1);
$("#dalam-turun").onclick = () => gantiLantai(dalam.lantai - 1);
$("#dalam-tata").onclick = bukaTataDalam;
$("#dalam-simpan").onclick = () => tutupTataDalam(true);
$("#dalam-batal").onclick = () => tutupTataDalam(false);
$("#dalam-tukar").onclick = () => { dalam.tukar = !dalam.tukar; dalam.terpilih = null; isiPanelDalam(); };
$("#dalam-putar").onclick = () => {
  if (!dalam.terpilih) return;
  const b = ruangData(dalam.terpilih[0]).p[dalam.terpilih[1]]; b[3] = (b[3] + 1) % 4; bangunDalam();
};
// geser barang terpilih 25 cm (arah layar: atas = menjauh dari kamera)
function geserTerpilih(dx, dz) {
  const tp = dalam?.terpilih; if (!tp) return;
  const b = ruangData(tp[0]).p[tp[1]];
  const c = tp[0] === "atas" ? { x: 0, z: 0 } : pusatPetak(dalam.draf.s.indexOf(tp[0]));
  const h = titikDunia(c.x + b[1] + dx, c.z + b[2] + dz);
  dalam.terpilih = h ? letakkan(tp, h) : tp;
  bangunDalam();
}
$("#dalam-kiri").onclick = () => geserTerpilih(-.25, 0);
$("#dalam-kanan").onclick = () => geserTerpilih(.25, 0);
$("#dalam-maju").onclick = () => geserTerpilih(0, -.25);
$("#dalam-mundur").onclick = () => geserTerpilih(0, .25);
$("#dalam-hapus").onclick = () => {
  if (!dalam.terpilih) return;
  ruangData(dalam.terpilih[0]).p.splice(dalam.terpilih[1], 1);          // kembali ke inventori
  dalam.terpilih = null; isiPanelDalam(); bangunDalam();
  ui.pesan("Barang disimpan ke inventori 📦");
};

// ketuk lantai: pilih ruang / pilih barang / pindahkan barang terpilih; seret barang terpilih untuk menggesernya
function titikLantai(e) {
  const nd = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(nd, camera);
  const q = ray.ray.intersectPlane(bidang, new THREE.Vector3());
  if (!q) return null;
  return titikDunia(q.x, q.z);
}
// koordinat interior -> { ruang (petak), posisi lokal di ruang itu }
function titikDunia(x, z) {
  if (dalam.lantai > 1) return Math.abs(x) > UKURAN || Math.abs(z) > UKURAN ? null : { k: "atas", x, z };
  const i = petakDi(x, z); if (i < 0) return null;
  const c = pusatPetak(i);
  return { k: dalam.draf.s[i], x: x - c.x, z: z - c.z };
}
// taruh barang terpilih di titik h; di ruang gabungan barang boleh pindah antara bagian tamu dan dapur
// batas posisi di ruang k; di ruang gabungan sisi yang menghadap pasangannya terbuka sampai garis tengah
function jepitRuang(k, x, z) {
  if (k === "atas") return hindariTangga(k, jepit(x, BATAS_ATAS), jepit(z, BATAS_ATAS));
  const lim = (v, lo, hi) => Math.round(THREE.MathUtils.clamp(v, lo, hi) * 4) / 4;
  let [x0, x1, z0, z1] = [-BATAS, BATAS, -BATAS, BATAS];
  if (digabung(k)) {
    const s = dalam.draf.s, a = s.indexOf(k), b = s.indexOf(k === "tamu" ? "dapur" : "tamu");
    const pa = pusatPetak(a), pb = pusatPetak(b), H = UKURAN / 2;
    if ((a ^ b) === 1) { if (pb.x > pa.x) x1 = H; else x0 = -H; } else { if (pb.z > pa.z) z1 = H; else z0 = -H; }
  }
  return hindariTangga(k, lim(x, x0, x1), lim(z, z0, z1));
}
// area tangga (pojok belakang-kanan, rumah bertingkat) tidak boleh ditempati barang: dorong ke tepi terdekat
const ZONA_TANGGA = { x: TANGGA.x - .45 - .75, z: TANGGA.z + .9 + .75 };    // tapak tangga + jarak aman setengah barang (meja 1 m)
function hindariTangga(k, x, z) {
  if (dalam.jumlah < 2) return [x, z];
  const c = k === "atas" ? { x: 0, z: 0 } : pusatPetak(dalam.draf.s.indexOf(k));
  const wx = c.x + x, wz = c.z + z;
  if (wx <= ZONA_TANGGA.x || wz >= ZONA_TANGGA.z) return [x, z];
  // keluar lewat sisi terdekat (kiri atau depan tangga), dibulatkan ke kisi 25 cm
  const keKiri = wx - ZONA_TANGGA.x, keDepan = ZONA_TANGGA.z - wz;
  return keKiri < keDepan ? [Math.floor((ZONA_TANGGA.x - c.x) * 4) / 4, z] : [x, Math.ceil((ZONA_TANGGA.z - c.z) * 4) / 4];
}
function letakkan(tp, h) {
  if (h.k === tp[0]) { const b = ruangData(tp[0]).p[tp[1]]; [b[1], b[2]] = jepitRuang(tp[0], h.x, h.z); return tp; }
  if (!digabung(h.k) || !digabung(tp[0])) return tp;                 // ruang lain: barang tetap di ruangnya
  const tujuan = ruangData(h.k).p;
  if (tujuan.length >= MAKS_PER_RUANG) { ui.pesan(`Bagian itu sudah penuh (maks ${MAKS_PER_RUANG} barang).`); return tp; }
  const b = ruangData(tp[0]).p.splice(tp[1], 1)[0];
  [b[1], b[2]] = jepitRuang(h.k, h.x, h.z); tujuan.push(b);
  return [h.k, tujuan.length - 1];
}
let seret = null;                // { mulai: titik awal, geser: sudah bergerak? }
renderer.domElement.addEventListener("pointerdown", e => {
  if (mode !== "dalamtata" || e.target !== renderer.domElement) return;
  const h = titikLantai(e), tp = dalam.terpilih;
  if (!h || !tp || h.k !== tp[0]) return;
  const b = ruangData(tp[0]).p[tp[1]];
  if (Math.hypot(b[1] - h.x, b[2] - h.z) < .8) seret = { x: e.clientX, y: e.clientY, geser: false };
});
renderer.domElement.addEventListener("pointermove", e => {
  if (!seret || mode !== "dalamtata") return;
  if (!seret.geser && Math.hypot(e.clientX - seret.x, e.clientY - seret.y) < 6) return;
  seret.geser = true;
  const h = titikLantai(e), tp = dalam.terpilih;
  if (!h) return;
  const baru = letakkan(tp, h);
  if (baru !== tp) { dalam.terpilih = baru; bangunDalam(); return; }   // pindah bagian tamu <-> dapur
  const b = ruangData(tp[0]).p[tp[1]];
  // gerakkan modelnya langsung (scene dibangun ulang saat jari diangkat)
  dalam.scene.traverse(o => { const u = o.userData.barang; if (u && u[0] === tp[0] && u[1] === tp[1]) o.position.set(b[1], 0, b[2]); });
});
renderer.domElement.addEventListener("pointerup", e => {
  if (mode !== "dalamtata" || e.target !== renderer.domElement) { seret = null; return; }
  if (seret?.geser) { seret = null; bangunDalam(); return; }
  seret = null;
  const h = titikLantai(e); if (!h) return;
  const k = h.k, lokal = h;
  if (dalam.tukar) { pilihRuang(k); return; }
  const p = ruangData(k).p, tp = dalam.terpilih;
  const j = p.findIndex((b, j) => !(tp && tp[0] === k && tp[1] === j) && Math.hypot(b[1] - lokal.x, b[2] - lokal.z) < .55);
  if (j >= 0) { dalam.aktif = satuRuang(k); dalam.terpilih = [k, j]; }
  else if (tp && (tp[0] === k || (digabung(tp[0]) && digabung(k)))) dalam.terpilih = letakkan(tp, h);
  else { dalam.aktif = satuRuang(k); dalam.terpilih = null; }
  isiPanelDalam(); bangunDalam();
});

if (LOKAL) window.__jk = { camera, scene, kota, kendali, lagu, teman, get pemain() { return pemain; }, get dalam() { return dalam; } };   // hanya untuk uji lokal

// ---------------------------------------------------------------- tembus pandang
// benda di antara kamera dan karakter (tajuk pohon, dinding) dibuat transparan sementara
const sinarPandang = new THREE.Raycaster();
const tembus = new Map();                       // mesh -> material asli
const bahanTembus = new WeakMap();
function jadikanTembus(m) {
  if (tembus.has(m)) return;
  tembus.set(m, m.material);
  const ubah = mat => {
    if (!bahanTembus.has(mat)) {
      const c = mat.clone(); c.transparent = true; c.opacity = 0.16; c.depthWrite = false;
      bahanTembus.set(mat, c);
    }
    return bahanTembus.get(mat);
  };
  m.material = Array.isArray(m.material) ? m.material.map(ubah) : ubah(m.material);
}
function perbaruiTembus() {
  const kepala = pemain.position.clone(); kepala.y += 1.1;
  const arah = kepala.clone().sub(camera.position);
  const jauh = arah.length();
  sinarPandang.set(camera.position, arah.normalize());
  sinarPandang.far = jauh - 0.5;
  const kena = new Set();
  for (const h of sinarPandang.intersectObjects(kota.akar, true))
    if (h.object.isMesh && !h.object.userData.label) kena.add(h.object);
  for (const [m, asli] of tembus) if (!kena.has(m)) { m.material = asli; tembus.delete(m); }
  for (const m of kena) jadikanTembus(m);
}

// ---------------------------------------------------------------- loop
const jam = new THREE.Clock();
let tWaktu = 0, tPeta = 0;
const pejalan = [];
renderer.setAnimationLoop(() => {
  const dt = Math.min(jam.getDelta(), 0.05);
  const t = jam.elapsedTime;
  if (t - tWaktu > 1 || tWaktu === 0) { ui.waktu(waktu.perbarui()); tWaktu = t; }
  if (!pemain) {                       // layar awal: kamera berputar pelan di atas kota
    camera.position.set(Math.sin(t * 0.05) * 140, 90, Math.cos(t * 0.05) * 140);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    return;
  }
  if (mode === "unit" && ruang) {
    if (!ruang.kamera) {
      ruang.kamera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 50);
      ruang.kamera.position.set(0, 6.5, 6.2); ruang.kamera.lookAt(0, 0, 0);
    }
    ruang.kamera.aspect = innerWidth / innerHeight; ruang.kamera.updateProjectionMatrix();
    renderer.render(ruang.scene, ruang.kamera);
    return;
  }
  if (dalam) {                         // di dalam rumah sendiri: kota tidak dirender, posisi tidak dikirim ke pemain lain
    if (mode === "dalamtata") {          // kamera atas: seluruh rumah pas di area yang tidak tertutup panel
      const W = innerWidth, H = innerHeight, lebar = W >= 900;
      const fx = lebar ? 0.58 : 1, fy = lebar ? 1 : 0.4;          // bagian layar yang terlihat (panel kanan / bawah)
      const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
      const ukur = UKURAN * 2 + (dalam.lantai > 1 ? 1 : 2.5), miring = 0.95;
      const d = 1.08 * Math.max((ukur / 2) / (Math.tan(vf) * (W / H) * fx), (ukur * Math.sin(miring) / 2) / (Math.tan(vf) * fy));
      camera.position.lerp(new THREE.Vector3(0, Math.sin(miring) * d, Math.cos(miring) * d), 0.15);
      camera.lookAt(0, 0, 0);
      camera.setViewOffset(W, H, lebar ? W * 0.21 : 0, lebar ? 0 : H * 0.29, W, H);
      animasiJalan(pemain, dt, 0);
    } else {
      kendali.perbarui(dt);
      if (t - tPeta > 0.15) {
        tPeta = t;
        const pp = pemain.position, pt = pintuDepan(dalam.d);
        $("#dalam-keluar").hidden = !(dalam.lantai === 1 && Math.hypot(pp.x - pt.x, pp.z - pt.z) < 1.7);
        const tangga = dalam.jumlah > 1 && Math.hypot(pp.x - TANGGA.x, pp.z - TANGGA.z) < 1.9;
        $("#dalam-naik").hidden = !(tangga && dalam.lantai < dalam.jumlah);
        $("#dalam-turun").hidden = !(tangga && dalam.lantai > 1);
      }
    }
    renderer.render(dalam.scene, camera);
    return;
  }
  let laju = 0;
  if (mode === "rumah") {              // kamera atas halaman rumah sendiri
    const p = posisiDunia(rumahDari(saya));
    // rumah di bagian atas layar, panel di bawah
    const lebar = innerWidth >= 900;            // panel di kanan (lebar) atau di bawah (HP)
    camera.position.lerp(p.clone().add(new THREE.Vector3(lebar ? 5 : 0, 15, 13)), 0.08);
    camera.lookAt(p.x + (lebar ? 5 : 0), 0, p.z + (lebar ? 2.5 : 6));
    animasiJalan(pemain, dt, 0);
  } else laju = kendali.perbarui(dt);
  teman.perbarui(dt, pemain, laju);
  chat.perbarui();
  waktu.ikuti(pemain.position);
  for (const av of pejalan) animasiJalan(av, dt, 1);
  // rumah terdekat -> kartu warga & tombol tata
  if (t - tPeta > 0.15) {
    tPeta = t;
    if (mode === "jalan") perbaruiTembus();
    let dekat = null, jd = 7;
    for (const [u, node] of Object.entries(kota.rumah)) {
      const p = node.position, r = node.parent.position;
      const d = Math.hypot(p.x + r.x - pemain.position.x, p.z + r.z - pemain.position.z);
      if (d < jd) { jd = d; dekat = u; }
    }
    ui.kartu(mode === "jalan" ? dekat : null);
    const tt = saya && tempatTinggal(saya);
    const diRumah = tt && Math.hypot(posisiDunia(tt.node).x - pemain.position.x, posisiDunia(tt.node).z - pemain.position.z) < (tt.jenis === "rumah" ? 8 : 18);
    $("#tombol-tata").hidden = !(diRumah && mode === "jalan");
    $("#tombol-tata").textContent = tt?.jenis === "unit" ? "🛋 Tata Unit" : "🎨 Tata Rumah";
    $("#tombol-masuk-rumah").hidden = !(diRumah && mode === "jalan" && tt.jenis === "rumah");
    const tr = saya && tempatTinggal(saya);
    ui.peta(pemain, kendali.yaw, { "penanda-rumah": tr ? posisiDunia(tr.node) : null, "penanda-tujuan": tujuan ? posisiDunia(tujuan) : null });
  }
  renderer.render(scene, camera);
});
