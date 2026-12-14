import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { Ionicons } from "@expo/vector-icons";
import { DetailPemakaianEvent, StokBarangItem } from "../database/db";

export default function StockBarangScreen() {
  const db = useSQLiteContext();

  const [daftarStok, setDaftarStok] = useState<StokBarangItem[]>([]);
  const [kataKunci, setKataKunci] = useState("");

  // State Modal Tambah / Edit Barang
  const [modalFormVisible, setModalFormVisible] = useState(false);
  const [editItem, setEditItem] = useState<StokBarangItem | null>(null);
  const [namaBarang, setNamaBarang] = useState("");
  const [totalStockInput, setTotalStockInput] = useState("");
  const [satuanInput, setSatuanInput] = useState("pcs");

  // State Modal Detail Pemakaian Event
  const [modalDetailVisible, setModalDetailVisible] = useState(false);
  const [selectedBarang, setSelectedBarang] = useState<StokBarangItem | null>(
    null
  );
  const [detailEventList, setDetailEventList] = useState<
    DetailPemakaianEvent[]
  >([]);

  const muatDataStok = useCallback(async () => {
    const rows = await db.getAllAsync<{
      id: number;
      nama_barang: string;
      satuan: string;
      total_stock: number;
      dipakai_stock: number;
      jumlah_event_aktif: number;
    }>(`
      SELECT 
        s.id,
        s.nama_barang,
        s.satuan,
        s.total_stock,
        COALESCE(SUM(CASE WHEN i.status_kembali = 0 THEN i.jumlah_dipakai ELSE 0 END), 0) AS dipakai_stock,
        COUNT(CASE WHEN i.status_kembali = 0 THEN 1 END) AS jumlah_event_aktif
      FROM stok_barang s
      LEFT JOIN stock_use_items i ON s.id = i.barang_id
      GROUP BY s.id
      ORDER BY s.nama_barang ASC
    `);

    const formatted: StokBarangItem[] = rows.map((row) => ({
      ...row,
      available_stock: row.total_stock - row.dipakai_stock,
    }));

    setDaftarStok(formatted);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      muatDataStok();
    }, [muatDataStok])
  );

  const dataTersaring = useMemo(() => {
    if (!kataKunci.trim()) return daftarStok;
    const query = kataKunci.toLowerCase();
    return daftarStok.filter((item) =>
      item.nama_barang.toLowerCase().includes(query)
    );
  }, [daftarStok, kataKunci]);

  const ringkasan = useMemo(() => {
    return daftarStok.reduce(
      (acc, item) => {
        acc.jenis += 1;
        acc.total += item.total_stock;
        acc.available += Math.max(0, item.available_stock);
        return acc;
      },
      { jenis: 0, total: 0, available: 0 }
    );
  }, [daftarStok]);

  const bukaModalTambah = () => {
    setEditItem(null);
    setNamaBarang("");
    setTotalStockInput("");
    setSatuanInput("pcs");
    setModalFormVisible(true);
  };

  const bukaModalEdit = (item: StokBarangItem) => {
    setEditItem(item);
    setNamaBarang(item.nama_barang);
    setTotalStockInput(String(item.total_stock));
    setSatuanInput(item.satuan);
    setModalFormVisible(true);
  };

  const simpanBarang = async () => {
    const namaBersih = namaBarang.trim();
    const angkaStok = parseInt(totalStockInput, 10);
    const satuanBersih = satuanInput.trim() || "pcs";

    if (!namaBersih) {
      Alert.alert("Validasi", "Nama barang wajib diisi.");
      return;
    }
    if (isNaN(angkaStok) || angkaStok < 0) {
      Alert.alert("Validasi", "Total stock harus berupa angka 0 atau lebih.");
      return;
    }

    if (editItem) {
      if (angkaStok < editItem.dipakai_stock) {
        Alert.alert(
          "Stok Tidak Valid",
          `Barang ini sedang dipakai sebanyak ${editItem.dipakai_stock} ${editItem.satuan} di event aktif. Total stock tidak boleh lebih kecil dari jumlah yang sedang dipakai.`
        );
        return;
      }
      await db.runAsync(
        "UPDATE stok_barang SET nama_barang = ?, total_stock = ?, satuan = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [namaBersih, angkaStok, satuanBersih, editItem.id]
      );
    } else {
      await db.runAsync(
        "INSERT INTO stok_barang (nama_barang, total_stock, satuan) VALUES (?, ?, ?)",
        [namaBersih, angkaStok, satuanBersih]
      );
    }

    setModalFormVisible(false);
    await muatDataStok();
  };

  const ubahStokCepat = async (item: StokBarangItem, delta: number) => {
    const stokBaru = item.total_stock + delta;
    if (stokBaru < item.dipakai_stock) {
      Alert.alert(
        "Batas Minimum",
        `Sebanyak ${item.dipakai_stock} ${item.satuan} sedang digunakan di event aktif.`
      );
      return;
    }
    await db.runAsync(
      "UPDATE stok_barang SET total_stock = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [stokBaru, item.id]
    );
    await muatDataStok();
  };

  const hapusBarang = (item: StokBarangItem) => {
    if (item.dipakai_stock > 0) {
      Alert.alert(
        "Tidak Dapat Dihapus",
        "Barang ini masih terdaftar dalam Stock Use event yang aktif."
      );
      return;
    }

    Alert.alert(
      "Hapus Barang",
      `Yakin ingin menghapus "${item.nama_barang}" dari daftar stok?`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            await db.runAsync("DELETE FROM stok_barang WHERE id = ?", [
              item.id,
            ]);
            setModalFormVisible(false);
            await muatDataStok();
          },
        },
      ]
    );
  };

  const bukaDetailPemakaian = async (item: StokBarangItem) => {
    setSelectedBarang(item);
    const details = await db.getAllAsync<DetailPemakaianEvent>(
      `
      SELECT 
        i.id,
        u.nama_client,
        u.tanggal_event,
        i.jumlah_dipakai
      FROM stock_use_items i
      INNER JOIN stock_use u ON i.stock_use_id = u.id
      WHERE i.barang_id = ? AND i.status_kembali = 0
      ORDER BY u.tanggal_event ASC
      `,
      [item.id]
    );
    setDetailEventList(details);
    setModalDetailVisible(true);
  };

  const renderBarisTabel = ({ item }: { item: StokBarangItem }) => {
    const isAvailable = item.available_stock > 0;

    return (
      <View className="flex-row items-center py-3.5 px-5 border-b border-slate-100 bg-white">
        {/* Kolom 1: Nama Barang */}
        <TouchableOpacity
          className="flex-[2.3] pr-3 justify-center"
          onPress={() => bukaModalEdit(item)}
        >
          <Text className="text-base font-semibold text-slate-900">
            {item.nama_barang}
          </Text>
          <Text className="text-xs text-slate-400 mt-0.5">
            Satuan: {item.satuan} • Ketuk untuk edit
          </Text>
        </TouchableOpacity>

        {/* Kolom 2: Total Stock */}
        <View className="flex-[1.3] items-center">
          <View className="flex-row items-center bg-slate-50 rounded-lg border border-slate-200 p-1">
            <TouchableOpacity
              className="w-7 h-7 rounded-md bg-white items-center justify-center border border-slate-200"
              onPress={() => ubahStokCepat(item, -1)}
            >
              <Ionicons name="remove" size={16} color="#0F172A" />
            </TouchableOpacity>
            <Text className="min-w-[44px] text-center text-[15px] font-bold text-slate-900">
              {item.total_stock}
            </Text>
            <TouchableOpacity
              className="w-7 h-7 rounded-md bg-white items-center justify-center border border-slate-200"
              onPress={() => ubahStokCepat(item, 1)}
            >
              <Ionicons name="add" size={16} color="#0F172A" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Kolom 3: Available Stock */}
        <View className="flex-[1.3] items-center">
          <Text
            className={`text-base font-bold ${
              isAvailable ? "text-slate-900" : "text-red-600"
            }`}
          >
            {item.available_stock} {item.satuan}
          </Text>
          {item.dipakai_stock > 0 && (
            <Text className="text-[11px] text-amber-600 mt-0.5 font-medium">
              {item.dipakai_stock} dipakai
            </Text>
          )}
        </View>

        {/* Kolom 4: Keterangan (Available / Out of Stock) */}
        <View className="flex-[1.3] items-center">
          <View
            className={`flex-row items-center px-3 py-1.5 rounded-full gap-1.5 ${
              isAvailable ? "bg-green-100" : "bg-red-100"
            }`}
          >
            <View
              className={`w-2 h-2 rounded-full ${
                isAvailable ? "bg-green-600" : "bg-red-600"
              }`}
            />
            <Text
              className={`text-xs font-bold ${
                isAvailable ? "text-green-700" : "text-red-700"
              }`}
            >
              {isAvailable ? "Available" : "Out of Stock"}
            </Text>
          </View>
        </View>

        {/* Kolom 5: Detail */}
        <View className="flex-[1.4] items-center">
          <TouchableOpacity
            className={`flex-row items-center px-3 py-2 rounded-lg gap-1.5 ${
              item.jumlah_event_aktif > 0
                ? "bg-blue-50 border border-blue-200"
                : "bg-slate-100"
            }`}
            onPress={() => bukaDetailPemakaian(item)}
          >
            <Ionicons
              name="information-circle-outline"
              size={17}
              color={item.jumlah_event_aktif > 0 ? "#2563EB" : "#475569"}
            />
            <Text
              className={`text-[13px] font-semibold ${
                item.jumlah_event_aktif > 0
                  ? "text-blue-600"
                  : "text-slate-600"
              }`}
            >
              {item.jumlah_event_aktif > 0
                ? `Detail (${item.jumlah_event_aktif} Event)`
                : "Detail"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View className="flex-1 bg-slate-100 px-6 pt-5 pb-5">
      {/* Top Header Bar */}
      <View className="flex-row justify-between items-center mb-4 flex-wrap gap-3">
        <View>
          <Text className="text-2xl font-bold text-slate-900 tracking-tight">
            Stock Barang
          </Text>
          <Text className="text-sm text-slate-500 mt-0.5">
            Manajemen ketersediaan inventaris gudang & alokasi event
          </Text>
        </View>

        <View className="flex-row items-center gap-3">
          <View className="flex-row items-center bg-white rounded-xl px-3 h-11 w-60 border border-slate-200 gap-2">
            <Ionicons name="search" size={18} color="#64748B" />
            <TextInput
              className="flex-1 text-[15px] text-slate-900"
              placeholder="Cari nama barang..."
              placeholderTextColor="#94A3B8"
              value={kataKunci}
              onChangeText={setKataKunci}
            />
            {kataKunci.length > 0 && (
              <TouchableOpacity onPress={() => setKataKunci("")}>
                <Ionicons name="close-circle" size={18} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            className="flex-row items-center bg-blue-600 px-4 h-11 rounded-xl gap-1.5"
            onPress={bukaModalTambah}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
            <Text className="text-white font-semibold text-[15px]">
              Tambah Barang
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* KPI Ringkasan */}
      <View className="flex-row gap-3.5 mb-4">
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Jenis Barang
          </Text>
          <Text className="text-2xl font-bold text-slate-900">
            {ringkasan.jenis}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Stock Gudang
          </Text>
          <Text className="text-2xl font-bold text-slate-900">
            {ringkasan.total}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Available Stock
          </Text>
          <Text className="text-2xl font-bold text-green-600">
            {ringkasan.available}
          </Text>
        </View>
      </View>

      {/* Container Tabel */}
      <View className="flex-1 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <View className="flex-row items-center bg-slate-50 py-3.5 px-5 border-b border-slate-200">
          <Text className="flex-[2.3] pr-3 text-xs font-bold text-slate-500 tracking-wider">
            NAMA BARANG
          </Text>
          <Text className="flex-[1.3] text-center text-xs font-bold text-slate-500 tracking-wider">
            TOTAL STOCK
          </Text>
          <Text className="flex-[1.3] text-center text-xs font-bold text-slate-500 tracking-wider">
            AVAILABLE STOCK
          </Text>
          <Text className="flex-[1.3] text-center text-xs font-bold text-slate-500 tracking-wider">
            KETERANGAN
          </Text>
          <Text className="flex-[1.4] text-center text-xs font-bold text-slate-500 tracking-wider">
            DETAIL
          </Text>
        </View>

        <FlatList
          data={dataTersaring}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderBarisTabel}
          contentContainerStyle={{ flexGrow: 1 }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16 px-6">
              <Ionicons name="cube-outline" size={44} color="#94A3B8" />
              <Text className="text-lg font-semibold text-slate-700 mt-3">
                Belum Ada Data Barang
              </Text>
              <Text className="text-sm text-slate-500 text-center mt-1">
                Tekan tombol &quot;Tambah Barang&quot; di pojok kanan atas untuk
                mulai mencatat stok.
              </Text>
            </View>
          }
        />
      </View>

      {/* MODAL 1: Tambah / Edit Barang */}
      <Modal
        visible={modalFormVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalFormVisible(false)}
      >
        <Pressable
          className="flex-1 bg-slate-900/45 justify-center items-center p-6"
          onPress={() => setModalFormVisible(false)}
        >
          <Pressable
            className="w-[480px] max-w-full bg-white rounded-2xl p-6 shadow-xl"
            onPress={() => {}}
          >
            <View className="flex-row justify-between items-start mb-4">
              <Text className="text-xl font-bold text-slate-900">
                {editItem ? "Edit Data Barang" : "Tambah Barang Baru"}
              </Text>
              <TouchableOpacity onPress={() => setModalFormVisible(false)}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
              Nama Barang
            </Text>
            <TextInput
              className="border border-slate-300 rounded-xl px-3.5 py-3 text-[15px] text-slate-900 mb-3.5 bg-slate-50"
              placeholder="Contoh: Kursi Futura, Kabel Roll 20m"
              value={namaBarang}
              onChangeText={setNamaBarang}
            />

            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                  Total Stock
                </Text>
                <TextInput
                  className="border border-slate-300 rounded-xl px-3.5 py-3 text-[15px] text-slate-900 mb-3.5 bg-slate-50"
                  placeholder="0"
                  keyboardType="numeric"
                  value={totalStockInput}
                  onChangeText={setTotalStockInput}
                />
              </View>
              <View className="flex-1">
                <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                  Satuan
                </Text>
                <TextInput
                  className="border border-slate-300 rounded-xl px-3.5 py-3 text-[15px] text-slate-900 mb-3.5 bg-slate-50"
                  placeholder="pcs / unit / set"
                  value={satuanInput}
                  onChangeText={setSatuanInput}
                />
              </View>
            </View>

            <View className="flex-row justify-between items-center mt-2">
              {editItem ? (
                <TouchableOpacity
                  className="flex-row items-center px-3 h-11 rounded-xl bg-red-50 gap-1.5"
                  onPress={() => hapusBarang(editItem)}
                >
                  <Ionicons name="trash-outline" size={18} color="#DC2626" />
                  <Text className="text-red-600 font-semibold text-sm">
                    Hapus
                  </Text>
                </TouchableOpacity>
              ) : (
                <View />
              )}

              <View className="flex-row gap-2.5">
                <TouchableOpacity
                  className="px-4 h-11 rounded-xl justify-center bg-slate-100"
                  onPress={() => setModalFormVisible(false)}
                >
                  <Text className="text-[15px] font-semibold text-slate-600">
                    Batal
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  className="px-5 h-11 rounded-xl justify-center bg-blue-600"
                  onPress={simpanBarang}
                >
                  <Text className="text-[15px] font-semibold text-white">
                    Simpan
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* MODAL 2: Detail Pemakaian Barang di Event */}
      <Modal
        visible={modalDetailVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalDetailVisible(false)}
      >
        <Pressable
          className="flex-1 bg-slate-900/45 justify-center items-center p-6"
          onPress={() => setModalDetailVisible(false)}
        >
          <Pressable
            className="w-[560px] max-w-full bg-white rounded-2xl p-6 shadow-xl"
            onPress={() => {}}
          >
            <View className="flex-row justify-between items-start mb-4">
              <View>
                <Text className="text-xl font-bold text-slate-900">
                  Detail Pemakaian Barang
                </Text>
                <Text className="text-[15px] text-blue-600 font-semibold mt-0.5">
                  {selectedBarang?.nama_barang}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setModalDetailVisible(false)}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            {selectedBarang && (
              <View className="flex-row bg-slate-50 rounded-xl p-3.5 border border-slate-200 mb-4">
                <View className="flex-1 items-center">
                  <Text className="text-xs text-slate-500 mb-1">
                    Total Stock
                  </Text>
                  <Text className="text-[15px] font-bold text-slate-900">
                    {selectedBarang.total_stock} {selectedBarang.satuan}
                  </Text>
                </View>
                <View className="flex-1 items-center">
                  <Text className="text-xs text-slate-500 mb-1">
                    Sedang Dipakai
                  </Text>
                  <Text className="text-[15px] font-bold text-amber-600">
                    {selectedBarang.dipakai_stock} {selectedBarang.satuan}
                  </Text>
                </View>
                <View className="flex-1 items-center">
                  <Text className="text-xs text-slate-500 mb-1">
                    Available Stock
                  </Text>
                  <Text
                    className={`text-[15px] font-bold ${
                      selectedBarang.available_stock > 0
                        ? "text-green-600"
                        : "text-red-600"
                    }`}
                  >
                    {selectedBarang.available_stock} {selectedBarang.satuan}
                  </Text>
                </View>
                <View className="flex-1 items-center">
                  <Text className="text-xs text-slate-500 mb-1">Status</Text>
                  <Text
                    className={`text-[15px] font-bold ${
                      selectedBarang.available_stock > 0
                        ? "text-green-600"
                        : "text-red-600"
                    }`}
                  >
                    {selectedBarang.available_stock > 0
                      ? "Available"
                      : "Out of Stock"}
                  </Text>
                </View>
              </View>
            )}

            <Text className="text-sm font-bold text-slate-700 mb-2.5">
              Daftar Client / Event yang Menggunakan Barang Ini
            </Text>

            {detailEventList.length > 0 ? (
              <View className="border border-slate-200 rounded-xl overflow-hidden mb-4">
                <View className="flex-row bg-slate-50 py-2.5 px-3.5 border-b border-slate-200">
                  <Text className="flex-[2] text-xs font-bold text-slate-500">
                    Nama Client
                  </Text>
                  <Text className="flex-[1.3] text-xs font-bold text-slate-500">
                    Tanggal Event
                  </Text>
                  <Text className="flex-1 text-right text-xs font-bold text-slate-500">
                    Dipakai
                  </Text>
                </View>
                {detailEventList.map((ev) => (
                  <View
                    key={ev.id}
                    className="flex-row py-3 px-3.5 border-b border-slate-100"
                  >
                    <Text className="flex-[2] text-sm font-semibold text-slate-900">
                      {ev.nama_client}
                    </Text>
                    <Text className="flex-[1.3] text-sm text-slate-600">
                      {ev.tanggal_event}
                    </Text>
                    <Text className="flex-1 text-right text-sm font-bold text-blue-600">
                      {ev.jumlah_dipakai} {selectedBarang?.satuan}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <View className="flex-row items-center bg-green-50 p-3.5 rounded-xl gap-2.5 mb-4">
                <Ionicons
                  name="checkmark-circle-outline"
                  size={28}
                  color="#16A34A"
                />
                <Text className="flex-1 text-[13px] text-green-800 leading-5">
                  Seluruh stok berada di gudang. Barang ini belum dipakai pada
                  event mana pun.
                </Text>
              </View>
            )}

            <View className="flex-row justify-end mt-2">
              <TouchableOpacity
                className="px-5 h-11 rounded-xl justify-center bg-blue-600"
                onPress={() => setModalDetailVisible(false)}
              >
                <Text className="text-[15px] font-semibold text-white">
                  Tutup
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}