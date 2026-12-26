// Data kota dari Supabase (REST, hanya-baca) dengan cache di HP pemain supaya hemat kuota.
import { SUPABASE_URL, SUPABASE_KEY } from "./konfig.js";
import { klien } from "./akun.js";

const H = { apikey: SUPABASE_KEY };
const CACHE = "jakardah_cache_v3";   // v3: warga > 1000 (paging)
const UMUR_CACHE = 10 * 60 * 1000;    // 10 menit

// Supabase membatasi 1000 baris per permintaan (warga sudah > 1000 sejak 2026-12-26): ambil per halaman.
const HALAMAN = 1000;
async function ambil(tabel, query) {
  const semua = [];
  for (let dari = 0; ; dari += HALAMAN) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${tabel}?${query}`,
      { headers: { ...H, "Range-Unit": "items", Range: `${dari}-${dari + HALAMAN - 1}` } });
    if (!r.ok) throw new Error(`${tabel}: ${r.status}`);
    const baris = await r.json();
    semua.push(...baris);
    if (baris.length < HALAMAN) return semua;
  }
}

// Tata rumah selalu diambil segar (tidak di-cache), lalu diperbarui langsung lewat Supabase Realtime.
export async function muatRumah() {
  try {
    const rumah = await ambil("rumah_warga", "select=username,tata_rumah");
    return Object.fromEntries(rumah.map(r => [r.username, r.tata_rumah]));
  } catch { return {}; }
}

export async function dengarRumah(saatBerubah) {
  const sb = await klien();
  sb.channel("rumah_warga")
    .on("postgres_changes", { event: "*", schema: "public", table: "rumah_warga" },
        p => p.new?.username && saatBerubah(p.new.username, p.new.tata_rumah))
    .subscribe();
  return sb;
}

export async function muatDataKota(segar = false) {
  if (!segar) try {
    const c = JSON.parse(localStorage.getItem(CACHE) || "null");
    if (c && Date.now() - c.waktu < UMUR_CACHE) {
      // Cheap freshness check (one tiny row): a new video push changes kas.diperbarui, so the cache is dropped at once.
      const k = await ambil("kas", "select=diperbarui").catch(() => null);
      if (!k || k[0]?.diperbarui === c.data.kas?.diperbarui) return c.data;
    }
  } catch { /* cache rusak: ambil ulang */ }
  try {
    const [warga, kas, petak] = await Promise.all([
      ambil("warga", "select=username,nama,peran,lokasi,hunian,objek,tanggal,video&order=username"),
      ambil("kas", "select=saldo,diperbarui"),
      ambil("petak", "select=nama,x,y,w,h"),
    ]);
    const data = {
      warga: Object.fromEntries(warga.map(w => [w.username, w])),
      kas: kas[0] || { saldo: 0 },
      petak: Object.fromEntries(petak.map(p => [p.nama, p])),
    };
    localStorage.setItem(CACHE, JSON.stringify({ waktu: Date.now(), data }));
    return data;
  } catch (e) {
    console.warn("Supabase tidak terjangkau, pakai cache lama:", e);
    const c = JSON.parse(localStorage.getItem(CACHE) || "null");
    return c ? c.data : { warga: {}, kas: { saldo: 0 }, petak: {} };
  }
}
