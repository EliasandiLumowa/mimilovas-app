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
import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { Ionicons } from "@expo/vector-icons";
import { CrewProfileItem } from "../database/db";
import DateInputPicker from "../components/DataInputPicker";
import {
  formatInputRibuan,
  formatRupiah,
  parseInputRibuan,
} from "../utils/format";

export default function ProfileCrewScreen() {
  const db = useSQLiteContext();
  const { width, height } = useWindowDimensions();
  const isCompact = width < 768;

  const [daftarCrew, setDaftarCrew] = useState<CrewProfileItem[]>([]);
  const [kataKunci, setKataKunci] = useState("");
  const [filterBon, setFilterBon] = useState<"semua" | "ada_bon">("semua");

  // State Modal Tambah / Edit Profile Crew
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCrew, setEditingCrew] = useState<CrewProfileItem | null>(null);

  const [namaInput, setNamaInput] = useState("");
  const [posisiInput, setPosisiInput] = useState("");
  const [gajiPatenInput, setGajiPatenInput] = useState("");
  const [kasBonInput, setKasBonInput] = useState("");
  const [tanggalBonInput, setTanggalBonInput] = useState("");

  // State Modal Cepat Tambah Kas Bon
  const [modalTambahBonVisible, setModalTambahBonVisible] = useState(false);
  const [targetCrewBon, setTargetCrewBon] = useState<CrewProfileItem | null>(
    null
  );
  const [nominalTambahBon, setNominalTambahBon] = useState("");
  const [tanggalTambahBon, setTanggalTambahBon] = useState("");

  const muatDataCrew = useCallback(async () => {
    const rows = await db.getAllAsync<CrewProfileItem>(`
      SELECT 
        cr.id,
        cr.nama,
        cr.posisi,
        cr.gaji_paten,
        cr.kas_bon,
        cr.tanggal_bon,
        COALESCE((SELECT COUNT(g.id) FROM gaji_event g WHERE g.crew_id = cr.id OR g.nama_karyawan = cr.nama), 0) AS jumlah_event
      FROM crew cr
      ORDER BY cr.nama ASC
    `);
    setDaftarCrew(rows);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      muatDataCrew();
    }, [muatDataCrew])
  );

  const getTanggalHariIni = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const dataTersaring = useMemo(() => {
    return daftarCrew.filter((item) => {
      const cocokFilter =
        filterBon === "semua" ? true : (item.kas_bon || 0) > 0;
      const q = kataKunci.trim().toLowerCase();
      const cocokQuery =
        !q ||
        item.nama.toLowerCase().includes(q) ||
        (item.posisi || "").toLowerCase().includes(q);
      return cocokFilter && cocokQuery;
    });
  }, [daftarCrew, filterBon, kataKunci]);

  const ringkasan = useMemo(() => {
    return daftarCrew.reduce(
      (acc, item) => {
        acc.totalCrew += 1;
        acc.totalKasBon += item.kas_bon || 0;
        if ((item.kas_bon || 0) > 0) acc.crewPunyaBon += 1;
        return acc;
      },
      { totalCrew: 0, totalKasBon: 0, crewPunyaBon: 0 }
    );
  }, [daftarCrew]);

  const bukaModalTambah = () => {
    setEditingCrew(null);
    setNamaInput("");
    setPosisiInput("");
    setGajiPatenInput("");
    setKasBonInput("");
    setTanggalBonInput("");
    setModalVisible(true);
  };

  const bukaModalEdit = (item: CrewProfileItem) => {
    setEditingCrew(item);
    setNamaInput(item.nama);
    setPosisiInput(item.posisi || "");
    setGajiPatenInput(
      item.gaji_paten > 0 ? formatInputRibuan(String(item.gaji_paten)) : ""
    );
    setKasBonInput(
      item.kas_bon > 0 ? formatInputRibuan(String(item.kas_bon)) : ""
    );
    setTanggalBonInput(item.tanggal_bon || "");
    setModalVisible(true);
  };

  const handleUbahKasBon = (raw: string) => {
    const formatted = formatInputRibuan(raw);
    setKasBonInput(formatted);
    if (parseInputRibuan(formatted) > 0 && !tanggalBonInput) {
      setTanggalBonInput(getTanggalHariIni());
    }
  };

  const simpanCrew = async () => {
    if (!namaInput.trim()) {
      Alert.alert("Validasi Nama", "Nama crew wajib diisi.");
      return;
    }

    const gajiPaten = parseInputRibuan(gajiPatenInput);
    const kasBon = parseInputRibuan(kasBonInput);

    if (gajiPaten <= 0) {
      Alert.alert(
        "Validasi Gaji Paten",
        "Masukkan nominal Gaji Paten per Event terlebih dahulu."
      );
      return;
    }

    if (kasBon > 0 && tanggalBonInput.trim().length < 10) {
      Alert.alert(
        "Tanggal Kas Bon",
        "Karena terdapat Kas Bon, isi Tanggal Kas Bon dengan format DD/MM/YYYY."
      );
      return;
    }

    const tglBonFinal = kasBon > 0 ? tanggalBonInput.trim() : "";

    if (editingCrew) {
      await db.runAsync(
        `UPDATE crew SET 
          nama = ?, posisi = ?, gaji_paten = ?, kas_bon = ?, tanggal_bon = ?
        WHERE id = ?`,
        [
          namaInput.trim(),
          posisiInput.trim(),
          gajiPaten,
          kasBon,
          tglBonFinal,
          editingCrew.id,
        ]
      );
    } else {
      await db.runAsync(
        `INSERT INTO crew (nama, posisi, gaji_paten, kas_bon, tanggal_bon)
         VALUES (?, ?, ?, ?, ?)`,
        [
          namaInput.trim(),
          posisiInput.trim(),
          gajiPaten,
          kasBon,
          tglBonFinal,
        ]
      );
    }

    setModalVisible(false);
    await muatDataCrew();
  };

  const bukaModalTambahBon = (item: CrewProfileItem) => {
    setTargetCrewBon(item);
    setNominalTambahBon("");
    setTanggalTambahBon(getTanggalHariIni());
    setModalTambahBonVisible(true);
  };

  const simpanTambahBon = async () => {
    if (!targetCrewBon) return;
    const tambahan = parseInputRibuan(nominalTambahBon);
    if (tambahan <= 0) {
      Alert.alert("Validasi Nominal", "Masukkan nominal tambahan kas bon.");
      return;
    }
    if (tanggalTambahBon.trim().length < 10) {
      Alert.alert(
        "Validasi Tanggal",
        "Isi tanggal kas bon dengan format DD/MM/YYYY."
      );
      return;
    }

    const saldoBaru = (targetCrewBon.kas_bon || 0) + tambahan;
    await db.runAsync(
      "UPDATE crew SET kas_bon = ?, tanggal_bon = ? WHERE id = ?",
      [saldoBaru, tanggalTambahBon.trim(), targetCrewBon.id]
    );

    setModalTambahBonVisible(false);
    await muatDataCrew();
  };

  const hapusCrew = (item: CrewProfileItem) => {
    Alert.alert(
      "Hapus Profile Crew",
      `Yakin ingin menghapus data "${item.nama}" dari Profile Crew? Riwayat gaji yang sudah tercatat tetap aman.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            await db.runAsync("DELETE FROM crew WHERE id = ?", [item.id]);
            setModalVisible(false);
            await muatDataCrew();
          },
        },
      ]
    );
  };

  const renderBarisCrew = ({ item }: { item: CrewProfileItem }) => {
    const punyaBon = (item.kas_bon || 0) > 0;

    return (
      <View className="flex-row items-center py-3.5 px-5 border-b border-slate-100 bg-white">
        {/* Kolom 1: Nama Crew & Posisi */}
        <View className="flex-[2] pr-3">
          <View className="flex-row items-center gap-2.5">
            <View className="w-9 h-9 rounded-full bg-blue-100 items-center justify-center">
              <Text className="text-sm font-bold text-blue-700">
                {item.nama.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-[15px] font-bold text-slate-900">
                {item.nama}
              </Text>
              <Text className="text-xs text-slate-400 mt-0.5">
                {item.posisi ? `${item.posisi} • ` : ""}
                {item.jumlah_event} event tercatat
              </Text>
            </View>
          </View>
        </View>

        {/* Kolom 2: Gaji Paten per Event */}
        <View className="flex-[1.5] items-end pr-3">
          <Text className="text-sm font-bold text-slate-900">
            {formatRupiah(item.gaji_paten)}
          </Text>
          <Text className="text-[11px] text-slate-400">per event</Text>
        </View>

        {/* Kolom 3: Saldo Kas Bon */}
        <View className="flex-[1.6] items-end pr-3">
          {punyaBon ? (
            <>
              <View className="bg-red-50 px-2.5 py-1 rounded-lg border border-red-100">
                <Text className="text-xs font-bold text-red-600">
                  {formatRupiah(item.kas_bon)}
                </Text>
              </View>
              <Text className="text-[10px] text-slate-400 mt-0.5">
                Tgl Bon: {item.tanggal_bon || "-"}
              </Text>
            </>
          ) : (
            <View className="bg-green-50 px-2.5 py-1 rounded-lg">
              <Text className="text-xs font-semibold text-green-700">
                Tidak Ada Bon
              </Text>
            </View>
          )}
        </View>

        {/* Kolom 4: Aksi */}
        <View className="flex-[1.7] flex-row justify-center items-center gap-2">
          <TouchableOpacity
            onPress={() => bukaModalTambahBon(item)}
            className="flex-row items-center px-2.5 py-2 rounded-lg bg-amber-50 border border-amber-200 gap-1"
          >
            <Ionicons name="add-circle-outline" size={15} color="#B45309" />
            <Text className="text-xs font-bold text-amber-800">Kas Bon</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => bukaModalEdit(item)}
            className="flex-row items-center px-2.5 py-2 rounded-lg bg-slate-100 border border-slate-200 gap-1"
          >
            <Ionicons name="create-outline" size={15} color="#334155" />
            <Text className="text-xs font-semibold text-slate-700">Edit</Text>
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
            Profile Crew
          </Text>
          <Text className="text-sm text-slate-500 mt-0.5">
            Master data nama kru, gaji paten per event, dan saldo kas bon aktif
          </Text>
        </View>

        <View className="flex-row items-center gap-3 flex-wrap">
          <View className="flex-row items-center bg-white rounded-xl px-3 h-11 w-60 border border-slate-200 gap-2">
            <Ionicons name="search" size={18} color="#64748B" />
            <TextInput
              className="flex-1 text-[15px] text-slate-900"
              placeholder="Cari nama crew..."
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
              Tambah Crew
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* KPI Ringkasan */}
      <View className="flex-row gap-3.5 mb-4">
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Crew Terdaftar
          </Text>
          <Text className="text-2xl font-bold text-slate-900">
            {ringkasan.totalCrew} Orang
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Crew Memiliki Kas Bon
          </Text>
          <Text className="text-2xl font-bold text-amber-600">
            {ringkasan.crewPunyaBon} Orang
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-xl p-4 border border-slate-200">
          <Text className="text-[13px] text-slate-500 font-medium mb-1">
            Total Saldo Kas Bon Aktif
          </Text>
          <Text className="text-xl font-bold text-red-600">
            {formatRupiah(ringkasan.totalKasBon)}
          </Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View className="flex-row gap-2 mb-3">
        {(
          [
            { key: "semua", label: `Semua Crew (${daftarCrew.length})` },
            {
              key: "ada_bon",
              label: `Punya Kas Bon (${ringkasan.crewPunyaBon})`,
            },
          ] as const
        ).map((tab) => {
          const aktif = filterBon === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setFilterBon(tab.key)}
              style={{
                backgroundColor: aktif ? "#0F172A" : "#FFFFFF",
                borderColor: aktif ? "#0F172A" : "#E2E8F0",
              }}
              className="px-4 py-2 rounded-lg border"
            >
              <Text
                style={{ color: aktif ? "#FFFFFF" : "#475569" }}
                className="text-xs font-semibold"
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Tabel Profile Crew */}
      <View className="flex-1 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <View className="flex-row items-center bg-slate-50 py-3.5 px-5 border-b border-slate-200">
          <Text className="flex-[2] pr-3 text-xs font-bold text-slate-500 tracking-wider">
            NAMA CREW
          </Text>
          <Text className="flex-[1.5] text-right pr-3 text-xs font-bold text-slate-500 tracking-wider">
            GAJI PATEN EVENT
          </Text>
          <Text className="flex-[1.6] text-right pr-3 text-xs font-bold text-slate-500 tracking-wider">
            KAS BON AKTIF
          </Text>
          <Text className="flex-[1.7] text-center text-xs font-bold text-slate-500 tracking-wider">
            AKSI
          </Text>
        </View>

        <FlatList
          data={dataTersaring}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderBarisCrew}
          contentContainerStyle={{ flexGrow: 1 }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16 px-6">
              <Ionicons name="id-card-outline" size={44} color="#94A3B8" />
              <Text className="text-lg font-semibold text-slate-700 mt-3">
                Belum Ada Data Profile Crew
              </Text>
              <Text className="text-sm text-slate-500 text-center mt-1">
                Tambahkan nama kru beserta gaji paten per event dan saldo kas bon
                agar otomatis muncul di menu Gaji Event.
              </Text>
            </View>
          }
        />
      </View>

      {/* MODAL 1: Tambah / Edit Profile Crew */}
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
                width: isCompact ? width - 32 : 640,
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
                    <Ionicons name="id-card" size={20} color="#2563EB" />
                  </View>
                  <View>
                    <Text className="text-lg font-bold text-slate-900">
                      {editingCrew ? "Edit Profile Crew" : "Tambah Profile Crew"}
                    </Text>
                    <Text className="text-xs text-slate-500">
                      Data otomatis terhubung ke pemilihan nama di Gaji Event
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
                <View
                  style={{
                    flexDirection: isCompact ? "column" : "row",
                    gap: 14,
                    marginBottom: 16,
                  }}
                >
                  <View style={{ flex: 1.4 }}>
                    <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                      Nama Crew
                    </Text>
                    <TextInput
                      className="border border-slate-300 rounded-xl px-3.5 h-12 text-[15px] text-slate-900 bg-slate-50"
                      placeholder="Contoh: Andi Pratama"
                      placeholderTextColor="#94A3B8"
                      value={namaInput}
                      onChangeText={setNamaInput}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                      Posisi / Tugas (Opsional)
                    </Text>
                    <TextInput
                      className="border border-slate-300 rounded-xl px-3.5 h-12 text-[15px] text-slate-900 bg-slate-50"
                      placeholder="Contoh: Dekorasi / Driver"
                      placeholderTextColor="#94A3B8"
                      value={posisiInput}
                      onChangeText={setPosisiInput}
                    />
                  </View>
                </View>

                <View className="mb-5">
                  <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                    Gaji Paten per Event (Rp)
                  </Text>
                  <View className="flex-row items-center border border-slate-300 rounded-xl px-3.5 h-12 bg-slate-50 gap-2">
                    <Text className="text-sm font-bold text-slate-500">Rp</Text>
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

                {/* Kas Bon Section */}
                <View className="bg-red-50/50 p-4 rounded-2xl border border-red-200/70">
                  <Text className="text-xs font-bold uppercase tracking-wider text-red-600 mb-2.5">
                    Saldo Kas Bon Crew (Opsional)
                  </Text>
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
                        Nominal Kas Bon (Rp)
                      </Text>
                      <View className="flex-row items-center border border-slate-300 rounded-xl px-3.5 h-12 bg-white gap-2">
                        <Text className="text-sm font-bold text-red-600">
                          Rp
                        </Text>
                        <TextInput
                          className="flex-1 text-[15px] font-bold text-slate-900"
                          placeholder="0"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          value={kasBonInput}
                          onChangeText={handleUbahKasBon}
                        />
                      </View>
                    </View>

                    <View style={{ width: isCompact ? "100%" : 280 }}>
                      <DateInputPicker
                        label="Tanggal Kas Bon"
                        value={tanggalBonInput}
                        onChange={setTanggalBonInput}
                      />
                    </View>
                  </View>
                </View>
              </ScrollView>

              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-t border-slate-200">
                {editingCrew ? (
                  <TouchableOpacity
                    className="flex-row items-center px-3.5 h-11 rounded-xl bg-red-50 gap-1.5"
                    onPress={() => hapusCrew(editingCrew)}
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
                    onPress={simpanCrew}
                  >
                    <Text className="text-[15px] font-semibold text-white">
                      {editingCrew ? "Simpan Perubahan" : "Simpan Crew"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL 2: Cepat Tambah Kas Bon */}
      <Modal
        visible={modalTambahBonVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalTambahBonVisible(false)}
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
            onPress={() => setModalTambahBonVisible(false)}
          >
            <Pressable
              style={{
                width: isCompact ? width - 32 : 480,
                backgroundColor: "#FFFFFF",
                borderRadius: 18,
                overflow: "hidden",
              }}
              onPress={() => {}}
            >
              <View className="flex-row justify-between items-center px-6 py-4 bg-slate-50 border-b border-slate-200">
                <View>
                  <Text className="text-lg font-bold text-slate-900">
                    Tambah Kas Bon Crew
                  </Text>
                  <Text className="text-xs text-blue-600 font-semibold mt-0.5">
                    {targetCrewBon?.nama} • Saldo saat ini:{" "}
                    {formatRupiah(targetCrewBon?.kas_bon || 0)}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setModalTambahBonVisible(false)}
                  className="w-9 h-9 rounded-full bg-slate-200 items-center justify-center"
                >
                  <Ionicons name="close" size={20} color="#475569" />
                </TouchableOpacity>
              </View>

              <View className="p-6 gap-4">
                <View>
                  <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
                    Nominal Tambahan Kas Bon (Rp)
                  </Text>
                  <View className="flex-row items-center border border-slate-300 rounded-xl px-3.5 h-12 bg-slate-50 gap-2">
                    <Text className="text-sm font-bold text-red-600">
                      + Rp
                    </Text>
                    <TextInput
                      className="flex-1 text-[15px] font-bold text-slate-900"
                      placeholder="0"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      value={nominalTambahBon}
                      onChangeText={(t) =>
                        setNominalTambahBon(formatInputRibuan(t))
                      }
                    />
                  </View>
                </View>

                <DateInputPicker
                  label="Tanggal Pengambilan Bon"
                  value={tanggalTambahBon}
                  onChange={setTanggalTambahBon}
                />

                <View className="bg-slate-900 rounded-xl p-3.5 flex-row justify-between items-center">
                  <Text className="text-xs text-slate-300">
                    Total Saldo Kas Bon Baru
                  </Text>
                  <Text className="text-base font-bold text-amber-400">
                    {formatRupiah(
                      (targetCrewBon?.kas_bon || 0) +
                        parseInputRibuan(nominalTambahBon)
                    )}
                  </Text>
                </View>
              </View>

              <View className="flex-row justify-end gap-2.5 px-6 py-4 bg-slate-50 border-t border-slate-200">
                <TouchableOpacity
                  className="px-4 h-11 rounded-xl justify-center bg-white border border-slate-300"
                  onPress={() => setModalTambahBonVisible(false)}
                >
                  <Text className="text-[15px] font-semibold text-slate-700">
                    Batal
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  className="px-5 h-11 rounded-xl justify-center bg-amber-600"
                  onPress={simpanTambahBon}
                >
                  <Text className="text-[15px] font-semibold text-white">
                    Simpan Kas Bon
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