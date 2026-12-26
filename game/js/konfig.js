// Konfigurasi publik game Jakardah. Kunci "publishable" Supabase memang untuk browser:
// akses dibatasi Row Level Security (data kota hanya-baca, rumah hanya bisa diubah pemiliknya).
export const SUPABASE_URL = "https://kfxeybppfjjnuynlwnbx.supabase.co";
export const SUPABASE_KEY = "sb_publishable_Yt-t1ng7s17jEjiB3SfZ5A_LNYztoMQ";
// 2026-12-26: denah publik = seluruh kota (Pusat + kota baru), batas sama dengan RENCANA_BATAS
export const DENAH_PNG = "https://papioyindut.github.io/jakardah/denah.jpg";
// peta rencana perluasan (render atas PY/perluasan_kota.py): batas dunia Blender x -360..390, y -290..390 meter
export const RENCANA_JPG = "https://papioyindut.github.io/jakardah/rencana.jpg";
export const RENCANA_BATAS = { x0: -360, x1: 390, y0: -290, y1: 390 };
export const UKURAN_PETAK = 60;          // meter, satu tanah
export const IG = "virtualworld.id";
