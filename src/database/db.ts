import * as SQLite from 'expo-sqlite';

export interface StokBarangItem {
  id: number;
  nama_barang: string;
  satuan: string;
  total_stock: number;
  dipakai_stock: number;
  available_stock: number;
  jumlah_event_aktif: number;
}

export interface DetailPemakaianEvent {
  id: number;
  nama_client: string;
  tanggal_event: string;
  jumlah_dipakai: number;
}

export interface StockUseHeader {
  id: number;
  tanggal_event: string;
  nama_client: string;
  status: 'aktif' | 'selesai';
  total_jenis_barang: number;
  total_qty_dipakai: number;
}

export interface StockUseItemDetail {
  id?: number;
  stock_use_id?: number;
  barang_id: number;
  nama_barang: string;
  satuan: string;
  jumlah_dipakai: number;
}

export type StatusPembayaranClient =
  | 'belum_bayar'
  | 'dp_1'
  | 'dp_2'
  | 'dp_3'
  | 'lunas';

export interface ClientEventItem {
  id: number;
  tanggal_event: string;
  nama_client: string;
  total_kontrak: number;
  dp1_tanggal: string;
  dp1_nominal: number;
  dp2_tanggal: string;
  dp2_nominal: number;
  dp3_tanggal: string;
  dp3_nominal: number;
  status_pembayaran: StatusPembayaranClient;
  total_dibayar: number;
  total_pengeluaran: number;
  total_gaji_event: number;
  total_bersih: number;
  jumlah_item_kebutuhan: number;
  jumlah_kru_gaji: number;
}

export interface KebutuhanEventItem {
  id: number;
  client_id: number;
  keterangan: string;
  qty: number;
  total_rp: number;
}

export interface CrewProfileItem {
  id: number;
  nama: string;
  posisi: string;
  gaji_paten: number;
  kas_bon: number;
  tanggal_bon: string;
  jumlah_event: number;
}

export interface GajiEventItem {
  id: number;
  client_id: number;
  crew_id?: number | null;
  tanggal: string;
  nama_client: string;
  nama_karyawan: string;
  gaji_paten: number;
  bon_pribadi: number;
  tanggal_bon: string;
  bonus_lembur: number;
  total_gaji: number;
}

export async function initDatabase(db: SQLite.SQLiteDatabase) {
  await db.execAsync(`PRAGMA journal_mode = WAL;`);
  await db.execAsync(`PRAGMA foreign_keys = ON;`);

  const versionRow = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version;'
  );
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion < 3) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS stok_barang (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nama_barang TEXT NOT NULL,
        satuan TEXT NOT NULL DEFAULT 'pcs',
        total_stock INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS stock_use (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tanggal_event TEXT NOT NULL,
        nama_client TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'aktif',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS stock_use_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stock_use_id INTEGER NOT NULL,
        barang_id INTEGER NOT NULL,
        jumlah_dipakai INTEGER NOT NULL DEFAULT 1,
        status_kembali INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (stock_use_id) REFERENCES stock_use (id) ON DELETE CASCADE,
        FOREIGN KEY (barang_id) REFERENCES stok_barang (id) ON DELETE RESTRICT
      );

      PRAGMA user_version = 3;
    `);
  }

  if (currentVersion < 4) {
    await db.execAsync(`
      DROP TABLE IF EXISTS kebutuhan_event;
      DROP TABLE IF EXISTS clients;

      CREATE TABLE clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tanggal_event TEXT NOT NULL,
        nama_client TEXT NOT NULL,
        total_kontrak REAL NOT NULL DEFAULT 0,
        dp1_tanggal TEXT DEFAULT '',
        dp1_nominal REAL NOT NULL DEFAULT 0,
        dp2_tanggal TEXT DEFAULT '',
        dp2_nominal REAL NOT NULL DEFAULT 0,
        dp3_tanggal TEXT DEFAULT '',
        dp3_nominal REAL NOT NULL DEFAULT 0,
        status_pembayaran TEXT NOT NULL DEFAULT 'belum_bayar',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE kebutuhan_event (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER NOT NULL,
        keterangan TEXT NOT NULL,
        qty INTEGER NOT NULL DEFAULT 1,
        total_rp REAL NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES clients (id) ON DELETE CASCADE
      );

      PRAGMA user_version = 4;
    `);
  }

  if (currentVersion < 5) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS gaji_event (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER NOT NULL,
        tanggal TEXT NOT NULL,
        nama_karyawan TEXT NOT NULL,
        gaji_paten REAL NOT NULL DEFAULT 0,
        bon_pribadi REAL NOT NULL DEFAULT 0,
        tanggal_bon TEXT DEFAULT '',
        bonus_lembur REAL NOT NULL DEFAULT 0,
        total_gaji REAL NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (client_id) REFERENCES clients (id) ON DELETE CASCADE
      );

      PRAGMA user_version = 5;
    `);
  }

  if (currentVersion < 6) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS crew (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nama TEXT NOT NULL,
        posisi TEXT DEFAULT '',
        gaji_paten REAL NOT NULL DEFAULT 0,
        kas_bon REAL NOT NULL DEFAULT 0,
        tanggal_bon TEXT DEFAULT '',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const cols = await db.getAllAsync<{ name: string }>(
      `PRAGMA table_info(gaji_event);`
    );
    const hasCrewId = cols.some((c) => c.name === 'crew_id');
    if (!hasCrewId) {
      await db.execAsync(`ALTER TABLE gaji_event ADD COLUMN crew_id INTEGER;`);
    }

    await db.execAsync(`PRAGMA user_version = 6;`);
  }
}