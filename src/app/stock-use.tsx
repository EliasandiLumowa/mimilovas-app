import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { Ionicons } from "@expo/vector-icons";
import {
  StockUseHeader,
  StockUseItemDetail,
  StokBarangItem,
} from "../database/db";
import DateInputPicker from "../components/DataInputPicker";

interface ClientOption {
  id: number;
  tanggal_event: string;
  nama_client: string;
  status_pembayaran: string;
}

const BADGE_STATUS_CLIENT: Record<
  string,
  { label: string; bg: string; fg: string }
> = {
  belum_bayar: { label: "Belum Bayar", bg: "#FEE2E2", fg: "#B91C1C" },
  dp_1: { label: "DP 1", bg: "#FEF3C7", fg: "#B45309" },
  dp_2: { label: "DP 2", bg: "#E0F2FE", fg: "#0369A1" },
  dp_3: { label: "DP 3", bg: "#EDE9FE", fg: "#6D28D9" },
  lunas: { label: "Lunas", bg: "#DCFCE7", fg: "#15803D" },
};

export default function StockUseScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isCompact = width < 768;

  const [daftarStockUse, setDaftarStockUse] = useState<StockUseHeader[]>([]);
  const [daftarBarangGudang, setDaftarBarangGudang] = useState<
    StokBarangItem[]
  >([]);
  const [daftarClient, setDaftarClient] = useState<ClientOption[]>([]);

  const [kataKunci, setKataKunci] = useState("");
  const [filterStatus, setFilterStatus] = useState<
    "semua" | "aktif" | "selesai"
  >("semua");

  // State Modal Tambah & Edit Stock Use
  const [modalFormVisible, setModalFormVisible] = useState(false);
  const [editingStockUse, setEditingStockUse] =
    useState<StockUseHeader | null>(null);
  const [originalQtyMap, setOriginalQtyMap] = useState<Record<number, number>>(
    {}
  );

  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [tanggalEvent, setTanggalEvent] = useState("");
  const [namaClient, setNamaClient] = useState("");
  const [selectedBarangId, setSelectedBarangId] = useState<number | null>(null);
  const [qtyInput, setQtyInput] = useState("1");
  const [keranjangItem, setKeranjangItem] = useState<StockUseItemDetail[]>([]);

  // State Dropdown Pencarian Client Inline
  const [dropdownClientTerbuka, setDropdownClientTerbuka] = useState(false);
  const [cariClientDropdown, setCariClientDropdown] = useState("");

  // State Dropdown Pencarian Barang Inline
  const [dropdownTerbuka, setDropdownTerbuka] = useState(false);
  const [cariBarangDropdown, setCariBarangDropdown] = useState("");

  // State Modal Detail Stock Use
  const [modalDetailVisible, setModalDetailVisible] = useState(false);
  const [selectedEventDetail, setSelectedEventDetail] =
    useState<StockUseHeader | null>(null);
  const [detailBarangEvent, setDetailBarangEvent] = useState<
    StockUseItemDetail[]
  >([]);

  const muatSemuaData = useCallback(async () => {
    const eventsRows = await db.getAllAsync<StockUseHeader>(`
      SELECT 
        u.id,
        u.tanggal_event,
        u.nama_client,
        u.status,
        COUNT(i.id) AS total_jenis_barang,
        COALESCE(SUM(i.jumlah_dipakai), 0) AS total_qty_dipakai
      FROM stock_use u
      LEFT JOIN stock_use_items i ON u.id = i.stock_use_id
      GROUP BY u.id
      ORDER BY u.id DESC
    `);
    setDaftarStockUse(eventsRows);

    const barangRows = await db.getAllAsync<{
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

    setDaftarBarangGudang(
      barangRows.map((r) => ({
        ...r,
        available_stock: r.total_stock - r.dipakai_stock,
      }))
    );

    const clientRows = await db.getAllAsync<ClientOption>(`
      SELECT id, tanggal_event, nama_client, status_pembayaran
      FROM clients
      ORDER BY id DESC
    `);
    setDaftarClient(clientRows);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      muatSemuaData();
    }, [muatSemuaData])
  );

  const dataTersaring = useMemo(() => {
    return daftarStockUse.filter((item) => {
      const cocokStatus =
        filterStatus === "semua" ? true : item.status === filterStatus;
      const q = kataKunci.trim().toLowerCase();
      const cocokQuery =
        !q ||
        item.nama_client.toLowerCase().includes(q) ||
        item.tanggal_event.toLowerCase().includes(q);
      return cocokStatus && cocokQuery;
    });
  }, [daftarStockUse, filterStatus, kataKunci]);

  const ringkasan = useMemo(() => {
    return daftarStockUse.reduce(
      (acc, item) => {
        if (item.status === "aktif") {
          acc.aktif += 1;
          acc.unitKeluar += item.total_qty_dipakai;
        } else {
          acc.selesai += 1;
        }
        return acc;
      },
      { aktif: 0, selesai: 0, unitKeluar: 0 }
    );
  }, [daftarStockUse]);

  const getTanggalHariIni = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const bukaModalTambah = () => {
    setEditingStockUse(null);
    setOriginalQtyMap({});
    setSelectedClientId(null);
    setTanggalEvent(getTanggalHariIni());
    setNamaClient("");
    setSelectedBarangId(null);
    setQtyInput("1");
    setKeranjangItem([]);
    setDropdownClientTerbuka(false);
    setCariClientDropdown("");
    setDropdownTerbuka(false);
    setCariBarangDropdown("");
    setModalFormVisible(true);
  };

  const bukaModalEdit = async (header: StockUseHeader) => {
    const existingItems = await db.getAllAsync<StockUseItemDetail>(
      `
      SELECT 
        i.id,
        i.stock_use_id,
        i.barang_id,
        s.nama_barang,
        s.satuan,
        i.jumlah_dipakai
      FROM stock_use_items i
      INNER JOIN stok_barang s ON i.barang_id = s.id
      WHERE i.stock_use_id = ?
      ORDER BY s.nama_barang ASC
      `,
      [header.id]
    );

    const qtyMap: Record<number, number> = {};
    if (header.status === "aktif") {
      for (const item of existingItems) {
        qtyMap[item.barang_id] = item.jumlah_dipakai;
      }
    }

    const matchedClient =
      daftarClient.find(
        (c) =>
          c.nama_client === header.nama_client &&
          c.tanggal_event === header.tanggal_event
      ) ??
      daftarClient.find((c) => c.nama_client === header.nama_client) ??
      null;

    setEditingStockUse(header);
    setOriginalQtyMap(qtyMap);
    setSelectedClientId(matchedClient ? matchedClient.id : null);
    setTanggalEvent(header.tanggal_event);
    setNamaClient(header.nama_client);
    setKeranjangItem(existingItems);
    setSelectedBarangId(null);
    setQtyInput("1");
    setDropdownClientTerbuka(false);
    setCariClientDropdown("");
    setDropdownTerbuka(false);
    setCariBarangDropdown("");
    setModalDetailVisible(false);
    setModalFormVisible(true);
  };

  const daftarClientDropdown = useMemo(() => {
    const q = cariClientDropdown.trim().toLowerCase();
    if (!q) return daftarClient;
    return daftarClient.filter(
      (c) =>
        c.nama_client.toLowerCase().includes(q) ||
        c.tanggal_event.toLowerCase().includes(q)
    );
  }, [daftarClient, cariClientDropdown]);

  // Hitung maksimal kapasitas barang yang boleh dipakai pada form aktif/edit
  const getMaxPoolUntukBarang = useCallback(
    (barang: StokBarangItem) => {
      if (editingStockUse?.status === "selesai") {
        return barang.total_stock;
      }
      const alokasiAwalEventIni = originalQtyMap[barang.id] ?? 0;
      return barang.available_stock + alokasiAwalEventIni;
    },
    [editingStockUse, originalQtyMap]
  );

  const getSisaAvailableUntukForm = useCallback(
    (barang: StokBarangItem) => {
      const sudahDiKeranjang = keranjangItem
        .filter((k) => k.barang_id === barang.id)
        .reduce((sum, k) => sum + k.jumlah_dipakai, 0);
      return getMaxPoolUntukBarang(barang) - sudahDiKeranjang;
    },
    [keranjangItem, getMaxPoolUntukBarang]
  );

  const barangTerpilihObj = useMemo(() => {
    return daftarBarangGudang.find((b) => b.id === selectedBarangId) ?? null;
  }, [daftarBarangGudang, selectedBarangId]);

  const sisaBarangTerpilih = useMemo(() => {
    if (!barangTerpilihObj) return 0;
    return getSisaAvailableUntukForm(barangTerpilihObj);
  }, [barangTerpilihObj, getSisaAvailableUntukForm]);

  const daftarBarangDropdown = useMemo(() => {
    const q = cariBarangDropdown.trim().toLowerCase();
    if (!q) return daftarBarangGudang;
    return daftarBarangGudang.filter((b) =>
      b.nama_barang.toLowerCase().includes(q)
    );
  }, [daftarBarangGudang, cariBarangDropdown]);

  const ubahQtyInputStepper = (delta: number) => {
    const current = parseInt(qtyInput, 10) || 0;
    const next = Math.max(1, current + delta);
    if (barangTerpilihObj && next > sisaBarangTerpilih) {
      setQtyInput(String(Math.max(1, sisaBarangTerpilih)));
      return;
    }
    setQtyInput(String(next));
  };

  const tambahItemKeKeranjang = () => {
    if (!barangTerpilihObj) {
      Alert.alert("Pilih Barang", "Silakan pilih nama barang terlebih dahulu.");
      return;
    }

    const qty = parseInt(qtyInput, 10);
    if (isNaN(qty) || qty <= 0) {
      Alert.alert("Validasi Qty", "Masukkan jumlah stock yang valid (> 0).");
      return;
    }

    if (qty > sisaBarangTerpilih) {
      Alert.alert(
        "Stok Tidak Mencukupi",
        `Available stock untuk "${barangTerpilihObj.nama_barang}" hanya tersisa ${sisaBarangTerpilih} ${barangTerpilihObj.satuan}.`
      );
      return;
    }

    setKeranjangItem((prev) => {
      const existingIndex = prev.findIndex(
        (p) => p.barang_id === barangTerpilihObj.id
      );
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          jumlah_dipakai: updated[existingIndex].jumlah_dipakai + qty,
        };
        return updated;
      }
      return [
        ...prev,
        {
          barang_id: barangTerpilihObj.id,
          nama_barang: barangTerpilihObj.nama_barang,
          satuan: barangTerpilihObj.satuan,
          jumlah_dipakai: qty,
        },
      ];
    });

    setSelectedBarangId(null);
    setQtyInput("1");
    setDropdownTerbuka(false);
    setCariBarangDropdown("");
  };

  const ubahQtyKeranjang = (barangId: number, delta: number) => {
    const barangMaster = daftarBarangGudang.find((b) => b.id === barangId);
    if (!barangMaster) return;

    const maxPool = getMaxPoolUntukBarang(barangMaster);

    setKeranjangItem((prev) =>
      prev.map((item) => {
        if (item.barang_id !== barangId) return item;
        const nextQty = item.jumlah_dipakai + delta;
        if (nextQty < 1) return item;
        if (nextQty > maxPool) {
          Alert.alert(
            "Batas Stok",
            `Maksimal stok tersedia untuk ${barangMaster.nama_barang} adalah ${maxPool} ${barangMaster.satuan}.`
          );
          return item;
        }
        return { ...item, jumlah_dipakai: nextQty };
      })
    );
  };

  const hapusItemDariKeranjang = (barangId: number) => {
    setKeranjangItem((prev) =>
      prev.filter((item) => item.barang_id !== barangId)
    );
  };

  const simpanStockUse = async () => {
    if (!namaClient.trim()) {
      Alert.alert(
        "Pilih Client",
        "Silakan pilih Nama Client / Event dari List Client terlebih dahulu."
      );
      return;
    }
    if (!tanggalEvent.trim() || tanggalEvent.trim().length < 10) {
      Alert.alert(
        "Validasi Tanggal",
        "Isi tanggal event dengan format lengkap DD/MM/YYYY."
      );
      return;
    }
    if (keranjangItem.length === 0) {
      Alert.alert(
        "Detail Kosong",
        "Tambahkan minimal 1 barang yang digunakan pada event ini."
      );
      return;
    }

    await db.withTransactionAsync(async () => {
      if (editingStockUse) {
        const statusKembaliValue =
          editingStockUse.status === "selesai" ? 1 : 0;

        await db.runAsync(
          "UPDATE stock_use SET tanggal_event = ?, nama_client = ? WHERE id = ?",
          [tanggalEvent.trim(), namaClient.trim(), editingStockUse.id]
        );

        await db.runAsync(
          "DELETE FROM stock_use_items WHERE stock_use_id = ?",
          [editingStockUse.id]
        );

        for (const item of keranjangItem) {
          await db.runAsync(
            "INSERT INTO stock_use_items (stock_use_id, barang_id, jumlah_dipakai, status_kembali) VALUES (?, ?, ?, ?)",
            [
              editingStockUse.id,
              item.barang_id,
              item.jumlah_dipakai,
              statusKembaliValue,
            ]
          );
        }
      } else {
        const result = await db.runAsync(
          "INSERT INTO stock_use (tanggal_event, nama_client, status) VALUES (?, ?, 'aktif')",
          [tanggalEvent.trim(), namaClient.trim()]
        );
        const stockUseId = result.lastInsertRowId;

        for (const item of keranjangItem) {
          await db.runAsync(
            "INSERT INTO stock_use_items (stock_use_id, barang_id, jumlah_dipakai, status_kembali) VALUES (?, ?, ?, 0)",
            [stockUseId, item.barang_id, item.jumlah_dipakai]
          );
        }
      }
    });

    setModalFormVisible(false);
    setEditingStockUse(null);
    setOriginalQtyMap({});
    await muatSemuaData();
  };

  const bukaDetailStockUse = async (header: StockUseHeader) => {
    setSelectedEventDetail(header);
    const items = await db.getAllAsync<StockUseItemDetail>(
      `
      SELECT 
        i.id,
        i.stock_use_id,
        i.barang_id,
        s.nama_barang,
        s.satuan,
        i.jumlah_dipakai
      FROM stock_use_items i
      INNER JOIN stok_barang s ON i.barang_id = s.id
      WHERE i.stock_use_id = ?
      ORDER BY s.nama_barang ASC
      `,
      [header.id]
    );
    setDetailBarangEvent(items);
    setModalDetailVisible(true);
  };

  const selesaikanDanKembalikanStok = (header: StockUseHeader) => {
    Alert.alert(
      "Kembalikan Stock Barang",
      `Tandai event untuk client "${header.nama_client}" selesai? Semua barang yang dipakai akan otomatis kembali ke Available Stock.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Ya, Kembalikan",
          onPress: async () => {
            await db.withTransactionAsync(async () => {
              await db.runAsync(
                "UPDATE stock_use SET status = 'selesai' WHERE id = ?",
                [header.id]
              );
              await db.runAsync(
                "UPDATE stock_use_items SET status_kembali = 1 WHERE stock_use_id = ?",
                [header.id]
              );
            });
            setModalDetailVisible(false);
            await muatSemuaData();
          },
        },
      ]
    );
  };

  const hapusStockUse = (header: StockUseHeader) => {
    Alert.alert(
      "Hapus Riwayat Stock Use",
      `Yakin ingin menghapus data pemakaian stok untuk "${header.nama_client}"?`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            await db.runAsync("DELETE FROM stock_use WHERE id = ?", [
              header.id,
            ]);
            setModalDetailVisible(false);
            await muatSemuaData();
          },
        },
      ]
    );
  };

  const menujuListClient = () => {
    setModalFormVisible(false);
    router.push("/clients" as any);
  };

  const renderBarisTabel = ({ item }: { item: StockUseHeader }) => {
    const isAktif = item.status === "aktif";

    return (
      <View className="flex-row items-center py-3.5 px-5 border-b border-slate-100 bg-white">
        {/* Kolom 1: Tanggal Event */}
        <View className="flex-[1.3] pr-2">
          <View className="flex-row items-center gap-1.5">
            <Ionicons name="calendar-outline" size={15} color="#2563EB" />
            <Text className="text-[15px] font-semibold text-slate-900">
              {item.tanggal_event}
            </Text>
          </View>
        </View>

        {/* Kolom 2: Nama Client */}
        <View className="flex-[2.1] pr-3">
          <Text className="text-base font-semibold text-slate-900">
            {item.nama_client}
          </Text>
          <Text className="text-xs text-slate-400 mt-0.5">
            {item.total_jenis_barang} jenis barang • Total{" "}
            {item.total_qty_dipakai} unit
          </Text>
        </View>

        {/* Kolom 3: Status */}
        <View className="flex-[1.3] items-center">
          <View
            className={`flex-row items-center px-3 py-1.5 rounded-full gap-1.5 ${
              isAktif ? "bg-amber-100" : "bg-green-100"
            }`}
          >
            <View
              className={`w-2 h-2 rounded-full ${
                isAktif ? "bg-amber-600" : "bg-green-600"
              }`}
            />
            <Text
              className={`text-xs font-bold ${
                isAktif ? "text-amber-800" : "text-green-700"
              }`}
            >
              {isAktif ? "Sedang Dipakai" : "Sudah Kembali"}
            </Text>
          </View>
        </View>

        {/* Kolom 4: Detail & Edit */}
        <View className="flex-[1.8] flex-row justify-center items-center gap-2">
          <TouchableOpacity
            className="flex-row items-center px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 gap-1.5"
            onPress={() => bukaDetailStockUse(item)}
          >
            <Ionicons name="list-outline" size={16} color="#2563EB" />
            <Text className="text-[13px] font-semibold text-blue-600">
              Detail ({item.total_jenis_barang})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            className="flex-row items-center px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 gap-1"
            onPress={() => bukaModalEdit(item)}
          >
            <Ionicons name="create-outline" size={16} color="#334155" />
            <Text className="text-[13px] font-semibold text-slate-700">
              Edit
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
            Stock Use
          </Text>
          <Text className="text-sm text-slate-500 mt-0.5">
            Pencatatan pemakaian barang gudang berdasarkan data List Client
          </Text>
        </View>

        <View className="flex-row items-center gap-3 flex-wrap">
          <View className="flex-row items-center bg-white rounded-xl px-3 h-11 w-60 border border-slate-200 gap-2">
            <Ionicons name="search" size={18} color="#64748B" />
            <TextInput
              className="flex-1 text-[15px] text-slate-900"
              placeholder="Cari client / tanggal..."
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
              Catat Stock Use
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* KPI Ringkasan */}
      <View className="flex-row gap-3.5 mb-4">
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Event Sedang Berjalan
          </Text>
          <Text className="text-2xl font-bold text-amber-600">
            {ringkasan.aktif}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Unit Barang Keluar
          </Text>
          <Text className="text-2xl font-bold text-slate-900">
            {ringkasan.unitKeluar}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Event Selesai (Kembali)
          </Text>
          <Text className="text-2xl font-bold text-green-600">
            {ringkasan.selesai}
          </Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View className="flex-row gap-2 mb-3">
        {(
          [
            { key: "semua", label: "Semua Data" },
            { key: "aktif", label: "Sedang Dipakai" },
            { key: "selesai", label: "Sudah Kembali" },
          ] as const
        ).map((tab) => {
          const active = filterStatus === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setFilterStatus(tab.key)}
              style={{
                backgroundColor: active ? "#0F172A" : "#FFFFFF",
                borderColor: active ? "#0F172A" : "#E2E8F0",
              }}
              className="px-4 py-2 rounded-lg border"
            >
              <Text
                style={{ color: active ? "#FFFFFF" : "#475569" }}
                className="text-xs font-semibold"
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Container Tabel */}
      <View className="flex-1 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <View className="flex-row items-center bg-slate-50 py-3.5 px-5 border-b border-slate-200">
          <Text className="flex-[1.3] pr-2 text-xs font-bold text-slate-500 tracking-wider">
            TANGGAL EVENT
          </Text>
          <Text className="flex-[2.1] pr-3 text-xs font-bold text-slate-500 tracking-wider">
            NAMA CLIENT
          </Text>
          <Text className="flex-[1.3] text-center text-xs font-bold text-slate-500 tracking-wider">
            STATUS
          </Text>
          <Text className="flex-[1.8] text-center text-xs font-bold text-slate-500 tracking-wider">
            DETAIL & AKSI
          </Text>
        </View>

        <FlatList
          data={dataTersaring}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderBarisTabel}
          contentContainerStyle={{ flexGrow: 1 }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16 px-6">
              <Ionicons name="calendar-outline" size={44} color="#94A3B8" />
              <Text className="text-lg font-semibold text-slate-700 mt-3">
                Belum Ada Catatan Stock Use
              </Text>
              <Text className="text-sm text-slate-500 text-center mt-1">
                Tekan tombol &quot;Catat Stock Use&quot; untuk mengalokasikan
                barang ke event client.
              </Text>
            </View>
          }
        />
      </View>

      {/* MODAL 1: Form Tambah / Edit Stock Use */}
      <Modal
        visible={modalFormVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalFormVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <Pressable
            style={{
              flex: 1,
              backgroundColor: "rgba(15, 23, 42, 0.55)",
              justifyContent: "center",
              alignItems: "center",
              padding: 20,
            }}
            onPress={() => setModalFormVisible(false)}
          >
            <Pressable
              style={{
                width: isCompact ? width - 32 : 700,
                maxHeight: height * 0.88,
                backgroundColor: "#FFFFFF",
                borderRadius: 18,
                overflow: "hidden",
              }}
              onPress={() => {}}
            >
              {/* Header Modal */}
              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-b border-slate-200">
                <View className="flex-row items-center gap-3">
                  <View
                    style={{
                      backgroundColor: editingStockUse ? "#FEF3C7" : "#DBEAFE",
                    }}
                    className="w-10 h-10 rounded-xl items-center justify-center"
                  >
                    <Ionicons
                      name={editingStockUse ? "create" : "cube"}
                      size={20}
                      color={editingStockUse ? "#D97706" : "#2563EB"}
                    />
                  </View>
                  <View>
                    <Text className="text-lg font-bold text-slate-900">
                      {editingStockUse
                        ? "Edit Stock Use"
                        : "Catat Stock Use Baru"}
                    </Text>
                    <Text className="text-xs text-slate-500">
                      {editingStockUse
                        ? "Perbaiki pilihan client, tanggal event, atau daftar barang"
                        : "Pilih client dari List Client lalu alokasikan barang gudang"}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => setModalFormVisible(false)}
                  className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center"
                >
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              {/* Body Modal */}
              <ScrollView
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ padding: 24 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* Section 1: Pilih Client dari List Client & Tanggal Event */}
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  1. Informasi Client & Event (dari List Client)
                </Text>

                <View
                  style={{
                    flexDirection: isCompact ? "column" : "row",
                    gap: 14,
                    marginBottom: 22,
                    alignItems: "flex-start",
                  }}
                >
                  {/* Kolom Nama Client / Event (Dropdown dari List Client) */}
                  <View
                    style={{ flex: 1, width: isCompact ? "100%" : undefined }}
                  >
                    <View className="flex-row justify-between items-center mb-1.5">
                      <Text className="text-[13px] font-semibold text-slate-700">
                        Nama Client / Event
                      </Text>
                      <TouchableOpacity onPress={menujuListClient}>
                        <Text className="text-xs font-semibold text-blue-600">
                          + Kelola List Client
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        setDropdownClientTerbuka((prev) => !prev);
                        setDropdownTerbuka(false);
                      }}
                      style={{
                        borderColor: dropdownClientTerbuka
                          ? "#2563EB"
                          : "#CBD5E1",
                      }}
                      className="flex-row items-center justify-between border rounded-xl px-3.5 h-12 bg-slate-50"
                    >
                      <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                        <Ionicons
                          name="people-outline"
                          size={18}
                          color={namaClient ? "#2563EB" : "#94A3B8"}
                        />
                        <Text
                          className={`text-[15px] flex-1 ${
                            namaClient
                              ? "text-slate-900 font-semibold"
                              : "text-slate-400"
                          }`}
                          numberOfLines={1}
                        >
                          {namaClient ||
                            "Pilih client dari List Client..."}
                        </Text>
                      </View>
                      <Ionicons
                        name={
                          dropdownClientTerbuka ? "chevron-up" : "chevron-down"
                        }
                        size={18}
                        color="#64748B"
                      />
                    </TouchableOpacity>

                    {/* Panel Dropdown Pencarian Client */}
                    {dropdownClientTerbuka && (
                      <View className="mt-2 bg-white border border-blue-200 rounded-xl overflow-hidden">
                        <View className="flex-row items-center px-3 h-10 bg-slate-50 border-b border-slate-200 gap-2">
                          <Ionicons name="search" size={16} color="#64748B" />
                          <TextInput
                            className="flex-1 text-sm text-slate-900"
                            placeholder="Cari nama client / tanggal..."
                            placeholderTextColor="#94A3B8"
                            value={cariClientDropdown}
                            onChangeText={setCariClientDropdown}
                          />
                          {cariClientDropdown.length > 0 && (
                            <TouchableOpacity
                              onPress={() => setCariClientDropdown("")}
                            >
                              <Ionicons
                                name="close-circle"
                                size={16}
                                color="#94A3B8"
                              />
                            </TouchableOpacity>
                          )}
                        </View>

                        <ScrollView
                          style={{ maxHeight: 185 }}
                          nestedScrollEnabled
                          keyboardShouldPersistTaps="handled"
                        >
                          {daftarClientDropdown.length > 0 ? (
                            daftarClientDropdown.map((client) => {
                              const isSelected =
                                selectedClientId === client.id ||
                                namaClient === client.nama_client;
                              const badge =
                                BADGE_STATUS_CLIENT[client.status_pembayaran] ??
                                BADGE_STATUS_CLIENT.belum_bayar;

                              return (
                                <TouchableOpacity
                                  key={client.id}
                                  onPress={() => {
                                    setSelectedClientId(client.id);
                                    setNamaClient(client.nama_client);
                                    setTanggalEvent(client.tanggal_event);
                                    setDropdownClientTerbuka(false);
                                    setCariClientDropdown("");
                                  }}
                                  style={{
                                    backgroundColor: isSelected
                                      ? "#EFF6FF"
                                      : "#FFFFFF",
                                  }}
                                  className="flex-row justify-between items-center px-3.5 py-2.5 border-b border-slate-100"
                                >
                                  <View className="flex-1 pr-2">
                                    <Text className="text-sm font-bold text-slate-900">
                                      {client.nama_client}
                                    </Text>
                                    <Text className="text-[11px] text-slate-500 mt-0.5">
                                      Tanggal Event: {client.tanggal_event}
                                    </Text>
                                  </View>

                                  <View
                                    style={{ backgroundColor: badge.bg }}
                                    className="px-2.5 py-1 rounded-full"
                                  >
                                    <Text
                                      style={{ color: badge.fg }}
                                      className="text-[11px] font-bold"
                                    >
                                      {badge.label}
                                    </Text>
                                  </View>
                                </TouchableOpacity>
                              );
                            })
                          ) : (
                            <View className="py-5 px-4 items-center">
                              <Text className="text-center text-xs text-slate-500 mb-2.5">
                                {daftarClient.length === 0
                                  ? "Belum ada data di List Client."
                                  : "Client tidak ditemukan."}
                              </Text>
                              <TouchableOpacity
                                onPress={menujuListClient}
                                className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200"
                              >
                                <Text className="text-xs font-bold text-blue-600">
                                  + Tambah di List Client
                                </Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </ScrollView>
                      </View>
                    )}
                  </View>

                  {/* Kolom Tanggal Event (Auto-fill dari Client, tetap bisa disesuaikan) */}
                  <View style={{ width: isCompact ? "100%" : 320 }}>
                    <DateInputPicker
                      label="Tanggal Event"
                      value={tanggalEvent}
                      onChange={setTanggalEvent}
                    />
                  </View>
                </View>

                {/* Section 2: Pilih Barang & Qty */}
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  2. Tambah / Ubah Barang yang Digunakan
                </Text>

                <View className="bg-slate-50 p-4 rounded-2xl border border-slate-200 mb-5">
                  <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                    Pilih Nama Barang (dari Stock Barang)
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      setDropdownTerbuka((prev) => !prev);
                      setDropdownClientTerbuka(false);
                    }}
                    style={{
                      borderColor: dropdownTerbuka ? "#2563EB" : "#CBD5E1",
                    }}
                    className="flex-row items-center justify-between border rounded-xl px-3.5 h-12 bg-white"
                  >
                    <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                      <Ionicons
                        name="cube-outline"
                        size={18}
                        color={barangTerpilihObj ? "#2563EB" : "#94A3B8"}
                      />
                      <Text
                        className={`text-[15px] flex-1 ${
                          barangTerpilihObj
                            ? "text-slate-900 font-semibold"
                            : "text-slate-400"
                        }`}
                        numberOfLines={1}
                      >
                        {barangTerpilihObj
                          ? barangTerpilihObj.nama_barang
                          : "Ketuk untuk memilih barang dari gudang..."}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-2">
                      {barangTerpilihObj && (
                        <View className="bg-green-100 px-2.5 py-1 rounded-full">
                          <Text className="text-xs font-bold text-green-700">
                            Sisa: {sisaBarangTerpilih}{" "}
                            {barangTerpilihObj.satuan}
                          </Text>
                        </View>
                      )}
                      <Ionicons
                        name={dropdownTerbuka ? "chevron-up" : "chevron-down"}
                        size={18}
                        color="#64748B"
                      />
                    </View>
                  </TouchableOpacity>

                  {/* Panel Dropdown Inline Pencarian Barang */}
                  {dropdownTerbuka && (
                    <View className="mt-2.5 bg-white border border-blue-200 rounded-xl overflow-hidden">
                      <View className="flex-row items-center px-3 h-10 bg-slate-50 border-b border-slate-200 gap-2">
                        <Ionicons name="search" size={16} color="#64748B" />
                        <TextInput
                          className="flex-1 text-sm text-slate-900"
                          placeholder="Cari nama barang..."
                          placeholderTextColor="#94A3B8"
                          value={cariBarangDropdown}
                          onChangeText={setCariBarangDropdown}
                        />
                        {cariBarangDropdown.length > 0 && (
                          <TouchableOpacity
                            onPress={() => setCariBarangDropdown("")}
                          >
                            <Ionicons
                              name="close-circle"
                              size={16}
                              color="#94A3B8"
                            />
                          </TouchableOpacity>
                        )}
                      </View>

                      <ScrollView
                        style={{ maxHeight: 180 }}
                        nestedScrollEnabled
                        keyboardShouldPersistTaps="handled"
                      >
                        {daftarBarangDropdown.length > 0 ? (
                          daftarBarangDropdown.map((item) => {
                            const sisa = getSisaAvailableUntukForm(item);
                            const habis = sisa <= 0;
                            const isSelected = selectedBarangId === item.id;

                            return (
                              <TouchableOpacity
                                key={item.id}
                                disabled={habis}
                                onPress={() => {
                                  setSelectedBarangId(item.id);
                                  setQtyInput("1");
                                  setDropdownTerbuka(false);
                                }}
                                style={{
                                  opacity: habis ? 0.5 : 1,
                                  backgroundColor: isSelected
                                    ? "#EFF6FF"
                                    : "#FFFFFF",
                                }}
                                className="flex-row justify-between items-center px-3.5 py-2.5 border-b border-slate-100"
                              >
                                <View className="flex-1 pr-2">
                                  <Text className="text-sm font-semibold text-slate-900">
                                    {item.nama_barang}
                                  </Text>
                                  <Text className="text-[11px] text-slate-400">
                                    Total gudang: {item.total_stock}{" "}
                                    {item.satuan}
                                  </Text>
                                </View>

                                <View
                                  className={`px-2.5 py-1 rounded-full ${
                                    habis ? "bg-red-100" : "bg-green-100"
                                  }`}
                                >
                                  <Text
                                    className={`text-[11px] font-bold ${
                                      habis ? "text-red-700" : "text-green-700"
                                    }`}
                                  >
                                    {habis
                                      ? "Out of Stock"
                                      : `Tersedia: ${sisa} ${item.satuan}`}
                                  </Text>
                                </View>
                              </TouchableOpacity>
                            );
                          })
                        ) : (
                          <Text className="text-center text-xs text-slate-500 py-5">
                            Barang tidak ditemukan di Stock Barang.
                          </Text>
                        )}
                      </ScrollView>
                    </View>
                  )}

                  {/* Baris 2: Input Qty & Tombol Tambah */}
                  <View
                    style={{
                      flexDirection: isCompact ? "column" : "row",
                      alignItems: isCompact ? "stretch" : "flex-end",
                      gap: 12,
                      marginTop: 16,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                        Qty Stock Digunakan
                      </Text>
                      <View className="flex-row items-center bg-white border border-slate-300 rounded-xl h-12 px-1.5">
                        <TouchableOpacity
                          onPress={() => ubahQtyInputStepper(-1)}
                          className="w-9 h-9 rounded-lg bg-slate-100 items-center justify-center"
                        >
                          <Ionicons name="remove" size={18} color="#0F172A" />
                        </TouchableOpacity>

                        <TextInput
                          className="flex-1 text-center text-base font-bold text-slate-900"
                          placeholder="0"
                          keyboardType="numeric"
                          value={qtyInput}
                          onChangeText={setQtyInput}
                        />

                        <TouchableOpacity
                          onPress={() => ubahQtyInputStepper(1)}
                          className="w-9 h-9 rounded-lg bg-slate-100 items-center justify-center"
                        >
                          <Ionicons name="add" size={18} color="#0F172A" />
                        </TouchableOpacity>

                        {barangTerpilihObj && sisaBarangTerpilih > 0 && (
                          <TouchableOpacity
                            onPress={() =>
                              setQtyInput(String(sisaBarangTerpilih))
                            }
                            className="ml-1.5 px-2.5 h-8 rounded-lg bg-blue-50 border border-blue-200 items-center justify-center"
                          >
                            <Text className="text-xs font-bold text-blue-600">
                              Max ({sisaBarangTerpilih})
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>

                    <TouchableOpacity
                      onPress={tambahItemKeKeranjang}
                      style={{ backgroundColor: "#0F172A" }}
                      className="px-5 h-12 rounded-xl flex-row items-center justify-center gap-2"
                    >
                      <Ionicons name="add-circle" size={19} color="#FFFFFF" />
                      <Text className="text-white font-semibold text-sm">
                        Tambah ke Daftar
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Section 3: Daftar Barang yang Sudah Ditambahkan */}
                <View>
                  <View className="flex-row justify-between items-center mb-2.5">
                    <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      3. Daftar Barang Event ({keranjangItem.length} Item)
                    </Text>
                    {keranjangItem.length > 0 && (
                      <Text className="text-xs font-semibold text-blue-600">
                        Total:{" "}
                        {keranjangItem.reduce(
                          (sum, i) => sum + i.jumlah_dipakai,
                          0
                        )}{" "}
                        unit
                      </Text>
                    )}
                  </View>

                  {keranjangItem.length > 0 ? (
                    <View className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                      <View className="flex-row items-center bg-slate-50 py-2.5 px-4 border-b border-slate-200">
                        <Text className="flex-[2] text-[11px] font-bold text-slate-500">
                          NAMA BARANG
                        </Text>
                        <Text className="w-32 text-center text-[11px] font-bold text-slate-500">
                          QTY DIPAKAI
                        </Text>
                        <Text className="w-12 text-center text-[11px] font-bold text-slate-500">
                          HAPUS
                        </Text>
                      </View>

                      {keranjangItem.map((item) => (
                        <View
                          key={item.barang_id}
                          className="flex-row items-center py-2.5 px-4 border-b border-slate-100"
                        >
                          <View className="flex-[2] pr-2">
                            <Text className="text-sm font-semibold text-slate-900">
                              {item.nama_barang}
                            </Text>
                            <Text className="text-[11px] text-slate-400">
                              Satuan: {item.satuan}
                            </Text>
                          </View>

                          <View className="w-32 flex-row items-center justify-center gap-1.5">
                            <TouchableOpacity
                              onPress={() =>
                                ubahQtyKeranjang(item.barang_id, -1)
                              }
                              className="w-7 h-7 rounded-md bg-slate-100 items-center justify-center border border-slate-200"
                            >
                              <Ionicons
                                name="remove"
                                size={14}
                                color="#0F172A"
                              />
                            </TouchableOpacity>
                            <Text className="min-w-[36px] text-center text-sm font-bold text-blue-600">
                              {item.jumlah_dipakai}
                            </Text>
                            <TouchableOpacity
                              onPress={() =>
                                ubahQtyKeranjang(item.barang_id, 1)
                              }
                              className="w-7 h-7 rounded-md bg-slate-100 items-center justify-center border border-slate-200"
                            >
                              <Ionicons name="add" size={14} color="#0F172A" />
                            </TouchableOpacity>
                          </View>

                          <TouchableOpacity
                            onPress={() =>
                              hapusItemDariKeranjang(item.barang_id)
                            }
                            className="w-12 items-center justify-center py-1"
                          >
                            <Ionicons
                              name="trash-outline"
                              size={18}
                              color="#DC2626"
                            />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View className="border border-dashed border-slate-300 rounded-xl py-5 px-4 items-center bg-slate-50">
                      <Ionicons
                        name="layers-outline"
                        size={26}
                        color="#94A3B8"
                      />
                      <Text className="text-xs font-medium text-slate-500 mt-1.5 text-center">
                        Belum ada barang ditambahkan. Pilih barang di atas lalu
                        tekan &quot;Tambah ke Daftar&quot;.
                      </Text>
                    </View>
                  )}
                </View>
              </ScrollView>

              {/* Footer Modal Form */}
              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-t border-slate-200">
                <Text className="text-xs text-slate-500">
                  {keranjangItem.length > 0
                    ? `${keranjangItem.length} jenis barang siap disimpan`
                    : "Pilih client & barang event"}
                </Text>

                <View className="flex-row gap-2.5">
                  <TouchableOpacity
                    className="px-4 h-11 rounded-xl justify-center bg-white border border-slate-300"
                    onPress={() => setModalFormVisible(false)}
                  >
                    <Text className="text-[15px] font-semibold text-slate-700">
                      Batal
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    className="flex-row items-center px-5 h-11 rounded-xl justify-center bg-blue-600 gap-1.5"
                    onPress={simpanStockUse}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text className="text-[15px] font-semibold text-white">
                      {editingStockUse
                        ? "Simpan Perubahan"
                        : "Simpan Stock Use"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL 2: Detail Stock Use & Pengembalian */}
      <Modal
        visible={modalDetailVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalDetailVisible(false)}
      >
        <Pressable
          style={{
            flex: 1,
            backgroundColor: "rgba(15, 23, 42, 0.55)",
            justifyContent: "center",
            alignItems: "center",
            padding: 20,
          }}
          onPress={() => setModalDetailVisible(false)}
        >
          <Pressable
            style={{
              width: isCompact ? width - 32 : 600,
              maxHeight: height * 0.85,
              backgroundColor: "#FFFFFF",
              borderRadius: 18,
              overflow: "hidden",
            }}
            onPress={() => {}}
          >
            <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-b border-slate-200">
              <View>
                <Text className="text-lg font-bold text-slate-900">
                  Detail Stock Use
                </Text>
                <Text className="text-xs text-blue-600 font-semibold mt-0.5">
                  Client: {selectedEventDetail?.nama_client} •{" "}
                  {selectedEventDetail?.tanggal_event}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalDetailVisible(false)}
                className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center"
              >
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            <View className="p-6">
              <View className="border border-slate-200 rounded-xl overflow-hidden mb-5">
                <View className="flex-row bg-slate-50 py-2.5 px-4 border-b border-slate-200">
                  <Text className="flex-[2.2] text-xs font-bold text-slate-500">
                    NAMA BARANG
                  </Text>
                  <Text className="flex-1 text-right text-xs font-bold text-slate-500">
                    QTY DIGUNAKAN
                  </Text>
                </View>
                {detailBarangEvent.map((item) => (
                  <View
                    key={item.id}
                    className="flex-row py-3 px-4 border-b border-slate-100"
                  >
                    <Text className="flex-[2.2] text-sm font-semibold text-slate-900">
                      {item.nama_barang}
                    </Text>
                    <Text className="flex-1 text-right text-sm font-bold text-blue-600">
                      {item.jumlah_dipakai} {item.satuan}
                    </Text>
                  </View>
                ))}
              </View>

              <View className="flex-row justify-between items-center flex-wrap gap-2">
                {selectedEventDetail && (
                  <View className="flex-row gap-2">
                    <TouchableOpacity
                      className="flex-row items-center px-3.5 h-11 rounded-xl bg-red-50 gap-1.5"
                      onPress={() => hapusStockUse(selectedEventDetail)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color="#DC2626"
                      />
                      <Text className="text-red-600 font-semibold text-sm">
                        Hapus
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      className="flex-row items-center px-3.5 h-11 rounded-xl bg-amber-50 border border-amber-200 gap-1.5"
                      onPress={() => bukaModalEdit(selectedEventDetail)}
                    >
                      <Ionicons
                        name="create-outline"
                        size={18}
                        color="#D97706"
                      />
                      <Text className="text-amber-700 font-semibold text-sm">
                        Edit Data
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <View className="flex-row gap-2.5">
                  {selectedEventDetail?.status === "aktif" && (
                    <TouchableOpacity
                      className="flex-row items-center px-4 h-11 rounded-xl bg-green-600 gap-1.5"
                      onPress={() =>
                        selesaikanDanKembalikanStok(selectedEventDetail)
                      }
                    >
                      <Ionicons
                        name="checkmark-done-outline"
                        size={19}
                        color="#FFFFFF"
                      />
                      <Text className="text-white font-semibold text-sm">
                        Selesai & Kembalikan Stok
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={{ backgroundColor: "#0F172A" }}
                    className="px-5 h-11 rounded-xl justify-center"
                    onPress={() => setModalDetailVisible(false)}
                  >
                    <Text className="text-[15px] font-semibold text-white">
                      Tutup
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}