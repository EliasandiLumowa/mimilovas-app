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
  ClientEventItem,
  StatusPembayaranClient,
} from "../database/db";
import DateInputPicker from "../components/DataInputPicker";
import {
  formatInputRibuan,
  formatRupiah,
  parseInputRibuan,
} from "../utils/format";

const LABEL_STATUS: Record<
  StatusPembayaranClient,
  { text: string; bg: string; fg: string; dot: string }
> = {
  belum_bayar: {
    text: "Belum Melakukan Pembayaran",
    bg: "#FEE2E2",
    fg: "#B91C1C",
    dot: "#DC2626",
  },
  dp_1: {
    text: "DP 1",
    bg: "#FEF3C7",
    fg: "#B45309",
    dot: "#D97706",
  },
  dp_2: {
    text: "DP 2",
    bg: "#E0F2FE",
    fg: "#0369A1",
    dot: "#0284C7",
  },
  dp_3: {
    text: "DP 3",
    bg: "#EDE9FE",
    fg: "#6D28D9",
    dot: "#7C3AED",
  },
  lunas: {
    text: "Lunas",
    bg: "#DCFCE7",
    fg: "#15803D",
    dot: "#16A34A",
  },
};

export default function ListClientScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isCompact = width < 768;

  const [daftarClient, setDaftarClient] = useState<ClientEventItem[]>([]);
  const [kataKunci, setKataKunci] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("semua");

  // State Modal Tambah / Edit Client
  const [modalVisible, setModalVisible] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientEventItem | null>(
    null
  );

  const [tanggalEvent, setTanggalEvent] = useState("");
  const [namaClient, setNamaClient] = useState("");
  const [totalKontrakInput, setTotalKontrakInput] = useState("");

  const [dp1Tanggal, setDp1Tanggal] = useState("");
  const [dp1NominalInput, setDp1NominalInput] = useState("");

  const [dp2Tanggal, setDp2Tanggal] = useState("");
  const [dp2NominalInput, setDp2NominalInput] = useState("");

  const [dp3Tanggal, setDp3Tanggal] = useState("");
  const [dp3NominalInput, setDp3NominalInput] = useState("");

  const [statusPembayaran, setStatusPembayaran] =
    useState<StatusPembayaranClient>("belum_bayar");

  const muatDataClient = useCallback(async () => {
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
      status_pembayaran: StatusPembayaranClient;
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

    setDaftarClient(formatted);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      muatDataClient();
    }, [muatDataClient])
  );

  const dataTersaring = useMemo(() => {
    return daftarClient.filter((item) => {
      const cocokStatus =
        filterStatus === "semua"
          ? true
          : filterStatus === "dp"
          ? item.status_pembayaran === "dp_1" ||
            item.status_pembayaran === "dp_2" ||
            item.status_pembayaran === "dp_3"
          : item.status_pembayaran === filterStatus;

      const q = kataKunci.trim().toLowerCase();
      const cocokQuery =
        !q ||
        item.nama_client.toLowerCase().includes(q) ||
        item.tanggal_event.toLowerCase().includes(q);

      return cocokStatus && cocokQuery;
    });
  }, [daftarClient, filterStatus, kataKunci]);

  const ringkasan = useMemo(() => {
    return daftarClient.reduce(
      (acc, c) => {
        acc.totalClient += 1;
        acc.totalMasuk += c.total_dibayar;
        if (c.status_pembayaran === "lunas") acc.lunas += 1;
        return acc;
      },
      { totalClient: 0, totalMasuk: 0, lunas: 0 }
    );
  }, [daftarClient]);

  const getTanggalHariIni = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  // Hitung status otomatis berdasarkan nominal DP yang masuk & total kontrak
  const tentukanStatusOtomatis = (
    kontrak: number,
    d1: number,
    d2: number,
    d3: number
  ): StatusPembayaranClient => {
    const totalMasuk = d1 + d2 + d3;
    if (totalMasuk <= 0) return "belum_bayar";
    if (kontrak > 0 && totalMasuk >= kontrak) return "lunas";
    if (d3 > 0) return "dp_3";
    if (d2 > 0) return "dp_2";
    return "dp_1";
  };

  const handleUbahNominal = (
    jenis: "kontrak" | "dp1" | "dp2" | "dp3",
    rawText: string
  ) => {
    const formatted = formatInputRibuan(rawText);
    const valKontrak =
      jenis === "kontrak"
        ? parseInputRibuan(formatted)
        : parseInputRibuan(totalKontrakInput);
    const valDp1 =
      jenis === "dp1"
        ? parseInputRibuan(formatted)
        : parseInputRibuan(dp1NominalInput);
    const valDp2 =
      jenis === "dp2"
        ? parseInputRibuan(formatted)
        : parseInputRibuan(dp2NominalInput);
    const valDp3 =
      jenis === "dp3"
        ? parseInputRibuan(formatted)
        : parseInputRibuan(dp3NominalInput);

    if (jenis === "kontrak") setTotalKontrakInput(formatted);
    if (jenis === "dp1") {
      setDp1NominalInput(formatted);
      if (valDp1 > 0 && !dp1Tanggal) setDp1Tanggal(getTanggalHariIni());
    }
    if (jenis === "dp2") {
      setDp2NominalInput(formatted);
      if (valDp2 > 0 && !dp2Tanggal) setDp2Tanggal(getTanggalHariIni());
    }
    if (jenis === "dp3") {
      setDp3NominalInput(formatted);
      if (valDp3 > 0 && !dp3Tanggal) setDp3Tanggal(getTanggalHariIni());
    }

    setStatusPembayaran(
      tentukanStatusOtomatis(valKontrak, valDp1, valDp2, valDp3)
    );
  };

  const bukaModalTambah = () => {
    setEditingClient(null);
    setTanggalEvent(getTanggalHariIni());
    setNamaClient("");
    setTotalKontrakInput("");
    setDp1Tanggal("");
    setDp1NominalInput("");
    setDp2Tanggal("");
    setDp2NominalInput("");
    setDp3Tanggal("");
    setDp3NominalInput("");
    setStatusPembayaran("belum_bayar");
    setModalVisible(true);
  };

  const bukaModalEdit = (item: ClientEventItem) => {
    setEditingClient(item);
    setTanggalEvent(item.tanggal_event);
    setNamaClient(item.nama_client);
    setTotalKontrakInput(
      item.total_kontrak > 0 ? formatInputRibuan(String(item.total_kontrak)) : ""
    );
    setDp1Tanggal(item.dp1_tanggal || "");
    setDp1NominalInput(
      item.dp1_nominal > 0 ? formatInputRibuan(String(item.dp1_nominal)) : ""
    );
    setDp2Tanggal(item.dp2_tanggal || "");
    setDp2NominalInput(
      item.dp2_nominal > 0 ? formatInputRibuan(String(item.dp2_nominal)) : ""
    );
    setDp3Tanggal(item.dp3_tanggal || "");
    setDp3NominalInput(
      item.dp3_nominal > 0 ? formatInputRibuan(String(item.dp3_nominal)) : ""
    );
    setStatusPembayaran(item.status_pembayaran);
    setModalVisible(true);
  };

  const simpanClient = async () => {
    if (!tanggalEvent.trim() || tanggalEvent.trim().length < 10) {
      Alert.alert(
        "Validasi Tanggal",
        "Isi tanggal event dengan format lengkap DD/MM/YYYY."
      );
      return;
    }
    if (!namaClient.trim()) {
      Alert.alert("Validasi", "Nama client wajib diisi.");
      return;
    }

    const kontrak = parseInputRibuan(totalKontrakInput);
    const d1Nom = parseInputRibuan(dp1NominalInput);
    const d2Nom = parseInputRibuan(dp2NominalInput);
    const d3Nom = parseInputRibuan(dp3NominalInput);

    if (editingClient) {
      await db.runAsync(
        `UPDATE clients SET 
          tanggal_event = ?, nama_client = ?, total_kontrak = ?,
          dp1_tanggal = ?, dp1_nominal = ?,
          dp2_tanggal = ?, dp2_nominal = ?,
          dp3_tanggal = ?, dp3_nominal = ?,
          status_pembayaran = ?
        WHERE id = ?`,
        [
          tanggalEvent.trim(),
          namaClient.trim(),
          kontrak,
          d1Nom > 0 ? dp1Tanggal.trim() : "",
          d1Nom,
          d2Nom > 0 ? dp2Tanggal.trim() : "",
          d2Nom,
          d3Nom > 0 ? dp3Tanggal.trim() : "",
          d3Nom,
          statusPembayaran,
          editingClient.id,
        ]
      );
    } else {
      await db.runAsync(
        `INSERT INTO clients (
          tanggal_event, nama_client, total_kontrak,
          dp1_tanggal, dp1_nominal,
          dp2_tanggal, dp2_nominal,
          dp3_tanggal, dp3_nominal,
          status_pembayaran
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tanggalEvent.trim(),
          namaClient.trim(),
          kontrak,
          d1Nom > 0 ? dp1Tanggal.trim() : "",
          d1Nom,
          d2Nom > 0 ? dp2Tanggal.trim() : "",
          d2Nom,
          d3Nom > 0 ? dp3Tanggal.trim() : "",
          d3Nom,
          statusPembayaran,
        ]
      );
    }

    setModalVisible(false);
    await muatDataClient();
  };

  const hapusClient = (item: ClientEventItem) => {
    Alert.alert(
      "Hapus Data Client",
      `Yakin ingin menghapus "${item.nama_client}"? Seluruh catatan kebutuhan event milik client ini juga akan terhapus.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            await db.runAsync("DELETE FROM clients WHERE id = ?", [item.id]);
            setModalVisible(false);
            await muatDataClient();
          },
        },
      ]
    );
  };

  const totalMasukPreview =
    parseInputRibuan(dp1NominalInput) +
    parseInputRibuan(dp2NominalInput) +
    parseInputRibuan(dp3NominalInput);

  const renderBarisClient = ({ item }: { item: ClientEventItem }) => {
    const badge =
      LABEL_STATUS[item.status_pembayaran] ?? LABEL_STATUS.belum_bayar;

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
          {item.total_kontrak > 0 && (
            <Text className="text-[11px] text-slate-400 mt-0.5">
              Target Deal: {formatRupiah(item.total_kontrak)}
            </Text>
          )}
        </View>

        {/* Kolom 2: DP 1 */}
        <View className="flex-[1.2] items-center px-1">
          {item.dp1_nominal > 0 ? (
            <>
              <Text className="text-xs font-bold text-slate-800">
                {formatRupiah(item.dp1_nominal)}
              </Text>
              <Text className="text-[11px] text-slate-400 mt-0.5">
                {item.dp1_tanggal || "-"}
              </Text>
            </>
          ) : (
            <Text className="text-xs text-slate-300">-</Text>
          )}
        </View>

        {/* Kolom 3: DP 2 */}
        <View className="flex-[1.2] items-center px-1">
          {item.dp2_nominal > 0 ? (
            <>
              <Text className="text-xs font-bold text-slate-800">
                {formatRupiah(item.dp2_nominal)}
              </Text>
              <Text className="text-[11px] text-slate-400 mt-0.5">
                {item.dp2_tanggal || "-"}
              </Text>
            </>
          ) : (
            <Text className="text-xs text-slate-300">-</Text>
          )}
        </View>

        {/* Kolom 4: DP 3 */}
        <View className="flex-[1.2] items-center px-1">
          {item.dp3_nominal > 0 ? (
            <>
              <Text className="text-xs font-bold text-slate-800">
                {formatRupiah(item.dp3_nominal)}
              </Text>
              <Text className="text-[11px] text-slate-400 mt-0.5">
                {item.dp3_tanggal || "-"}
              </Text>
            </>
          ) : (
            <Text className="text-xs text-slate-300">-</Text>
          )}
        </View>

        {/* Kolom 5: Status & Total Pembayaran */}
        <View className="flex-[1.6] items-center px-1">
          <Text className="text-xs font-bold text-slate-900 mb-1">
            {formatRupiah(item.total_dibayar)}
          </Text>
          <View
            style={{ backgroundColor: badge.bg }}
            className="flex-row items-center px-2.5 py-1 rounded-full gap-1.5"
          >
            <View
              style={{ backgroundColor: badge.dot }}
              className="w-1.5 h-1.5 rounded-full"
            />
            <Text
              style={{ color: badge.fg }}
              className="text-[11px] font-bold"
              numberOfLines={1}
            >
              {badge.text}
            </Text>
          </View>
        </View>

        {/* Kolom 6: Aksi */}
        <View className="flex-[1.4] flex-row justify-center gap-1.5">
          <TouchableOpacity
            onPress={() => bukaModalEdit(item)}
            className="flex-row items-center px-2.5 py-2 rounded-lg bg-slate-100 border border-slate-200 gap-1"
          >
            <Ionicons name="create-outline" size={15} color="#334155" />
            <Text className="text-xs font-semibold text-slate-700">Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: "/kebutuhan-event",
                params: { clientId: String(item.id) },
              } as any)
            }
            className="flex-row items-center px-2.5 py-2 rounded-lg bg-blue-50 border border-blue-200 gap-1"
          >
            <Ionicons name="wallet-outline" size={15} color="#2563EB" />
            <Text className="text-xs font-semibold text-blue-600">Biaya</Text>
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
            List Client
          </Text>
          <Text className="text-sm text-slate-500 mt-0.5">
            Jadwal event client, termin DP 1–3, dan status pelunasan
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
              Tambah Client
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* KPI Ringkasan */}
      <View className="flex-row gap-3.5 mb-4">
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Client / Event
          </Text>
          <Text className="text-2xl font-bold text-slate-900">
            {ringkasan.totalClient}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Pembayaran Masuk (DP)
          </Text>
          <Text className="text-2xl font-bold text-blue-600">
            {formatRupiah(ringkasan.totalMasuk)}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Client Sudah Lunas
          </Text>
          <Text className="text-2xl font-bold text-green-600">
            {ringkasan.lunas}
          </Text>
        </View>
      </View>

      {/* Filter Status */}
      <View className="flex-row gap-2 mb-3 flex-wrap">
        {[
          { key: "semua", label: "Semua Client" },
          { key: "lunas", label: "Lunas" },
          { key: "dp", label: "Tahap DP (1–3)" },
          { key: "belum_bayar", label: "Belum Bayar" },
        ].map((tab) => {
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

      {/* Tabel List Client */}
      <View className="flex-1 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <View className="flex-row items-center bg-slate-50 py-3.5 px-5 border-b border-slate-200">
          <Text className="flex-[1.9] pr-3 text-xs font-bold text-slate-500">
            EVENT & CLIENT
          </Text>
          <Text className="flex-[1.2] text-center text-xs font-bold text-slate-500">
            DP 1
          </Text>
          <Text className="flex-[1.2] text-center text-xs font-bold text-slate-500">
            DP 2
          </Text>
          <Text className="flex-[1.2] text-center text-xs font-bold text-slate-500">
            DP 3
          </Text>
          <Text className="flex-[1.6] text-center text-xs font-bold text-slate-500">
            TOTAL & STATUS
          </Text>
          <Text className="flex-[1.4] text-center text-xs font-bold text-slate-500">
            AKSI
          </Text>
        </View>

        <FlatList
          data={dataTersaring}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderBarisClient}
          contentContainerStyle={{ flexGrow: 1 }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16 px-6">
              <Ionicons name="people-outline" size={44} color="#94A3B8" />
              <Text className="text-lg font-semibold text-slate-700 mt-3">
                Belum Ada Data Client
              </Text>
              <Text className="text-sm text-slate-500 text-center mt-1">
                Tekan tombol &quot;Tambah Client&quot; untuk mencatat jadwal
                event dan pembayaran DP 1–3.
              </Text>
            </View>
          }
        />
      </View>

      {/* MODAL: Tambah / Edit Client & Termin DP */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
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
            onPress={() => setModalVisible(false)}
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
              {/* Header Modal */}
              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-b border-slate-200">
                <View className="flex-row items-center gap-3">
                  <View className="w-10 h-10 rounded-xl bg-blue-100 items-center justify-center">
                    <Ionicons name="person-add" size={20} color="#2563EB" />
                  </View>
                  <View>
                    <Text className="text-lg font-bold text-slate-900">
                      {editingClient
                        ? "Edit Data Client & Pembayaran"
                        : "Tambah Client Baru"}
                    </Text>
                    <Text className="text-xs text-slate-500">
                      Catat jadwal event, termin DP 1–3, dan status pembayaran
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => setModalVisible(false)}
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
                {/* Section 1: Data Event & Nilai Deal */}
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  1. Identitas Event & Client
                </Text>

                <View
                  style={{
                    flexDirection: isCompact ? "column" : "row",
                    gap: 14,
                    marginBottom: 16,
                    alignItems: "flex-start",
                  }}
                >
                  <View style={{ width: isCompact ? "100%" : 320 }}>
                    <DateInputPicker
                      label="Tanggal Event"
                      value={tanggalEvent}
                      onChange={setTanggalEvent}
                    />
                  </View>

                  <View
                    style={{ flex: 1, width: isCompact ? "100%" : undefined }}
                  >
                    <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                      Nama Client / Event
                    </Text>
                    <TextInput
                      className="border border-slate-300 rounded-xl px-3.5 h-12 text-[15px] text-slate-900 bg-slate-50"
                      placeholder="Contoh: Wedding Riko & Kesia"
                      placeholderTextColor="#94A3B8"
                      value={namaClient}
                      onChangeText={setNamaClient}
                    />
                  </View>
                </View>

                <View className="mb-5">
                  <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                    Total Nilai Paket / Deal Event (Rp) — Opsional
                  </Text>
                  <View className="flex-row items-center border border-slate-300 rounded-xl px-3.5 h-12 bg-slate-50 gap-2">
                    <Text className="text-sm font-bold text-slate-500">Rp</Text>
                    <TextInput
                      className="flex-1 text-[15px] font-bold text-slate-900"
                      placeholder="Contoh: 100.000.000"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={totalKontrakInput}
                      onChangeText={(t) => handleUbahNominal("kontrak", t)}
                    />
                  </View>
                </View>

                {/* Section 2: Termin Pembayaran DP 1, DP 2, DP 3 */}
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  2. Rincian Pembayaran DP 1, DP 2 & DP 3
                </Text>

                {/* DP 1 */}
                <View className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-3">
                  <Text className="text-sm font-bold text-slate-800 mb-2.5">
                    DP 1 (Pembayaran Pertama)
                  </Text>
                  <View
                    style={{
                      flexDirection: isCompact ? "column" : "row",
                      gap: 12,
                      alignItems: "flex-start",
                    }}
                  >
                    <View style={{ width: isCompact ? "100%" : 300 }}>
                      <DateInputPicker
                        label="Tanggal Bayar DP 1"
                        value={dp1Tanggal}
                        onChange={setDp1Tanggal}
                      />
                    </View>
                    <View
                      style={{
                        flex: 1,
                        width: isCompact ? "100%" : undefined,
                      }}
                    >
                      <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                        Nominal DP 1 (Rp)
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
                          value={dp1NominalInput}
                          onChangeText={(t) => handleUbahNominal("dp1", t)}
                        />
                      </View>
                    </View>
                  </View>
                </View>

                {/* DP 2 */}
                <View className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-3">
                  <Text className="text-sm font-bold text-slate-800 mb-2.5">
                    DP 2 (Pembayaran Kedua)
                  </Text>
                  <View
                    style={{
                      flexDirection: isCompact ? "column" : "row",
                      gap: 12,
                      alignItems: "flex-start",
                    }}
                  >
                    <View style={{ width: isCompact ? "100%" : 300 }}>
                      <DateInputPicker
                        label="Tanggal Bayar DP 2"
                        value={dp2Tanggal}
                        onChange={setDp2Tanggal}
                      />
                    </View>
                    <View
                      style={{
                        flex: 1,
                        width: isCompact ? "100%" : undefined,
                      }}
                    >
                      <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                        Nominal DP 2 (Rp)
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
                          value={dp2NominalInput}
                          onChangeText={(t) => handleUbahNominal("dp2", t)}
                        />
                      </View>
                    </View>
                  </View>
                </View>

                {/* DP 3 */}
                <View className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-5">
                  <Text className="text-sm font-bold text-slate-800 mb-2.5">
                    DP 3 (Pembayaran Ketiga / Pelunasan)
                  </Text>
                  <View
                    style={{
                      flexDirection: isCompact ? "column" : "row",
                      gap: 12,
                      alignItems: "flex-start",
                    }}
                  >
                    <View style={{ width: isCompact ? "100%" : 300 }}>
                      <DateInputPicker
                        label="Tanggal Bayar DP 3"
                        value={dp3Tanggal}
                        onChange={setDp3Tanggal}
                      />
                    </View>
                    <View
                      style={{
                        flex: 1,
                        width: isCompact ? "100%" : undefined,
                      }}
                    >
                      <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                        Nominal DP 3 (Rp)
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
                          value={dp3NominalInput}
                          onChangeText={(t) => handleUbahNominal("dp3", t)}
                        />
                      </View>
                    </View>
                  </View>
                </View>

                {/* Section 3: Status Pembayaran */}
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  3. Status Pembayaran Client
                </Text>
                <View className="flex-row flex-wrap gap-2 mb-4">
                  {(
                    [
                      "belum_bayar",
                      "dp_1",
                      "dp_2",
                      "dp_3",
                      "lunas",
                    ] as StatusPembayaranClient[]
                  ).map((st) => {
                    const info = LABEL_STATUS[st];
                    const aktif = statusPembayaran === st;
                    return (
                      <TouchableOpacity
                        key={st}
                        onPress={() => setStatusPembayaran(st)}
                        style={{
                          backgroundColor: aktif ? info.dot : "#F8FAFC",
                          borderColor: aktif ? info.dot : "#CBD5E1",
                        }}
                        className="px-3.5 py-2.5 rounded-xl border"
                      >
                        <Text
                          style={{ color: aktif ? "#FFFFFF" : "#334155" }}
                          className="text-xs font-bold"
                        >
                          {info.text}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Ringkasan Total Masuk */}
                <View className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex-row justify-between items-center">
                  <Text className="text-xs font-semibold text-blue-900">
                    Akumulasi Total Pembayaran Masuk (DP 1 + DP 2 + DP 3)
                  </Text>
                  <Text className="text-base font-bold text-blue-700">
                    {formatRupiah(totalMasukPreview)}
                  </Text>
                </View>
              </ScrollView>

              {/* Footer */}
              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-t border-slate-200">
                {editingClient ? (
                  <TouchableOpacity
                    className="flex-row items-center px-3.5 h-11 rounded-xl bg-red-50 gap-1.5"
                    onPress={() => hapusClient(editingClient)}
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
                    className="px-4 h-11 rounded-xl justify-center bg-white border border-slate-300"
                    onPress={() => setModalVisible(false)}
                  >
                    <Text className="text-[15px] font-semibold text-slate-700">
                      Batal
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    className="px-5 h-11 rounded-xl justify-center bg-blue-600"
                    onPress={simpanClient}
                  >
                    <Text className="text-[15px] font-semibold text-white">
                      {editingClient ? "Simpan Perubahan" : "Simpan Client"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}