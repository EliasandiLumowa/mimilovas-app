import React, { useMemo, useState } from "react";
import {
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface DateInputPickerProps {
  label?: string;
  value: string; // Format: DD/MM/YYYY
  onChange: (newDate: string) => void;
}

const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function getJumlahHari(bulan: number, tahun: number): number {
  return new Date(tahun, bulan, 0).getDate();
}

function formatTanggal(hari: number, bulan: number, tahun: number): string {
  const dd = String(hari).padStart(2, "0");
  const mm = String(bulan).padStart(2, "0");
  return `${dd}/${mm}/${tahun}`;
}

export default function DateInputPicker({
  label = "Tanggal Event",
  value,
  onChange,
}: DateInputPickerProps) {
  const [terbuka, setTerbuka] = useState(false);

  // Parsing nilai DD/MM/YYYY saat ini untuk menyorot kolom yang aktif
  const { hariAktif, bulanAktif, tahunAktif } = useMemo(() => {
    const now = new Date();
    const parts = value.split("/");
    const d = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const y = parseInt(parts[2], 10);

    const tahunValid = !isNaN(y) && y >= 2000 && y <= 2100 ? y : now.getFullYear();
    const bulanValid = !isNaN(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1;
    const maxHari = getJumlahHari(bulanValid, tahunValid);
    const hariValid =
      !isNaN(d) && d >= 1 && d <= maxHari
        ? d
        : Math.min(now.getDate(), maxHari);

    return {
      hariAktif: hariValid,
      bulanAktif: bulanValid,
      tahunAktif: tahunValid,
    };
  }, [value]);

  const daftarHari = useMemo(() => {
    const total = getJumlahHari(bulanAktif, tahunAktif);
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }, [bulanAktif, tahunAktif]);

  const daftarTahun = useMemo(() => {
    const tahunSekarang = new Date().getFullYear();
    const mulai = tahunSekarang - 2;
    return Array.from({ length: 9 }, (_, idx) => mulai + idx);
  }, []);

  // Ketik manual dengan auto-format DD/MM/YYYY
  const handleKetikManual = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    onChange(formatted);
  };

  const pilihHari = (hariBaru: number) => {
    onChange(formatTanggal(hariBaru, bulanAktif, tahunAktif));
  };

  const pilihBulan = (bulanBaru: number) => {
    const maxHari = getJumlahHari(bulanBaru, tahunAktif);
    const hariAman = Math.min(hariAktif, maxHari);
    onChange(formatTanggal(hariAman, bulanBaru, tahunAktif));
  };

  const pilihTahun = (tahunBaru: number) => {
    const maxHari = getJumlahHari(bulanAktif, tahunBaru);
    const hariAman = Math.min(hariAktif, maxHari);
    onChange(formatTanggal(hariAman, bulanAktif, tahunBaru));
  };

  const setHariIni = () => {
    const now = new Date();
    onChange(
      formatTanggal(now.getDate(), now.getMonth() + 1, now.getFullYear())
    );
  };

  const setBesok = () => {
    const besok = new Date();
    besok.setDate(besok.getDate() + 1);
    onChange(
      formatTanggal(
        besok.getDate(),
        besok.getMonth() + 1,
        besok.getFullYear()
      )
    );
  };

  return (
    <View>
      {label ? (
        <Text className="text-[13px] font-semibold text-slate-700 mb-1.5">
          {label}
        </Text>
      ) : null}

      {/* Input Manual + Tombol Buka Pemilih */}
      <View
        style={{ borderColor: terbuka ? "#2563EB" : "#CBD5E1" }}
        className="flex-row items-center border rounded-xl pl-3 pr-1.5 h-12 bg-slate-50"
      >
        <TextInput
          className="flex-1 text-[15px] text-slate-900 font-semibold"
          placeholder="DD/MM/YYYY"
          placeholderTextColor="#94A3B8"
          keyboardType="number-pad"
          maxLength={10}
          value={value}
          onChangeText={handleKetikManual}
        />

        <TouchableOpacity
          onPress={() => setTerbuka((prev) => !prev)}
          style={{ backgroundColor: terbuka ? "#2563EB" : "#EFF6FF" }}
          className="w-9 h-9 rounded-lg items-center justify-center"
        >
          <Ionicons
            name="calendar"
            size={18}
            color={terbuka ? "#FFFFFF" : "#2563EB"}
          />
        </TouchableOpacity>
      </View>

      {/* Panel Pemilih Tanggal, Bulan & Tahun */}
      {terbuka && (
        <View className="mt-2 bg-white border border-blue-200 rounded-2xl p-3 shadow-sm">
          {/* Baris Tombol Cepat */}
          <View className="flex-row justify-between items-center pb-2.5 mb-2.5 border-b border-slate-100">
            <View className="flex-row gap-1.5">
              <TouchableOpacity
                onPress={setHariIni}
                className="px-2.5 py-1 rounded-lg bg-slate-100"
              >
                <Text className="text-xs font-semibold text-slate-700">
                  Hari Ini
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={setBesok}
                className="px-2.5 py-1 rounded-lg bg-slate-100"
              >
                <Text className="text-xs font-semibold text-slate-700">
                  Besok
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => setTerbuka(false)}
              style={{ backgroundColor: "#0F172A" }}
              className="px-3 py-1 rounded-lg"
            >
              <Text className="text-xs font-semibold text-white">Selesai</Text>
            </TouchableOpacity>
          </View>

          {/* Header 3 Kolom */}
          <View className="flex-row gap-2 mb-1.5">
            <Text className="w-16 text-center text-[11px] font-bold uppercase text-slate-400">
              Tgl
            </Text>
            <Text className="flex-1 text-center text-[11px] font-bold uppercase text-slate-400">
              Bulan
            </Text>
            <Text className="w-20 text-center text-[11px] font-bold uppercase text-slate-400">
              Tahun
            </Text>
          </View>

          {/* Isi 3 Kolom Scrollable */}
          <View className="flex-row gap-2" style={{ height: 165 }}>
            {/* Kolom 1: Tanggal */}
            <ScrollView
              style={{ width: 64 }}
              className="bg-slate-50 rounded-xl border border-slate-200 p-1"
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              {daftarHari.map((hari) => {
                const aktif = hari === hariAktif;
                return (
                  <TouchableOpacity
                    key={hari}
                    onPress={() => pilihHari(hari)}
                    style={{
                      backgroundColor: aktif ? "#2563EB" : "transparent",
                    }}
                    className="py-2 rounded-lg items-center mb-0.5"
                  >
                    <Text
                      style={{ color: aktif ? "#FFFFFF" : "#1E293B" }}
                      className="text-sm font-bold"
                    >
                      {String(hari).padStart(2, "0")}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Kolom 2: Bulan */}
            <ScrollView
              className="flex-1 bg-slate-50 rounded-xl border border-slate-200 p-1"
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              {NAMA_BULAN.map((nama, index) => {
                const nomorBulan = index + 1;
                const aktif = nomorBulan === bulanAktif;
                return (
                  <TouchableOpacity
                    key={nama}
                    onPress={() => pilihBulan(nomorBulan)}
                    style={{
                      backgroundColor: aktif ? "#2563EB" : "transparent",
                    }}
                    className="py-2 px-2.5 rounded-lg items-center mb-0.5"
                  >
                    <Text
                      style={{ color: aktif ? "#FFFFFF" : "#1E293B" }}
                      className="text-sm font-semibold"
                    >
                      {nama}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Kolom 3: Tahun */}
            <ScrollView
              style={{ width: 80 }}
              className="bg-slate-50 rounded-xl border border-slate-200 p-1"
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              {daftarTahun.map((tahun) => {
                const aktif = tahun === tahunAktif;
                return (
                  <TouchableOpacity
                    key={tahun}
                    onPress={() => pilihTahun(tahun)}
                    style={{
                      backgroundColor: aktif ? "#2563EB" : "transparent",
                    }}
                    className="py-2 rounded-lg items-center mb-0.5"
                  >
                    <Text
                      style={{ color: aktif ? "#FFFFFF" : "#1E293B" }}
                      className="text-sm font-bold"
                    >
                      {tahun}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  );
}