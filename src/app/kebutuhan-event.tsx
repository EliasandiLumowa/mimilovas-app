import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { Ionicons } from "@expo/vector-icons";
import {
  ClientEventItem,
  GajiEventItem,
  KebutuhanEventItem,
} from "../database/db";
import {
  formatInputRibuan,
  formatRupiah,
  parseInputRibuan,
} from "../utils/format";

const KATEGORI_CEPAT = [
  "Uang Makan",
  "Bensin & Transport",
  "Konsumsi",
  "Meeting",
  "Parkiran",
  "Operasional",
];

export default function KebutuhanEventScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const params = useLocalSearchParams<{ clientId?: string }>();
  const { width, height } = useWindowDimensions();
  const isCompact = width < 768;

  const [daftarEvent, setDaftarEvent] = useState<ClientEventItem[]>([]);
  const [kataKunci, setKataKunci] = useState("");

  // State Modal Catat Kebutuhan Baru
  const [modalTambahVisible, setModalTambahVisible] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [dropdownClientTerbuka, setDropdownClientTerbuka] = useState(false);

  const [keteranganInput, setKeteranganInput] = useState("");
  const [qtyInput, setQtyInput] = useState("1");
  const [totalRpInput, setTotalRpInput] = useState("");
  const [daftarItemBaru, setDaftarItemBaru] = useState<
    { tempId: string; keterangan: string; qty: number; total_rp: number }[]
  >([]);

  // State Modal Detail & Kelola Pengeluaran per Event
  const [modalDetailVisible, setModalDetailVisible] = useState(false);
  const [activeEventId, setActiveEventId] = useState<number | null>(null);
  const [detailItems, setDetailItems] = useState<KebutuhanEventItem[]>([]);
  const [detailGajiItems, setDetailGajiItems] = useState<GajiEventItem[]>([]);

  // Form inline tambah/edit item di dalam Modal Detail
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [detailKeterangan, setDetailKeterangan] = useState("");
  const [detailQty, setDetailQty] = useState("1");
  const [detailTotalRp, setDetailTotalRp] = useState("");

  const muatSemuaEvent = useCallback(async () => {
    const rows = await db.getAllAsync<{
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
      status_pembayaran: any;
      total_pengeluaran: number;
      jumlah_item_kebutuhan: number;
      total_gaji_event: number;
      jumlah_kru_gaji: number;
    }>(`
      SELECT 
        c.*,
        COALESCE((SELECT SUM(k.total_rp) FROM kebutuhan_event k WHERE k.client_id = c.id), 0) AS total_pengeluaran,
        COALESCE((SELECT COUNT(k.id) FROM kebutuhan_event k WHERE k.client_id = c.id), 0) AS jumlah_item_kebutuhan,
        COALESCE((SELECT SUM(g.total_gaji) FROM gaji_event g WHERE g.client_id = c.id), 0) AS total_gaji_event,
        COALESCE((SELECT COUNT(g.id) FROM gaji_event g WHERE g.client_id = c.id), 0) AS jumlah_kru_gaji
      FROM clients c
      ORDER BY c.id DESC
    `);

    const formatted: ClientEventItem[] = rows.map((r) => {
      const totalDibayar =
        (r.dp1_nominal || 0) + (r.dp2_nominal || 0) + (r.dp3_nominal || 0);
      const pengeluaran = r.total_pengeluaran || 0;
      const gaji = r.total_gaji_event || 0;
      return {
        ...r,
        total_dibayar: totalDibayar,
        total_pengeluaran: pengeluaran,
        total_gaji_event: gaji,
        total_bersih: totalDibayar - pengeluaran - gaji,
      };
    });

    setDaftarEvent(formatted);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      muatSemuaEvent();
    }, [muatSemuaEvent])
  );

  const muatDetailKebutuhan = useCallback(
    async (clientId: number) => {
      const items = await db.getAllAsync<KebutuhanEventItem>(
        "SELECT id, client_id, keterangan, qty, total_rp FROM kebutuhan_event WHERE client_id = ? ORDER BY id DESC",
        [clientId]
      );
      setDetailItems(items);

      const gajiRows = await db.getAllAsync<GajiEventItem>(
        `SELECT g.id, g.client_id, g.tanggal, c.nama_client, g.nama_karyawan,
                g.gaji_paten, g.bon_pribadi, g.tanggal_bon, g.bonus_lembur, g.total_gaji
         FROM gaji_event g
         INNER JOIN clients c ON g.client_id = c.id
         WHERE g.client_id = ?
         ORDER BY g.id DESC`,
        [clientId]
      );
      setDetailGajiItems(gajiRows);
    },
    [db]
  );

  const bukaModalDetailEvent = useCallback(
    async (clientId: number) => {
      setActiveEventId(clientId);
      setEditingItemId(null);
      setDetailKeterangan("");
      setDetailQty("1");
      setDetailTotalRp("");
      await muatDetailKebutuhan(clientId);
      setModalDetailVisible(true);
    },
    [muatDetailKebutuhan]
  );

  useEffect(() => {
    if (params.clientId && daftarEvent.length > 0) {
      const targetId = parseInt(params.clientId, 10);
      if (!isNaN(targetId)) {
        bukaModalDetailEvent(targetId);
      }
    }
  }, [params.clientId, daftarEvent.length, bukaModalDetailEvent]);

  const activeEventObj = useMemo(() => {
    return daftarEvent.find((e) => e.id === activeEventId) ?? null;
  }, [daftarEvent, activeEventId]);

  const selectedClientFormObj = useMemo(() => {
    return daftarEvent.find((e) => e.id === selectedClientId) ?? null;
  }, [daftarEvent, selectedClientId]);

  const dataTersaring = useMemo(() => {
    const q = kataKunci.trim().toLowerCase();
    if (!q) return daftarEvent;
    return daftarEvent.filter(
      (item) =>
        item.nama_client.toLowerCase().includes(q) ||
        item.tanggal_event.toLowerCase().includes(q)
    );
  }, [daftarEvent, kataKunci]);

  const ringkasanGlobal = useMemo(() => {
    return daftarEvent.reduce(
      (acc, ev) => {
        acc.pembayaran += ev.total_dibayar;
        acc.pengeluaran += ev.total_pengeluaran;
        acc.gaji += ev.total_gaji_event;
        acc.bersih += ev.total_bersih;
        return acc;
      },
      { pembayaran: 0, pengeluaran: 0, gaji: 0, bersih: 0 }
    );
  }, [daftarEvent]);

  const bukaModalTambahKebutuhan = () => {
    setSelectedClientId(daftarEvent.length > 0 ? daftarEvent[0].id : null);
    setDropdownClientTerbuka(false);
    setKeteranganInput("");
    setQtyInput("1");
    setTotalRpInput("");
    setDaftarItemBaru([]);
    setModalTambahVisible(true);
  };

  const tambahKeDaftarSementara = () => {
    if (!keteranganInput.trim()) {
      Alert.alert(
        "Validasi",
        "Isi keterangan kebutuhan (contoh: Uang makan, Bensin, Parkiran)."
      );
      return;
    }
    const qty = parseInt(qtyInput, 10);
    const totalRp = parseInputRibuan(totalRpInput);

    if (isNaN(qty) || qty <= 0) {
      Alert.alert("Validasi Qty", "Qty harus minimal 1.");
      return;
    }
    if (totalRp <= 0) {
      Alert.alert("Validasi Nominal", "Total (Rp) harus lebih dari 0.");
      return;
    }

    setDaftarItemBaru((prev) => [
      ...prev,
      {
        tempId: `${Date.now()}-${Math.random()}`,
        keterangan: keteranganInput.trim(),
        qty,
        total_rp: totalRp,
      },
    ]);

    setKeteranganInput("");
    setQtyInput("1");
    setTotalRpInput("");
  };

  const simpanKebutuhanBaru = async () => {
    if (!selectedClientId) {
      Alert.alert(
        "Pilih Client",
        "Pilih Nama Client terlebih dahulu (tambahkan di menu List Client jika belum ada)."
      );
      return;
    }

    const itemsToSave = [...daftarItemBaru];
    if (keteranganInput.trim() && parseInputRibuan(totalRpInput) > 0) {
      itemsToSave.push({
        tempId: "direct",
        keterangan: keteranganInput.trim(),
        qty: Math.max(1, parseInt(qtyInput, 10) || 1),
        total_rp: parseInputRibuan(totalRpInput),
      });
    }

    if (itemsToSave.length === 0) {
      Alert.alert(
        "Kebutuhan Kosong",
        "Tambahkan minimal 1 item pengeluaran kebutuhan event."
      );
      return;
    }

    await db.withTransactionAsync(async () => {
      for (const item of itemsToSave) {
        await db.runAsync(
          "INSERT INTO kebutuhan_event (client_id, keterangan, qty, total_rp) VALUES (?, ?, ?, ?)",
          [selectedClientId, item.keterangan, item.qty, item.total_rp]
        );
      }
    });

    setModalTambahVisible(false);
    await muatSemuaEvent();
  };

  const simpanItemDiDetail = async () => {
    if (!activeEventId) return;
    if (!detailKeterangan.trim()) {
      Alert.alert("Validasi", "Keterangan kebutuhan wajib diisi.");
      return;
    }
    const qty = Math.max(1, parseInt(detailQty, 10) || 1);
    const totalRp = parseInputRibuan(detailTotalRp);
    if (totalRp <= 0) {
      Alert.alert("Validasi", "Total (Rp) harus lebih dari 0.");
      return;
    }

    if (editingItemId) {
      await db.runAsync(
        "UPDATE kebutuhan_event SET keterangan = ?, qty = ?, total_rp = ? WHERE id = ?",
        [detailKeterangan.trim(), qty, totalRp, editingItemId]
      );
    } else {
      await db.runAsync(
        "INSERT INTO kebutuhan_event (client_id, keterangan, qty, total_rp) VALUES (?, ?, ?, ?)",
        [activeEventId, detailKeterangan.trim(), qty, totalRp]
      );
    }

    setEditingItemId(null);
    setDetailKeterangan("");
    setDetailQty("1");
    setDetailTotalRp("");
    await muatDetailKebutuhan(activeEventId);
    await muatSemuaEvent();
  };

  const mulaiEditItemDetail = (item: KebutuhanEventItem) => {
    setEditingItemId(item.id);
    setDetailKeterangan(item.keterangan);
    setDetailQty(String(item.qty));
    setDetailTotalRp(formatInputRibuan(String(item.total_rp)));
  };

  const hapusItemDetail = (item: KebutuhanEventItem) => {
    if (!activeEventId) return;
    Alert.alert(
      "Hapus Pengeluaran",
      `Hapus "${item.keterangan}" (${formatRupiah(item.total_rp)})?`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            await db.runAsync("DELETE FROM kebutuhan_event WHERE id = ?", [
              item.id,
            ]);
            await muatDetailKebutuhan(activeEventId);
            await muatSemuaEvent();
          },
        },
      ]
    );
  };

  const totalTambahanPreview = daftarItemBaru.reduce(
    (s, i) => s + i.total_rp,
    0
  );

  const renderBarisEvent = ({ item }: { item: ClientEventItem }) => {
    const isSurplus = item.total_bersih >= 0;

    return (
      <View className="flex-row items-center py-3.5 px-5 border-b border-slate-100 bg-white">
        {/* Kolom 1: Tanggal Event & Nama Client */}
        <View className="flex-[1.9] pr-3">
          <View className="flex-row items-center gap-1.5 mb-0.5">
            <Ionicons name="calendar-outline" size={13} color="#2563EB" />
            <Text className="text-xs font-semibold text-blue-600">
              {item.tanggal_event}
            </Text>
          </View>
          <Text className="text-[15px] font-bold text-slate-900">
            {item.nama_client}
          </Text>
          <Text className="text-[11px] text-slate-400 mt-0.5">
            {item.jumlah_item_kebutuhan} kebutuhan • {item.jumlah_kru_gaji} gaji
            kru
          </Text>
        </View>

        {/* Kolom 2: Total Pembayaran DP */}
        <View className="flex-[1.3] items-center px-1">
          <Text className="text-xs font-bold text-slate-800">
            {formatRupiah(item.total_dibayar)}
          </Text>
          <Text className="text-[10px] text-slate-400 mt-0.5">DP Masuk</Text>
        </View>

        {/* Kolom 3: Kebutuhan + Gaji Kru */}
        <View className="flex-[1.5] items-center px-1">
          <Text className="text-xs font-bold text-amber-600">
            {formatRupiah(item.total_pengeluaran + item.total_gaji_event)}
          </Text>
          <Text className="text-[10px] text-slate-400 mt-0.5">
            Biaya {formatRupiah(item.total_pengeluaran)} + Gaji{" "}
            {formatRupiah(item.total_gaji_event)}
          </Text>
        </View>

        {/* Kolom 4: Total Bersih */}
        <View className="flex-[1.4] items-center px-1">
          <View
            style={{
              backgroundColor: isSurplus ? "#DCFCE7" : "#FEE2E2",
            }}
            className="px-3 py-1.5 rounded-xl"
          >
            <Text
              style={{ color: isSurplus ? "#15803D" : "#B91C1C" }}
              className="text-xs font-bold"
            >
              {formatRupiah(item.total_bersih)}
            </Text>
          </View>
        </View>

        {/* Kolom 5: Detail */}
        <View className="flex-[1.2] items-center">
          <TouchableOpacity
            onPress={() => bukaModalDetailEvent(item.id)}
            className="flex-row items-center px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 gap-1"
          >
            <Ionicons name="receipt-outline" size={15} color="#2563EB" />
            <Text className="text-xs font-semibold text-blue-600">Detail</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View className="flex-1 bg-slate-100 px-6 pt-5 pb-5">
      {/* Header */}
      <View className="flex-row justify-between items-center mb-4 flex-wrap gap-3">
        <View>
          <Text className="text-2xl font-bold text-slate-900 tracking-tight">
            Kebutuhan Event
          </Text>
          <Text className="text-sm text-slate-500 mt-0.5">
            Akumulasi pembayaran DP dikurangi biaya kebutuhan dan gaji kru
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
            onPress={bukaModalTambahKebutuhan}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
            <Text className="text-white font-semibold text-[15px]">
              Catat Kebutuhan
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* KPI Ringkasan Keuangan Semua Event */}
      <View className="flex-row gap-3 mb-4">
        <View className="flex-1 bg-white rounded-xl p-3.5 border border-slate-200">
          <Text className="text-xs text-slate-500 font-medium mb-1">
            Total Pembayaran (DP)
          </Text>
          <Text className="text-lg font-bold text-slate-900">
            {formatRupiah(ringkasanGlobal.pembayaran)}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-3.5 border border-slate-200">
          <Text className="text-xs text-slate-500 font-medium mb-1">
            Kebutuhan Operasional
          </Text>
          <Text className="text-lg font-bold text-amber-600">
            {formatRupiah(ringkasanGlobal.pengeluaran)}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-3.5 border border-slate-200">
          <Text className="text-xs text-slate-500 font-medium mb-1">
            Total Gaji Kru Event
          </Text>
          <Text className="text-lg font-bold text-purple-600">
            {formatRupiah(ringkasanGlobal.gaji)}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-3.5 border border-slate-200">
          <Text className="text-xs text-slate-500 font-medium mb-1">
            Akumulasi Total Bersih
          </Text>
          <Text
            style={{
              color: ringkasanGlobal.bersih >= 0 ? "#16A34A" : "#DC2626",
            }}
            className="text-lg font-bold"
          >
            {formatRupiah(ringkasanGlobal.bersih)}
          </Text>
        </View>
      </View>

      {/* Tabel Rekap per Event */}
      <View className="flex-1 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <View className="flex-row items-center bg-slate-50 py-3.5 px-5 border-b border-slate-200">
          <Text className="flex-[1.9] pr-3 text-xs font-bold text-slate-500">
            TANGGAL & NAMA CLIENT
          </Text>
          <Text className="flex-[1.3] text-center text-xs font-bold text-slate-500">
            TOTAL BAYAR (DP)
          </Text>
          <Text className="flex-[1.5] text-center text-xs font-bold text-slate-500">
            KEBUTUHAN & GAJI
          </Text>
          <Text className="flex-[1.4] text-center text-xs font-bold text-slate-500">
            TOTAL BERSIH
          </Text>
          <Text className="flex-[1.2] text-center text-xs font-bold text-slate-500">
            RINCIAN
          </Text>
        </View>

        <FlatList
          data={dataTersaring}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderBarisEvent}
          contentContainerStyle={{ flexGrow: 1 }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16 px-6">
              <Ionicons name="wallet-outline" size={44} color="#94A3B8" />
              <Text className="text-lg font-semibold text-slate-700 mt-3">
                Belum Ada Data Event & Client
              </Text>
              <Text className="text-sm text-slate-500 text-center mt-1">
                Tambahkan client terlebih dahulu di menu &quot;List Client&quot;,
                lalu catat kebutuhan pengeluarannya di sini.
              </Text>
            </View>
          }
        />
      </View>

      {/* MODAL 1: Catat Pengeluaran Kebutuhan Event */}
      <Modal
        visible={modalTambahVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalTambahVisible(false)}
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
            onPress={() => setModalTambahVisible(false)}
          >
            <Pressable
              style={{
                width: isCompact ? width - 32 : 700,
                maxHeight: height * 0.9,
                backgroundColor: "#FFFFFF",
                borderRadius: 18,
                overflow: "hidden",
              }}
              onPress={() => {}}
            >
              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-b border-slate-200">
                <View className="flex-row items-center gap-3">
                  <View className="w-10 h-10 rounded-xl bg-blue-100 items-center justify-center">
                    <Ionicons name="wallet" size={20} color="#2563EB" />
                  </View>
                  <View>
                    <Text className="text-lg font-bold text-slate-900">
                      Catat Kebutuhan Event
                    </Text>
                    <Text className="text-xs text-slate-500">
                      Pilih client dari List Client lalu input pengeluaran event
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => setModalTambahVisible(false)}
                  className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center"
                >
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ padding: 24 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  1. Pilih Nama Client & Tanggal Event
                </Text>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setDropdownClientTerbuka((prev) => !prev)}
                  style={{
                    borderColor: dropdownClientTerbuka ? "#2563EB" : "#CBD5E1",
                  }}
                  className="flex-row items-center justify-between border rounded-xl px-3.5 h-12 bg-slate-50 mb-3"
                >
                  <View className="flex-1 pr-2">
                    <Text
                      className={`text-[15px] ${
                        selectedClientFormObj
                          ? "text-slate-900 font-bold"
                          : "text-slate-400"
                      }`}
                      numberOfLines={1}
                    >
                      {selectedClientFormObj
                        ? `${selectedClientFormObj.nama_client} (${selectedClientFormObj.tanggal_event})`
                        : "Pilih client dari List Client..."}
                    </Text>
                  </View>
                  <Ionicons
                    name={dropdownClientTerbuka ? "chevron-up" : "chevron-down"}
                    size={18}
                    color="#64748B"
                  />
                </TouchableOpacity>

                {dropdownClientTerbuka && (
                  <View className="mb-3 bg-white border border-blue-200 rounded-xl overflow-hidden">
                    <ScrollView
                      style={{ maxHeight: 165 }}
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                    >
                      {daftarEvent.map((ev) => (
                        <TouchableOpacity
                          key={ev.id}
                          onPress={() => {
                            setSelectedClientId(ev.id);
                            setDropdownClientTerbuka(false);
                          }}
                          style={{
                            backgroundColor:
                              selectedClientId === ev.id
                                ? "#EFF6FF"
                                : "#FFFFFF",
                          }}
                          className="flex-row justify-between items-center px-3.5 py-2.5 border-b border-slate-100"
                        >
                          <View>
                            <Text className="text-sm font-bold text-slate-900">
                              {ev.nama_client}
                            </Text>
                            <Text className="text-xs text-slate-500">
                              Tanggal Event: {ev.tanggal_event}
                            </Text>
                          </View>
                          <Text className="text-xs font-bold text-blue-600">
                            DP Masuk: {formatRupiah(ev.total_dibayar)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}

                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  2. Input Keterangan, Qty & Total (Rp)
                </Text>

                <View className="bg-slate-50 p-4 rounded-2xl border border-slate-200 mb-4">
                  <View className="flex-row flex-wrap gap-1.5 mb-3">
                    {KATEGORI_CEPAT.map((kat) => (
                      <TouchableOpacity
                        key={kat}
                        onPress={() => setKeteranganInput(kat)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200"
                      >
                        <Text className="text-xs font-medium text-slate-700">
                          + {kat}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                    Keterangan Kebutuhan
                  </Text>
                  <TextInput
                    className="border border-slate-300 rounded-xl px-3.5 h-12 text-[15px] text-slate-900 bg-white mb-3"
                    placeholder="Contoh: Uang makan kru, Bensin, Parkiran"
                    placeholderTextColor="#94A3B8"
                    value={keteranganInput}
                    onChangeText={setKeteranganInput}
                  />

                  <View
                    style={{
                      flexDirection: isCompact ? "column" : "row",
                      gap: 12,
                      alignItems: isCompact ? "stretch" : "flex-end",
                    }}
                  >
                    <View style={{ width: isCompact ? "100%" : 120 }}>
                      <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                        Qty
                      </Text>
                      <TextInput
                        className="border border-slate-300 rounded-xl px-3 h-12 text-[15px] font-bold text-center text-slate-900 bg-white"
                        keyboardType="numeric"
                        value={qtyInput}
                        onChangeText={setQtyInput}
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                        Total (Rp)
                      </Text>
                      <View className="flex-row items-center border border-slate-300 rounded-xl px-3.5 h-12 bg-white gap-2">
                        <Text className="text-sm font-bold text-slate-500">
                          Rp
                        </Text>
                        <TextInput
                          className="flex-1 text-[15px] font-bold text-slate-900"
                          placeholder="0"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          value={totalRpInput}
                          onChangeText={(t) =>
                            setTotalRpInput(formatInputRibuan(t))
                          }
                        />
                      </View>
                    </View>

                    <TouchableOpacity
                      onPress={tambahKeDaftarSementara}
                      style={{ backgroundColor: "#0F172A" }}
                      className="px-4 h-12 rounded-xl flex-row items-center justify-center gap-1.5"
                    >
                      <Ionicons name="add-circle" size={18} color="#FFFFFF" />
                      <Text className="text-white font-semibold text-sm">
                        Tambah
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {daftarItemBaru.length > 0 && (
                  <View className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-4">
                    <View className="flex-row bg-slate-50 py-2 px-4 border-b border-slate-200">
                      <Text className="flex-[2] text-[11px] font-bold text-slate-500">
                        KETERANGAN
                      </Text>
                      <Text className="w-16 text-center text-[11px] font-bold text-slate-500">
                        QTY
                      </Text>
                      <Text className="flex-1 text-right text-[11px] font-bold text-slate-500">
                        TOTAL (RP)
                      </Text>
                      <Text className="w-10 text-center text-[11px] font-bold text-slate-500">
                        AKSI
                      </Text>
                    </View>
                    {daftarItemBaru.map((item) => (
                      <View
                        key={item.tempId}
                        className="flex-row items-center py-2.5 px-4 border-b border-slate-100"
                      >
                        <Text className="flex-[2] text-sm font-semibold text-slate-900">
                          {item.keterangan}
                        </Text>
                        <Text className="w-16 text-center text-sm text-slate-700">
                          {item.qty}
                        </Text>
                        <Text className="flex-1 text-right text-sm font-bold text-amber-600">
                          {formatRupiah(item.total_rp)}
                        </Text>
                        <TouchableOpacity
                          onPress={() =>
                            setDaftarItemBaru((prev) =>
                              prev.filter((p) => p.tempId !== item.tempId)
                            )
                          }
                          className="w-10 items-center"
                        >
                          <Ionicons
                            name="trash-outline"
                            size={17}
                            color="#DC2626"
                          />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

                {/* Preview Akumulasi Bersih (DP - Kebutuhan - Gaji) */}
                {selectedClientFormObj && (
                  <View
                    style={{ backgroundColor: "#0F172A" }}
                    className="rounded-xl p-4"
                  >
                    <View className="flex-row justify-between mb-1">
                      <Text className="text-xs text-slate-300">
                        Total Pembayaran Client (DP)
                      </Text>
                      <Text className="text-xs font-bold text-white">
                        {formatRupiah(selectedClientFormObj.total_dibayar)}
                      </Text>
                    </View>
                    <View className="flex-row justify-between mb-1">
                      <Text className="text-xs text-slate-300">
                        Total Kebutuhan Event
                      </Text>
                      <Text className="text-xs font-bold text-amber-400">
                        -{" "}
                        {formatRupiah(
                          selectedClientFormObj.total_pengeluaran +
                            totalTambahanPreview
                        )}
                      </Text>
                    </View>
                    <View className="flex-row justify-between mb-2">
                      <Text className="text-xs text-slate-300">
                        Total Gaji Kru Event
                      </Text>
                      <Text className="text-xs font-bold text-purple-400">
                        - {formatRupiah(selectedClientFormObj.total_gaji_event)}
                      </Text>
                    </View>
                    <View className="border-t border-slate-700 pt-2 flex-row justify-between items-center">
                      <Text className="text-sm font-bold text-white">
                        Estimasi Total Bersih
                      </Text>
                      <Text className="text-base font-bold text-green-400">
                        {formatRupiah(
                          selectedClientFormObj.total_dibayar -
                            (selectedClientFormObj.total_pengeluaran +
                              totalTambahanPreview) -
                            selectedClientFormObj.total_gaji_event
                        )}
                      </Text>
                    </View>
                  </View>
                )}
              </ScrollView>

              <View className="flex-row justify-end gap-2.5 px-6 py-4 bg-slate-50 border-t border-slate-200">
                <TouchableOpacity
                  className="px-4 h-11 rounded-xl justify-center bg-white border border-slate-300"
                  onPress={() => setModalTambahVisible(false)}
                >
                  <Text className="text-[15px] font-semibold text-slate-700">
                    Batal
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  className="px-5 h-11 rounded-xl justify-center bg-blue-600"
                  onPress={simpanKebutuhanBaru}
                >
                  <Text className="text-[15px] font-semibold text-white">
                    Simpan Kebutuhan
                  </Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL 2: Detail Akumulasi Kebutuhan, Gaji & Total Bersih */}
      <Modal
        visible={modalDetailVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalDetailVisible(false)}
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
            onPress={() => setModalDetailVisible(false)}
          >
            <Pressable
              style={{
                width: isCompact ? width - 32 : 740,
                maxHeight: height * 0.9,
                backgroundColor: "#FFFFFF",
                borderRadius: 18,
                overflow: "hidden",
              }}
              onPress={() => {}}
            >
              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-b border-slate-200">
                <View>
                  <Text className="text-lg font-bold text-slate-900">
                    Detail Keuangan & Kebutuhan Event
                  </Text>
                  <Text className="text-xs text-blue-600 font-semibold mt-0.5">
                    {activeEventObj?.nama_client} • Tanggal Event:{" "}
                    {activeEventObj?.tanggal_event}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => setModalDetailVisible(false)}
                  className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center"
                >
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ padding: 24 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* Rincian DP 1, DP 2, DP 3 */}
                {activeEventObj && (
                  <View className="flex-row gap-2.5 mb-4">
                    <View className="flex-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <Text className="text-[11px] text-slate-500">
                        DP 1 ({activeEventObj.dp1_tanggal || "-"})
                      </Text>
                      <Text className="text-sm font-bold text-slate-900 mt-0.5">
                        {formatRupiah(activeEventObj.dp1_nominal)}
                      </Text>
                    </View>
                    <View className="flex-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <Text className="text-[11px] text-slate-500">
                        DP 2 ({activeEventObj.dp2_tanggal || "-"})
                      </Text>
                      <Text className="text-sm font-bold text-slate-900 mt-0.5">
                        {formatRupiah(activeEventObj.dp2_nominal)}
                      </Text>
                    </View>
                    <View className="flex-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <Text className="text-[11px] text-slate-500">
                        DP 3 ({activeEventObj.dp3_tanggal || "-"})
                      </Text>
                      <Text className="text-sm font-bold text-slate-900 mt-0.5">
                        {formatRupiah(activeEventObj.dp3_nominal)}
                      </Text>
                    </View>
                  </View>
                )}

                {/* Form Tambah / Edit Item Pengeluaran */}
                <View className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 mb-4">
                  <Text className="text-xs font-bold text-slate-700 mb-2">
                    {editingItemId
                      ? "Edit Item Pengeluaran"
                      : "Tambah Pengeluaran Kebutuhan"}
                  </Text>
                  <View
                    style={{
                      flexDirection: isCompact ? "column" : "row",
                      gap: 10,
                    }}
                  >
                    <TextInput
                      style={{ flex: 2 }}
                      className="border border-slate-300 rounded-xl px-3 h-11 text-sm text-slate-900 bg-white"
                      placeholder="Keterangan (Uang makan, Bensin...)"
                      placeholderTextColor="#94A3B8"
                      value={detailKeterangan}
                      onChangeText={setDetailKeterangan}
                    />
                    <TextInput
                      style={{ width: isCompact ? "100%" : 70 }}
                      className="border border-slate-300 rounded-xl px-2 h-11 text-sm font-bold text-center text-slate-900 bg-white"
                      placeholder="Qty"
                      keyboardType="numeric"
                      value={detailQty}
                      onChangeText={setDetailQty}
                    />
                    <TextInput
                      style={{ flex: 1.3 }}
                      className="border border-slate-300 rounded-xl px-3 h-11 text-sm font-bold text-slate-900 bg-white"
                      placeholder="Total (Rp)"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={detailTotalRp}
                      onChangeText={(t) =>
                        setDetailTotalRp(formatInputRibuan(t))
                      }
                    />
                    <TouchableOpacity
                      onPress={simpanItemDiDetail}
                      className="bg-blue-600 px-4 h-11 rounded-xl items-center justify-center"
                    >
                      <Text className="text-white text-xs font-bold">
                        {editingItemId ? "Update" : "Tambah"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Tabel Pengeluaran Operasional */}
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Pengeluaran Kebutuhan Operasional
                </Text>
                <View className="border border-slate-200 rounded-xl overflow-hidden mb-5">
                  <View className="flex-row bg-slate-50 py-2.5 px-4 border-b border-slate-200">
                    <Text className="flex-[2] text-xs font-bold text-slate-500">
                      KETERANGAN
                    </Text>
                    <Text className="w-16 text-center text-xs font-bold text-slate-500">
                      QTY
                    </Text>
                    <Text className="flex-[1.3] text-right text-xs font-bold text-slate-500">
                      TOTAL (RP)
                    </Text>
                    <Text className="w-20 text-center text-xs font-bold text-slate-500">
                      AKSI
                    </Text>
                  </View>

                  {detailItems.length > 0 ? (
                    detailItems.map((it) => (
                      <View
                        key={it.id}
                        className="flex-row items-center py-3 px-4 border-b border-slate-100"
                      >
                        <Text className="flex-[2] text-sm font-semibold text-slate-900">
                          {it.keterangan}
                        </Text>
                        <Text className="w-16 text-center text-sm text-slate-700">
                          {it.qty}
                        </Text>
                        <Text className="flex-[1.3] text-right text-sm font-bold text-amber-600">
                          {formatRupiah(it.total_rp)}
                        </Text>
                        <View className="w-20 flex-row justify-center gap-2">
                          <TouchableOpacity
                            onPress={() => mulaiEditItemDetail(it)}
                          >
                            <Ionicons
                              name="create-outline"
                              size={18}
                              color="#2563EB"
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => hapusItemDetail(it)}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={18}
                              color="#DC2626"
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))
                  ) : (
                    <Text className="text-center text-xs text-slate-400 py-5">
                      Belum ada pengeluaran operasional untuk event ini.
                    </Text>
                  )}
                </View>

                {/* Rincian Gaji Kru Event */}
                <View className="flex-row justify-between items-center mb-2">
                  <Text className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Rincian Gaji Kru Event ({detailGajiItems.length} Orang)
                  </Text>
                  {activeEventObj && (
                    <TouchableOpacity
                      onPress={() => {
                        setModalDetailVisible(false);
                        router.push({
                          pathname: "/gaji",
                          params: { clientId: String(activeEventObj.id) },
                        } as any);
                      }}
                    >
                      <Text className="text-xs font-bold text-blue-600">
                        Kelola di Menu Gaji →
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View className="border border-slate-200 rounded-xl overflow-hidden mb-5">
                  {detailGajiItems.length > 0 ? (
                    detailGajiItems.map((g) => (
                      <View
                        key={g.id}
                        className="flex-row justify-between items-center py-2.5 px-4 border-b border-slate-100"
                      >
                        <View>
                          <Text className="text-sm font-semibold text-slate-900">
                            {g.nama_karyawan}
                          </Text>
                          <Text className="text-[11px] text-slate-400">
                            Paten: {formatRupiah(g.gaji_paten)}
                            {g.bon_pribadi > 0
                              ? ` • Bon: -${formatRupiah(g.bon_pribadi)}`
                              : ""}
                            {g.bonus_lembur > 0
                              ? ` • Lembur: +${formatRupiah(g.bonus_lembur)}`
                              : ""}
                          </Text>
                        </View>
                        <Text className="text-sm font-bold text-purple-600">
                          {formatRupiah(g.total_gaji)}
                        </Text>
                      </View>
                    ))
                  ) : (
                    <Text className="text-center text-xs text-slate-400 py-4">
                      Belum ada data gaji kru pada event ini.
                    </Text>
                  )}
                </View>

                {/* Kartu Output Akhir: Total Bersih */}
                {activeEventObj && (
                  <View
                    style={{ backgroundColor: "#0F172A" }}
                    className="rounded-2xl p-4"
                  >
                    <View className="flex-row justify-between mb-1.5">
                      <Text className="text-xs text-slate-300">
                        Total Pembayaran Client (DP 1 + DP 2 + DP 3)
                      </Text>
                      <Text className="text-sm font-bold text-white">
                        {formatRupiah(activeEventObj.total_dibayar)}
                      </Text>
                    </View>
                    <View className="flex-row justify-between mb-1.5">
                      <Text className="text-xs text-slate-300">
                        Total Pengeluaran Kebutuhan Event
                      </Text>
                      <Text className="text-sm font-bold text-amber-400">
                        - {formatRupiah(activeEventObj.total_pengeluaran)}
                      </Text>
                    </View>
                    <View className="flex-row justify-between mb-2.5">
                      <Text className="text-xs text-slate-300">
                        Total Gaji Kru Event
                      </Text>
                      <Text className="text-sm font-bold text-purple-400">
                        - {formatRupiah(activeEventObj.total_gaji_event)}
                      </Text>
                    </View>
                    <View className="border-t border-slate-700 pt-2.5 flex-row justify-between items-center">
                      <Text className="text-base font-bold text-white">
                        Total Bersih Event
                      </Text>
                      <Text
                        style={{
                          color:
                            activeEventObj.total_bersih >= 0
                              ? "#4ADE80"
                              : "#F87171",
                        }}
                        className="text-lg font-bold"
                      >
                        {formatRupiah(activeEventObj.total_bersih)}
                      </Text>
                    </View>
                  </View>
                )}
              </ScrollView>

              <View className="flex-row justify-end px-6 py-4 bg-slate-50 border-t border-slate-200">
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
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}