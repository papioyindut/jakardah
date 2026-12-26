// Akun warga: login, verifikasi komentar IG, saldo Receh, simpan desain rumah.
// Satu klien Supabase untuk seluruh game (dipakai juga oleh Realtime di data.js).
// Sesi login disimpan di perangkat pemain (localStorage), jadi warga tidak perlu login ulang tiap buka.
import { SUPABASE_URL, SUPABASE_KEY } from "./konfig.js";

let _klien = null;
export async function klien() {
  if (!_klien) {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.49.1");
    _klien = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "jakardah_sesi" },
    });
  }
  return _klien;
}

// email internal (tidak pernah dikirimi email); harus sama dengan edge function atur-password
export const emailWarga = u => `${u}@warga.jakardah.invalid`;
export const rapikan = u => String(u || "").trim().replace(/^@+/, "").toLowerCase();

// pesan galat dari database -> kalimat untuk warga
export function pesan(e) {
  const m = String(e?.message || e || "");
  const peta = {
    "belum terdaftar sebagai warga": "Username ini belum jadi warga Jakardah.",
    "username IG tidak valid": "Username Instagram tidak valid.",
    "daftar tunggu sedang penuh, coba besok": "Daftar tunggu sedang penuh, coba lagi besok ya.",
    "sudah punya akun": "Username ini sudah punya akun. Silakan masuk dengan password.",
    "belum punya akun": "Username ini belum punya akun. Pilih \"Daftar\" dulu.",
    "username tidak valid": "Username IG tidak valid.",
    "terlalu banyak permintaan": "Terlalu banyak permintaan kode hari ini. Coba lagi besok.",
    "Invalid login credentials": "Username atau password salah.",
    "khusus wali kota": "Fitur ini khusus Wali Kota.",
    "warga ini belum daftar di game": "Warga ini belum daftar di game, jadi belum punya dompet.",
  };
  for (const [k, v] of Object.entries(peta)) if (m.includes(k)) return v;
  return m || "Terjadi kesalahan, coba lagi.";
}
const gagal = e => { throw new Error(pesan(e)); };

export async function sesi() {
  const sb = await klien();
  const { data } = await sb.auth.getSession();
  if (!data.session) return null;
  // cek ke server: akun bisa sudah dihapus, dan username bisa sudah diganti (ganti_username.py)
  const { data: baris, error } = await sb.from("akun").select("username").limit(1);
  if (error?.status === 401 || error?.code === "PGRST301" || (!error && !baris?.length)) {
    await sb.auth.signOut({ scope: "local" });
    return null;
  }
  return baris?.[0]?.username || data.session.user.user_metadata?.username || null;
}

export async function masuk(username, password) {
  const sb = await klien();
  const { data, error } = await sb.auth.signInWithPassword({ email: emailWarga(rapikan(username)), password });
  if (error) gagal(error);
  return data.user.user_metadata?.username || rapikan(username);
}

export async function keluar() {
  const sb = await klien();
  await sb.auth.signOut();
}

export async function mintaKode(username, tujuan = "daftar") {
  const sb = await klien();
  const { data, error } = await sb.rpc("minta_kode", { p_username: rapikan(username), p_tujuan: tujuan });
  if (error) gagal(error);
  return data[0];                       // { tiket, kode, kadaluarsa }
}

export async function statusKode(tiket) {
  const sb = await klien();
  const { data, error } = await sb.rpc("status_kode", { p_tiket: tiket });
  if (error) gagal(error);
  return data[0] || null;               // { username, terverifikasi, kadaluarsa, dipakai }
}

export async function aturPassword(tiket, password) {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/atur-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
    body: JSON.stringify({ tiket, password }),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) gagal(d.pesan || `HTTP ${r.status}`);
  return d;                             // { username, email, tujuan }
}

// panggil cb() kalau warga keluar (juga dari tab/jendela lain di perangkat yang sama)
export async function saatKeluar(cb) {
  const sb = await klien();
  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") cb(); });
}

// username IG yang belum punya rumah masuk daftar tunggu calon warga (dibaca Pak Parjo saat membuat video)
export async function daftarCalon(username) {
  const sb = await klien();
  const { data, error } = await sb.rpc("daftar_calon", { p_username: rapikan(username) });
  if (error) gagal(error);
  return data;                          // "tercatat" | "sudah_warga"
}

export async function klaimGaji() {
  const sb = await klien();
  const { data, error } = await sb.rpc("klaim_gaji");
  if (error) gagal(error);
  return data[0];                       // { saldo, dibayar, hari }
}

export async function simpanDesain(username, desain) {
  const sb = await klien();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new Error("Sesi login berakhir. Masuk lagi untuk menyimpan.");
  const { error } = await sb.from("rumah_warga")
    .upsert({ username, tata_rumah: desain, diubah: new Date().toISOString() }, { onConflict: "username" });
  if (error) gagal(error);
}

// ---- Interior rumah (tabel rumah_dalam): hanya pemilik yang bisa membaca dan menyimpan (RLS).
// Diambil sekali saat masuk rumah, tidak ikut muat kota dan tidak ikut Realtime (hemat database).
export async function muatDalam(username) {
  const sb = await klien();
  const { data, error } = await sb.from("rumah_dalam").select("data").eq("username", username).maybeSingle();
  if (error) gagal(error);
  return data?.data || null;
}
// barang toko milik warga yang login: { kode: jumlah } (RLS: hanya milik sendiri)
export async function milikSaya() {
  const sb = await klien();
  const { data, error } = await sb.from("milik").select("kode,jumlah");
  if (error) return {};
  return Object.fromEntries((data || []).map(m => [m.kode, m.jumlah]));
}
export async function simpanDalam(username, isi) {
  const sb = await klien();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new Error("Sesi login berakhir. Masuk lagi untuk menyimpan.");
  const { error } = await sb.from("rumah_dalam").upsert({ username, data: isi }, { onConflict: "username" });
  if (error) gagal(error);
}

// ---- Wali Kota (Pak Parjo = @virtualworld.id): beri Receh + pengumuman. Hak dicek ulang di server.
export async function sayaWali() {
  const sb = await klien();
  const { data, error } = await sb.rpc("saya_wali");
  return !error && data === true;
}

export async function beriReceh(username, jumlah, alasan) {
  const sb = await klien();
  const { data, error } = await sb.rpc("beri_receh", { p_username: rapikan(username), p_jumlah: jumlah, p_alasan: alasan || null });
  if (error) gagal(error);
  return data[0];                       // { username, saldo }
}

export async function umumkan(teks) {
  const sb = await klien();
  const { error } = await sb.rpc("umumkan", { p_teks: teks });
  if (error) gagal(error);
}

// pengumuman terbaru (24 jam) + pengumuman baru secara langsung untuk semua pemain, termasuk tamu
export async function dengarPengumuman(cb) {
  const sb = await klien();
  const sejak = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data } = await sb.from("pengumuman").select("id,teks,oleh,dibuat").gt("dibuat", sejak).order("id", { ascending: false }).limit(1);
  if (data?.[0]) cb(data[0], false);
  sb.channel("pengumuman")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "pengumuman" }, p => cb(p.new, true))
    .subscribe();
}
