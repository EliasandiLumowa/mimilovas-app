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
import { CrewProfileItem, GajiEventItem } from "../database/db";
import DateInputPicker from "../components/DataInputPicker";
import {
  formatInputRibuan,
  formatRupiah,
  parseInputRibuan,
} from "../utils/format";

interface ClientFinanceSummary {
  id: number;
  tanggal_event: string;
  nama_client: string;
  total_dibayar: number;
  total_pengeluaran: number;
  total_gaji_event: number;
}

export default function GajiEventScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const params = useLocalSearchParams<{ clientId?: string }>();
  const { width, height } = useWindowDimensions();
  const isCompact = width < 768;

  const [daftarGaji, setDaftarGaji] = useState<GajiEventItem[]>([]);
  const [daftarClient, setDaftarClient] = useState<ClientFinanceSummary[]>([]);
  const [daftarCrew, setDaftarCrew] = useState<CrewProfileItem[]>([]);

  const [kataKunci, setKataKunci] = useState("");
  const [filterClientId, setFilterClientId] = useState<number | "semua">(
    "semua"
  );

  // State Modal Tambah / Edit Gaji
  const [modalVisible, setModalVisible] = useState(false);
  const [editingGaji, setEditingGaji] = useState<GajiEventItem | null>(null);

  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [dropdownClientTerbuka, setDropdownClientTerbuka] = useState(false);
  const [cariClientDropdown, setCariClientDropdown] = useState("");

  const [selectedCrewId, setSelectedCrewId] = useState<number | null>(null);
  const [dropdownCrewTerbuka, setDropdownCrewTerbuka] = useState(false);
  const [cariCrewDropdown, setCariCrewDropdown] = useState("");

  const [tanggalInput, setTanggalInput] = useState("");
  const [namaKaryawan, setNamaKaryawan] = useState("");
  const [gajiPatenInput, setGajiPatenInput] = useState("");
  const [bonPribadiInput, setBonPribadiInput] = useState("");
  const [tanggalBonInput, setTanggalBonInput] = useState("");
  const [bonusLemburInput, setBonusLemburInput] = useState("");

  const muatSemuaData = useCallback(async () => {
    const gajiRows = await db.getAllAsync<GajiEventItem>(`
      SELECT 
        g.id,
        g.client_id,
        g.crew_id,
        g.tanggal,
        c.nama_client,
        g.nama_karyawan,
        g.gaji_paten,
        g.bon_pribadi,
        g.tanggal_bon,
        g.bonus_lembur,
        g.total_gaji
      FROM gaji_event g
      INNER JOIN clients c ON g.client_id = c.id
      ORDER BY g.id DESC
    `);
    setDaftarGaji(gajiRows);

    const clientRows = await db.getAllAsync<{
      id: number;
      tanggal_event: string;
      nama_client: string;
      dp1_nominal: number;
      dp2_nominal: number;
      dp3_nominal: number;
      total_pengeluaran: number;
      total_gaji_event: number;
    }>(`
      SELECT 
        c.id,
        c.tanggal_event,
        c.nama_client,
        c.dp1_nominal,
        c.dp2_nominal,
        c.dp3_nominal,
        COALESCE((SELECT SUM(k.total_rp) FROM kebutuhan_event k WHERE k.client_id = c.id), 0) AS total_pengeluaran,
        COALESCE((SELECT SUM(g.total_gaji) FROM gaji_event g WHERE g.client_id = c.id), 0) AS total_gaji_event
      FROM clients c
      ORDER BY c.id DESC
    `);

    setDaftarClient(
      clientRows.map((c) => ({
        id: c.id,
        tanggal_event: c.tanggal_event,
        nama_client: c.nama_client,
        total_dibayar:
          (c.dp1_nominal || 0) + (c.dp2_nominal || 0) + (c.dp3_nominal || 0),
        total_pengeluaran: c.total_pengeluaran || 0,
        total_gaji_event: c.total_gaji_event || 0,
      }))
    );

    const crewRows = await db.getAllAsync<CrewProfileItem>(`
      SELECT id, nama, posisi, gaji_paten, kas_bon, tanggal_bon, 0 AS jumlah_event
      FROM crew
      ORDER BY nama ASC
    `);
    setDaftarCrew(crewRows);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      muatSemuaData();
    }, [muatSemuaData])
  );

  useEffect(() => {
    if (params.clientId) {
      const parsed = parseInt(params.clientId, 10);
      if (!isNaN(parsed)) {
        setFilterClientId(parsed);
      }
    }
  }, [params.clientId]);

  const dataTersaring = useMemo(() => {
    return daftarGaji.filter((item) => {
      const cocokClient =
        filterClientId === "semua" ? true : item.client_id === filterClientId;
      const q = kataKunci.trim().toLowerCase();
      const cocokQuery =
        !q ||
        item.nama_karyawan.toLowerCase().includes(q) ||
        item.nama_client.toLowerCase().includes(q) ||
        item.tanggal.toLowerCase().includes(q);
      return cocokClient && cocokQuery;
    });
  }, [daftarGaji, filterClientId, kataKunci]);

  const ringkasan = useMemo(() => {
    return dataTersaring.reduce(
      (acc, item) => {
        acc.jumlahData += 1;
        acc.totalPaten += item.gaji_paten;
        acc.totalBon += item.bon_pribadi;
        acc.totalLembur += item.bonus_lembur;
        acc.totalBersihGaji += item.total_gaji;
        return acc;
      },
      {
        jumlahData: 0,
        totalPaten: 0,
        totalBon: 0,
        totalLembur: 0,
        totalBersihGaji: 0,
      }
    );
  }, [dataTersaring]);

  const getTanggalHariIni = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const selectedClientObj = useMemo(() => {
    return daftarClient.find((c) => c.id === selectedClientId) ?? null;
  }, [daftarClient, selectedClientId]);

  const selectedCrewObj = useMemo(() => {
    return (
      daftarCrew.find((c) => c.id === selectedCrewId) ??
      daftarCrew.find(
        (c) => c.nama.toLowerCase() === namaKaryawan.trim().toLowerCase()
      ) ??
      null
    );
  }, [daftarCrew, selectedCrewId, namaKaryawan]);

  const daftarClientDropdown = useMemo(() => {
    const q = cariClientDropdown.trim().toLowerCase();
    if (!q) return daftarClient;
    return daftarClient.filter(
      (c) =>
        c.nama_client.toLowerCase().includes(q) ||
        c.tanggal_event.toLowerCase().includes(q)
    );
  }, [daftarClient, cariClientDropdown]);

  const daftarCrewDropdown = useMemo(() => {
    const q = cariCrewDropdown.trim().toLowerCase();
    if (!q) return daftarCrew;
    return daftarCrew.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        (c.posisi || "").toLowerCase().includes(q)
    );
  }, [daftarCrew, cariCrewDropdown]);

  // Kalkulasi Total Gaji = Gaji Paten - Bon Pribadi + Bonus Lembur
  const nilaiGajiPaten = parseInputRibuan(gajiPatenInput);
  const nilaiBonPribadi = parseInputRibuan(bonPribadiInput);
  const nilaiBonusLembur = parseInputRibuan(bonusLemburInput);
  const totalGajiPreview =
    nilaiGajiPaten - nilaiBonPribadi + nilaiBonusLembur;

  const pilihCrewDariProfile = (crew: CrewProfileItem) => {
    setSelectedCrewId(crew.id);
    setNamaKaryawan(crew.nama);
    setGajiPatenInput(
      crew.gaji_paten > 0 ? formatInputRibuan(String(crew.gaji_paten)) : ""
    );
    if ((crew.kas_bon || 0) > 0) {
      setBonPribadiInput(formatInputRibuan(String(crew.kas_bon)));
      setTanggalBonInput(crew.tanggal_bon || getTanggalHariIni());
    } else {
      setBonPribadiInput("");
      setTanggalBonInput("");
    }
    setDropdownCrewTerbuka(false);
    setCariCrewDropdown("");
  };

  const bukaModalTambah = () => {
    const defaultClient =
      filterClientId !== "semua"
        ? daftarClient.find((c) => c.id === filterClientId) ?? daftarClient[0]
        : daftarClient[0];

    setEditingGaji(null);
    setSelectedClientId(defaultClient ? defaultClient.id : null);
    setTanggalInput(
      defaultClient ? defaultClient.tanggal_event : getTanggalHariIni()
    );
    setSelectedCrewId(null);
    setNamaKaryawan("");
    setGajiPatenInput("");
    setBonPribadiInput("");
    setTanggalBonInput("");
    setBonusLemburInput("");
    setDropdownClientTerbuka(false);
    setCariClientDropdown("");
    setDropdownCrewTerbuka(false);
    setCariCrewDropdown("");
    setModalVisible(true);
  };

  const bukaModalEdit = (item: GajiEventItem) => {
    const matchedCrew =
      (item.crew_id
        ? daftarCrew.find((c) => c.id === item.crew_id)
        : undefined) ??
      daftarCrew.find(
        (c) => c.nama.toLowerCase() === item.nama_karyawan.trim().toLowerCase()
      ) ??
      null;

    setEditingGaji(item);
    setSelectedClientId(item.client_id);
    setTanggalInput(item.tanggal);
    setSelectedCrewId(matchedCrew ? matchedCrew.id : item.crew_id ?? null);
    setNamaKaryawan(item.nama_karyawan);
    setGajiPatenInput(
      item.gaji_paten > 0 ? formatInputRibuan(String(item.gaji_paten)) : ""
    );
    setBonPribadiInput(
      item.bon_pribadi > 0 ? formatInputRibuan(String(item.bon_pribadi)) : ""
    );
    setTanggalBonInput(item.tanggal_bon || "");
    setBonusLemburInput(
      item.bonus_lembur > 0 ? formatInputRibuan(String(item.bonus_lembur)) : ""
    );
    setDropdownClientTerbuka(false);
    setCariClientDropdown("");
    setDropdownCrewTerbuka(false);
    setCariCrewDropdown("");
    setModalVisible(true);
  };

  const handleUbahBonPribadi = (raw: string) => {
    const formatted = formatInputRibuan(raw);
    setBonPribadiInput(formatted);
    if (parseInputRibuan(formatted) > 0 && !tanggalBonInput) {
      setTanggalBonInput(getTanggalHariIni());
    }
  };

  const simpanGaji = async () => {
    if (!selectedClientId) {
      Alert.alert(
        "Pilih Client / Event",
        "Pilih Nama Client / Event dari List Client terlebih dahulu."
      );
      return;
    }
    if (!tanggalInput.trim() || tanggalInput.trim().length < 10) {
      Alert.alert(
        "Validasi Tanggal",
        "Isi tanggal dengan format lengkap DD/MM/YYYY."
      );
      return;
    }
    if (!namaKaryawan.trim()) {
      Alert.alert(
        "Pilih Crew",
        "Pilih Nama Crew dari Profile Crew terlebih dahulu."
      );
      return;
    }
    if (nilaiGajiPaten <= 0 && nilaiBonusLembur <= 0) {
      Alert.alert(
        "Validasi Nominal",
        "Masukkan nominal Gaji Paten per orang terlebih dahulu."
      );
      return;
    }
    if (nilaiBonPribadi > 0 && tanggalBonInput.trim().length < 10) {
      Alert.alert(
        "Tanggal Bon Wajib Diisi",
        "Karena terdapat potongan Bon Pribadi, isi Tanggal Bon dengan format DD/MM/YYYY."
      );
      return;
    }

    const tglBonFinal = nilaiBonPribadi > 0 ? tanggalBonInput.trim() : "";
    const targetCrewId = selectedCrewObj?.id ?? selectedCrewId ?? null;

    await db.withTransactionAsync(async () => {
      // 1. Jika sedang edit, kembalikan dulu potongan bon lama ke saldo Profile Crew
      if (editingGaji && editingGaji.crew_id && editingGaji.bon_pribadi > 0) {
        await db.runAsync(
          `UPDATE crew 
           SET kas_bon = kas_bon + ?,
               tanggal_bon = CASE WHEN tanggal_bon = '' THEN ? ELSE tanggal_bon END
           WHERE id = ?`,
          [
            editingGaji.bon_pribadi,
            editingGaji.tanggal_bon || getTanggalHariIni(),
            editingGaji.crew_id,
          ]
        );
      }

      // 2. Simpan / update data gaji event
      if (editingGaji) {
        await db.runAsync(
          `UPDATE gaji_event SET 
            client_id = ?, crew_id = ?, tanggal = ?, nama_karyawan = ?,
            gaji_paten = ?, bon_pribadi = ?, tanggal_bon = ?,
            bonus_lembur = ?, total_gaji = ?
          WHERE id = ?`,
          [
            selectedClientId,
            targetCrewId,
            tanggalInput.trim(),
            namaKaryawan.trim(),
            nilaiGajiPaten,
            nilaiBonPribadi,
            tglBonFinal,
            nilaiBonusLembur,
            totalGajiPreview,
            editingGaji.id,
          ]
        );
      } else {
        await db.runAsync(
          `INSERT INTO gaji_event (
            client_id, crew_id, tanggal, nama_karyawan,
            gaji_paten, bon_pribadi, tanggal_bon,
            bonus_lembur, total_gaji
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            selectedClientId,
            targetCrewId,
            tanggalInput.trim(),
            namaKaryawan.trim(),
            nilaiGajiPaten,
            nilaiBonPribadi,
            tglBonFinal,
            nilaiBonusLembur,
            totalGajiPreview,
          ]
        );
      }

      // 3. Potong saldo kas_bon di Profile Crew sesuai potongan bon pada event ini
      if (targetCrewId && nilaiBonPribadi > 0) {
        await db.runAsync(
          `UPDATE crew 
           SET kas_bon = MAX(0, kas_bon - ?),
               tanggal_bon = CASE WHEN (kas_bon - ?) <= 0 THEN '' ELSE tanggal_bon END
           WHERE id = ?`,
          [nilaiBonPribadi, nilaiBonPribadi, targetCrewId]
        );
      }
    });

    setModalVisible(false);
    await muatSemuaData();
  };

  const hapusGaji = (item: GajiEventItem) => {
    Alert.alert(
      "Hapus Data Gaji",
      `Hapus catatan gaji "${item.nama_karyawan}" pada event "${item.nama_client}"?`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            await db.withTransactionAsync(async () => {
              if (item.crew_id && item.bon_pribadi > 0) {
                await db.runAsync(
                  `UPDATE crew 
                   SET kas_bon = kas_bon + ?,
                       tanggal_bon = CASE WHEN tanggal_bon = '' THEN ? ELSE tanggal_bon END
                   WHERE id = ?`,
                  [
                    item.bon_pribadi,
                    item.tanggal_bon || getTanggalHariIni(),
                    item.crew_id,
                  ]
                );
              }
              await db.runAsync("DELETE FROM gaji_event WHERE id = ?", [
                item.id,
              ]);
            });
            setModalVisible(false);
            await muatSemuaData();
          },
        },
      ]
    );
  };

  const renderBarisGaji = ({ item }: { item: GajiEventItem }) => {
    return (
      <View className="flex-row items-center py-3.5 px-4 border-b border-slate-100 bg-white">
        {/* 1. Tanggal */}
        <View className="flex-[1.1] pr-2">
          <Text className="text-xs font-semibold text-slate-700">
            {item.tanggal}
          </Text>
        </View>

        {/* 2. Nama Client / Event */}
        <View className="flex-[1.7] pr-2">
          <Text className="text-xs font-bold text-blue-600" numberOfLines={2}>
            {item.nama_client}
          </Text>
        </View>

        {/* 3. Nama */}
        <View className="flex-[1.5] pr-2">
          <Text className="text-sm font-bold text-slate-900">
            {item.nama_karyawan}
          </Text>
        </View>

        {/* 4. Gaji Paten per orang */}
        <View className="flex-[1.3] items-end pr-2">
          <Text className="text-xs font-semibold text-slate-800">
            {formatRupiah(item.gaji_paten)}
          </Text>
        </View>

        {/* 5. (-) Bon pribadi (Tanggal Bon) */}
        <View className="flex-[1.4] items-end pr-2">
          {item.bon_pribadi > 0 ? (
            <>
              <Text className="text-xs font-bold text-red-600">
                - {formatRupiah(item.bon_pribadi)}
              </Text>
              <Text className="text-[10px] text-slate-400 mt-0.5">
                Bon: {item.tanggal_bon || "-"}
              </Text>
            </>
          ) : (
            <Text className="text-xs text-slate-300">-</Text>
          )}
        </View>

        {/* 6. Bonus Lembur */}
        <View className="flex-[1.2] items-end pr-2">
          {item.bonus_lembur > 0 ? (
            <Text className="text-xs font-bold text-emerald-600">
              + {formatRupiah(item.bonus_lembur)}
            </Text>
          ) : (
            <Text className="text-xs text-slate-300">-</Text>
          )}
        </View>

        {/* 7. Total */}
        <View className="flex-[1.4] items-end pr-2">
          <View className="bg-blue-50 px-2.5 py-1 rounded-lg">
            <Text className="text-xs font-bold text-blue-700">
              {formatRupiah(item.total_gaji)}
            </Text>
          </View>
        </View>

        {/* 8. Aksi */}
        <View className="w-20 flex-row justify-center gap-1.5">
          <TouchableOpacity
            onPress={() => bukaModalEdit(item)}
            className="p-2 rounded-lg bg-slate-100 border border-slate-200"
          >
            <Ionicons name="create-outline" size={15} color="#334155" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => hapusGaji(item)}
            className="p-2 rounded-lg bg-red-50 border border-red-100"
          >
            <Ionicons name="trash-outline" size={15} color="#DC2626" />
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
            Gaji Event
          </Text>
          <Text className="text-sm text-slate-500 mt-0.5">
            Pilih event & kru dari Profile Crew, gaji paten dan kas bon otomatis
            mengikuti
          </Text>
        </View>

        <View className="flex-row items-center gap-3 flex-wrap">
          <View className="flex-row items-center bg-white rounded-xl px-3 h-11 w-60 border border-slate-200 gap-2">
            <Ionicons name="search" size={18} color="#64748B" />
            <TextInput
              className="flex-1 text-[15px] text-slate-900"
              placeholder="Cari nama / event / tgl..."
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
              Input Gaji
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* KPI Ringkasan */}
      <View className="flex-row gap-3.5 mb-4">
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Penerima Fee
          </Text>
          <Text className="text-2xl font-bold text-slate-900">
            {ringkasan.jumlahData} Orang
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Potongan Bon Pribadi
          </Text>
          <Text className="text-xl font-bold text-red-600">
            - {formatRupiah(ringkasan.totalBon)}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Gaji Dibayarkan
          </Text>
          <Text className="text-xl font-bold text-blue-600">
            {formatRupiah(ringkasan.totalBersihGaji)}
          </Text>
        </View>
      </View>

      {/* Filter Per Event */}
      <View className="mb-3">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          <TouchableOpacity
            onPress={() => setFilterClientId("semua")}
            style={{
              backgroundColor:
                filterClientId === "semua" ? "#0F172A" : "#FFFFFF",
              borderColor: filterClientId === "semua" ? "#0F172A" : "#E2E8F0",
            }}
            className="px-4 py-2 rounded-lg border"
          >
            <Text
              style={{
                color: filterClientId === "semua" ? "#FFFFFF" : "#475569",
              }}
              className="text-xs font-semibold"
            >
              Semua Event ({daftarGaji.length})
            </Text>
          </TouchableOpacity>

          {daftarClient.map((c) => {
            const aktif = filterClientId === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                onPress={() => setFilterClientId(c.id)}
                style={{
                  backgroundColor: aktif ? "#0F172A" : "#FFFFFF",
                  borderColor: aktif ? "#0F172A" : "#E2E8F0",
                }}
                className="px-3.5 py-2 rounded-lg border"
              >
                <Text
                  style={{ color: aktif ? "#FFFFFF" : "#475569" }}
                  className="text-xs font-semibold"
                >
                  {c.nama_client} ({c.tanggal_event})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Tabel Gaji */}
      <View className="flex-1 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <View className="flex-row items-center bg-slate-50 py-3.5 px-4 border-b border-slate-200">
          <Text className="flex-[1.1] pr-2 text-[11px] font-bold text-slate-500">
            TANGGAL
          </Text>
          <Text className="flex-[1.7] pr-2 text-[11px] font-bold text-slate-500">
            NAMA CLIENT/EVENT
          </Text>
          <Text className="flex-[1.5] pr-2 text-[11px] font-bold text-slate-500">
            NAMA
          </Text>
          <Text className="flex-[1.3] text-right pr-2 text-[11px] font-bold text-slate-500">
            GAJI PATEN
          </Text>
          <Text className="flex-[1.4] text-right pr-2 text-[11px] font-bold text-slate-500">
            (-) BON PRIBADI
          </Text>
          <Text className="flex-[1.2] text-right pr-2 text-[11px] font-bold text-slate-500">
            LEMBUR
          </Text>
          <Text className="flex-[1.4] text-right pr-2 text-[11px] font-bold text-slate-500">
            TOTAL
          </Text>
          <Text className="w-20 text-center text-[11px] font-bold text-slate-500">
            AKSI
          </Text>
        </View>

        <FlatList
          data={dataTersaring}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderBarisGaji}
          contentContainerStyle={{ flexGrow: 1 }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16 px-6">
              <Ionicons name="cash-outline" size={44} color="#94A3B8" />
              <Text className="text-lg font-semibold text-slate-700 mt-3">
                Belum Ada Data Gaji Event
              </Text>
              <Text className="text-sm text-slate-500 text-center mt-1">
                Tekan tombol &quot;Input Gaji&quot;, pilih event dan nama kru
                dari Profile Crew.
              </Text>
            </View>
          }
        />
      </View>

      {/* MODAL: Input / Edit Gaji Event */}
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
                width: isCompact ? width - 32 : 720,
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
                    <Ionicons name="cash" size={20} color="#2563EB" />
                  </View>
                  <View>
                    <Text className="text-lg font-bold text-slate-900">
                      {editingGaji ? "Edit Gaji Event" : "Input Gaji Event"}
                    </Text>
                    <Text className="text-xs text-slate-500">
                      Pilih Client & Nama Crew, nominal otomatis terisi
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
                {/* Section 1: Client / Event & Tanggal */}
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  1. Event & Tanggal (Terhubung ke List Client)
                </Text>

                <View
                  style={{
                    flexDirection: isCompact ? "column" : "row",
                    gap: 14,
                    marginBottom: 16,
                    alignItems: "flex-start",
                  }}
                >
                  {/* Nama Client / Event */}
                  <View
                    style={{ flex: 1, width: isCompact ? "100%" : undefined }}
                  >
                    <View className="flex-row justify-between items-center mb-1.5">
                      <Text className="text-[13px] font-semibold text-slate-700">
                        Nama Client / Event
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          setModalVisible(false);
                          router.push("/clients" as any);
                        }}
                      >
                        <Text className="text-xs font-semibold text-blue-600">
                          + List Client
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        setDropdownClientTerbuka((prev) => !prev);
                        setDropdownCrewTerbuka(false);
                      }}
                      style={{
                        borderColor: dropdownClientTerbuka
                          ? "#2563EB"
                          : "#CBD5E1",
                      }}
                      className="flex-row items-center justify-between border rounded-xl px-3.5 h-12 bg-slate-50"
                    >
                      <Text
                        className={`text-[15px] flex-1 pr-2 ${
                          selectedClientObj
                            ? "text-slate-900 font-bold"
                            : "text-slate-400"
                        }`}
                        numberOfLines={1}
                      >
                        {selectedClientObj
                          ? selectedClientObj.nama_client
                          : "Pilih client / event..."}
                      </Text>
                      <Ionicons
                        name={
                          dropdownClientTerbuka ? "chevron-up" : "chevron-down"
                        }
                        size={18}
                        color="#64748B"
                      />
                    </TouchableOpacity>

                    {dropdownClientTerbuka && (
                      <View className="mt-2 bg-white border border-blue-200 rounded-xl overflow-hidden">
                        <View className="flex-row items-center px-3 h-10 bg-slate-50 border-b border-slate-200 gap-2">
                          <Ionicons name="search" size={16} color="#64748B" />
                          <TextInput
                            className="flex-1 text-sm text-slate-900"
                            placeholder="Cari client / event..."
                            placeholderTextColor="#94A3B8"
                            value={cariClientDropdown}
                            onChangeText={setCariClientDropdown}
                          />
                        </View>
                        <ScrollView
                          style={{ maxHeight: 165 }}
                          nestedScrollEnabled
                          keyboardShouldPersistTaps="handled"
                        >
                          {daftarClientDropdown.map((c) => (
                            <TouchableOpacity
                              key={c.id}
                              onPress={() => {
                                setSelectedClientId(c.id);
                                setTanggalInput(c.tanggal_event);
                                setDropdownClientTerbuka(false);
                                setCariClientDropdown("");
                              }}
                              style={{
                                backgroundColor:
                                  selectedClientId === c.id
                                    ? "#EFF6FF"
                                    : "#FFFFFF",
                              }}
                              className="flex-row justify-between items-center px-3.5 py-2.5 border-b border-slate-100"
                            >
                              <View>
                                <Text className="text-sm font-bold text-slate-900">
                                  {c.nama_client}
                                </Text>
                                <Text className="text-[11px] text-slate-500">
                                  Tanggal Event: {c.tanggal_event}
                                </Text>
                              </View>
                              <Text className="text-xs font-bold text-blue-600">
                                DP: {formatRupiah(c.total_dibayar)}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                  </View>

                  {/* Tanggal */}
                  <View style={{ width: isCompact ? "100%" : 320 }}>
                    <DateInputPicker
                      label="Tanggal"
                      value={tanggalInput}
                      onChange={setTanggalInput}
                    />
                  </View>
                </View>

                {/* Info Saldo Event Terpilih */}
                {selectedClientObj && (
                  <View className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 mb-5 flex-row justify-between items-center flex-wrap gap-2">
                    <Text className="text-xs text-slate-700">
                      DP Masuk:{" "}
                      <Text className="font-bold text-blue-700">
                        {formatRupiah(selectedClientObj.total_dibayar)}
                      </Text>
                    </Text>
                    <Text className="text-xs text-slate-700">
                      Kebutuhan:{" "}
                      <Text className="font-bold text-amber-700">
                        {formatRupiah(selectedClientObj.total_pengeluaran)}
                      </Text>
                    </Text>
                    <Text className="text-xs text-slate-700">
                      Gaji Tercatat:{" "}
                      <Text className="font-bold text-slate-900">
                        {formatRupiah(selectedClientObj.total_gaji_event)}
                      </Text>
                    </Text>
                  </View>
                )}

                {/* Section 2: Pilih Nama Crew dari Profile Crew */}
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  2. Penerima Gaji (dari Profile Crew)
                </Text>

                <View className="mb-4">
                  <View className="flex-row justify-between items-center mb-1.5">
                    <Text className="text-[13px] font-semibold text-slate-700">
                      Pilih Nama Crew
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        setModalVisible(false);
                        router.push("/profile-crew" as any);
                      }}
                    >
                      <Text className="text-xs font-semibold text-blue-600">
                        + Kelola Profile Crew
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      setDropdownCrewTerbuka((prev) => !prev);
                      setDropdownClientTerbuka(false);
                    }}
                    style={{
                      borderColor: dropdownCrewTerbuka ? "#2563EB" : "#CBD5E1",
                    }}
                    className="flex-row items-center justify-between border rounded-xl px-3.5 h-12 bg-slate-50"
                  >
                    <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                      <Ionicons
                        name="person-outline"
                        size={18}
                        color={namaKaryawan ? "#2563EB" : "#94A3B8"}
                      />
                      <Text
                        className={`text-[15px] flex-1 ${
                          namaKaryawan
                            ? "text-slate-900 font-bold"
                            : "text-slate-400"
                        }`}
                        numberOfLines={1}
                      >
                        {namaKaryawan ||
                          "Ketuk untuk memilih nama dari Profile Crew..."}
                      </Text>
                    </View>
                    <Ionicons
                      name={dropdownCrewTerbuka ? "chevron-up" : "chevron-down"}
                      size={18}
                      color="#64748B"
                    />
                  </TouchableOpacity>

                  {/* Panel Dropdown Pencarian Crew */}
                  {dropdownCrewTerbuka && (
                    <View className="mt-2 bg-white border border-blue-200 rounded-xl overflow-hidden">
                      <View className="flex-row items-center px-3 h-10 bg-slate-50 border-b border-slate-200 gap-2">
                        <Ionicons name="search" size={16} color="#64748B" />
                        <TextInput
                          className="flex-1 text-sm text-slate-900"
                          placeholder="Cari nama crew..."
                          placeholderTextColor="#94A3B8"
                          value={cariCrewDropdown}
                          onChangeText={setCariCrewDropdown}
                        />
                        {cariCrewDropdown.length > 0 && (
                          <TouchableOpacity
                            onPress={() => setCariCrewDropdown("")}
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
                        {daftarCrewDropdown.length > 0 ? (
                          daftarCrewDropdown.map((crew) => {
                            const isSelected =
                              selectedCrewId === crew.id ||
                              namaKaryawan.toLowerCase() ===
                                crew.nama.toLowerCase();
                            const punyaBon = (crew.kas_bon || 0) > 0;

                            return (
                              <TouchableOpacity
                                key={crew.id}
                                onPress={() => pilihCrewDariProfile(crew)}
                                style={{
                                  backgroundColor: isSelected
                                    ? "#EFF6FF"
                                    : "#FFFFFF",
                                }}
                                className="flex-row justify-between items-center px-3.5 py-2.5 border-b border-slate-100"
                              >
                                <View className="flex-1 pr-2">
                                  <Text className="text-sm font-bold text-slate-900">
                                    {crew.nama}
                                  </Text>
                                  <Text className="text-[11px] text-slate-500 mt-0.5">
                                    Gaji Paten:{" "}
                                    {formatRupiah(crew.gaji_paten)}
                                    {crew.posisi ? ` • ${crew.posisi}` : ""}
                                  </Text>
                                </View>

                                <View
                                  className={`px-2.5 py-1 rounded-full ${
                                    punyaBon ? "bg-red-100" : "bg-green-100"
                                  }`}
                                >
                                  <Text
                                    className={`text-[11px] font-bold ${
                                      punyaBon
                                        ? "text-red-700"
                                        : "text-green-700"
                                    }`}
                                  >
                                    {punyaBon
                                      ? `Bon: ${formatRupiah(crew.kas_bon)}`
                                      : "Tanpa Bon"}
                                  </Text>
                                </View>
                              </TouchableOpacity>
                            );
                          })
                        ) : (
                          <View className="py-5 px-4 items-center">
                            <Text className="text-center text-xs text-slate-500 mb-2.5">
                              {daftarCrew.length === 0
                                ? "Belum ada data di Profile Crew."
                                : "Nama crew tidak ditemukan."}
                            </Text>
                            <TouchableOpacity
                              onPress={() => {
                                setModalVisible(false);
                                router.push("/profile-crew" as any);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200"
                            >
                              <Text className="text-xs font-bold text-blue-600">
                                + Tambah di Profile Crew
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </ScrollView>
                    </View>
                  )}

                  {/* Info Otomatis dari Profile Crew Terpilih */}
                  {selectedCrewObj && (
                    <View className="mt-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 flex-row justify-between items-center flex-wrap gap-2">
                      <Text className="text-xs text-slate-600">
                        Profil:{" "}
                        <Text className="font-bold text-slate-900">
                          {selectedCrewObj.nama}
                        </Text>
                      </Text>
                      <Text className="text-xs text-slate-600">
                        Gaji Paten:{" "}
                        <Text className="font-bold text-blue-700">
                          {formatRupiah(selectedCrewObj.gaji_paten)}
                        </Text>
                      </Text>
                      <Text className="text-xs text-slate-600">
                        Saldo Kas Bon:{" "}
                        <Text
                          className={`font-bold ${
                            selectedCrewObj.kas_bon > 0
                              ? "text-red-600"
                              : "text-green-700"
                          }`}
                        >
                          {formatRupiah(selectedCrewObj.kas_bon)}
                        </Text>
                      </Text>
                    </View>
                  )}
                </View>

                {/* Gaji Paten & Bonus Lembur */}
                <View
                  style={{
                    flexDirection: isCompact ? "column" : "row",
                    gap: 14,
                    marginBottom: 16,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                      Gaji Paten per Orang (Rp)
                    </Text>
                    <View className="flex-row items-center border border-slate-300 rounded-xl px-3.5 h-12 bg-slate-50 gap-2">
                      <Text className="text-sm font-bold text-slate-500">
                        Rp
                      </Text>
                      <TextInput
                        className="flex-1 text-[15px] font-bold text-slate-900"
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        value={gajiPatenInput}
                        onChangeText={(t) =>
                          setGajiPatenInput(formatInputRibuan(t))
                        }
                      />
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                      Bonus Lembur (Rp)
                    </Text>
                    <View className="flex-row items-center border border-slate-300 rounded-xl px-3.5 h-12 bg-slate-50 gap-2">
                      <Text className="text-sm font-bold text-emerald-600">
                        + Rp
                      </Text>
                      <TextInput
                        className="flex-1 text-[15px] font-bold text-slate-900"
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        value={bonusLemburInput}
                        onChangeText={(t) =>
                          setBonusLemburInput(formatInputRibuan(t))
                        }
                      />
                    </View>
                  </View>
                </View>

                {/* (-) Bon Pribadi & Tanggal Bon */}
                <View className="bg-red-50/50 p-4 rounded-2xl border border-red-200/70 mb-5">
                  <View className="flex-row justify-between items-center mb-2.5 flex-wrap gap-1">
                    <Text className="text-xs font-bold uppercase tracking-wider text-red-600">
                      Potongan (-) Bon Pribadi
                    </Text>
                    <Text className="text-[11px] text-slate-500">
                      Otomatis mengurangi saldo Kas Bon di Profile Crew
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: isCompact ? "column" : "row",
                      gap: 14,
                      alignItems: "flex-start",
                    }}
                  >
                    <View
                      style={{ flex: 1, width: isCompact ? "100%" : undefined }}
                    >
                      <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                        Nominal (-) Bon Pribadi (Rp)
                      </Text>
                      <View className="flex-row items-center border border-slate-300 rounded-xl px-3.5 h-12 bg-white gap-2">
                        <Text className="text-sm font-bold text-red-600">
                          - Rp
                        </Text>
                        <TextInput
                          className="flex-1 text-[15px] font-bold text-slate-900"
                          placeholder="0"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          value={bonPribadiInput}
                          onChangeText={handleUbahBonPribadi}
                        />
                      </View>
                    </View>

                    <View style={{ width: isCompact ? "100%" : 310 }}>
                      <DateInputPicker
                        label="Tanggal Bon"
                        value={tanggalBonInput}
                        onChange={setTanggalBonInput}
                      />
                    </View>
                  </View>
                </View>

                {/* Kartu Output Total Diterima */}
                <View
                  style={{ backgroundColor: "#0F172A" }}
                  className="rounded-2xl p-4"
                >
                  <View className="flex-row justify-between mb-1">
                    <Text className="text-xs text-slate-300">
                      Gaji Paten per Orang
                    </Text>
                    <Text className="text-xs font-bold text-white">
                      {formatRupiah(nilaiGajiPaten)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between mb-1">
                    <Text className="text-xs text-slate-300">
                      (-) Bon Pribadi{" "}
                      {tanggalBonInput ? `(${tanggalBonInput})` : ""}
                    </Text>
                    <Text className="text-xs font-bold text-red-400">
                      - {formatRupiah(nilaiBonPribadi)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between mb-2.5">
                    <Text className="text-xs text-slate-300">
                      (+) Bonus Lembur
                    </Text>
                    <Text className="text-xs font-bold text-emerald-400">
                      + {formatRupiah(nilaiBonusLembur)}
                    </Text>
                  </View>
                  <View className="border-t border-slate-700 pt-2.5 flex-row justify-between items-center">
                    <Text className="text-sm font-bold text-white">
                      Total Diterima
                    </Text>
                    <Text className="text-lg font-bold text-green-400">
                      {formatRupiah(totalGajiPreview)}
                    </Text>
                  </View>
                </View>
              </ScrollView>

              {/* Footer */}
              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-t border-slate-200">
                {editingGaji ? (
                  <TouchableOpacity
                    className="flex-row items-center px-3.5 h-11 rounded-xl bg-red-50 gap-1.5"
                    onPress={() => hapusGaji(editingGaji)}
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
                    onPress={simpanGaji}
                  >
                    <Text className="text-[15px] font-semibold text-white">
                      {editingGaji ? "Simpan Perubahan" : "Simpan Gaji"}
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