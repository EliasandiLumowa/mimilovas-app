import "../global.css";
import React, { useEffect } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Slot, usePathname, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { SQLiteProvider } from "expo-sqlite";
import { Ionicons } from "@expo/vector-icons";
import { initDatabase } from "../database/db";

export default function RootLayout() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS === "web" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          const cacheLoadedAssets = () => {
            const urls = performance
              .getEntriesByType("resource")
              .map((entry) => entry.name)
              .filter((url) => url.startsWith(window.location.origin));
            urls.push(window.location.origin + "/");
            const sw = reg.active || reg.waiting || reg.installing;
            sw?.postMessage({ type: "CACHE_ASSETS", urls });
          };

          if (reg.active) {
            cacheLoadedAssets();
          } else {
            navigator.serviceWorker.ready.then(cacheLoadedAssets);
          }
        })
        .catch(() => {});
    }
  }, []);

  const kelompokMenu = [
    {
      judul: "Inventaris & Gudang",
      items: [
        {
          label: "Stock Barang",
          subtitle: "Gudang & Ketersediaan",
          path: "/",
          icon: "cube-outline" as const,
          activeIcon: "cube" as const,
        },
        {
          label: "Stock Use",
          subtitle: "Pemakaian per Event",
          path: "/stock-use",
          icon: "layers-outline" as const,
          activeIcon: "layers" as const,
        },
      ],
    },
    {
      judul: "Keuangan & Event",
      items: [
        {
          label: "List Client",
          subtitle: "DP 1, DP 2, DP 3 & Status",
          path: "/clients",
          icon: "people-outline" as const,
          activeIcon: "people" as const,
        },
        {
          label: "Kebutuhan Event",
          subtitle: "Pengeluaran & Total Bersih",
          path: "/kebutuhan-event",
          icon: "wallet-outline" as const,
          activeIcon: "wallet" as const,
        },
        {
          label: "Profile Crew",
          subtitle: "Gaji Paten & Kas Bon",
          path: "/profile-crew",
          icon: "id-card-outline" as const,
          activeIcon: "id-card" as const,
        },
        {
          label: "Gaji Event",
          subtitle: "Fee Kru, Bon & Lembur",
          path: "/gaji",
          icon: "cash-outline" as const,
          activeIcon: "cash" as const,
        },
      ],
    },
  ];

  return (
    <SQLiteProvider databaseName="mimilovas.db" onInit={initDatabase}>
      <SafeAreaView className="flex-1 flex-row bg-slate-100">
        <View className="w-60 bg-white border-r border-slate-200 px-4 py-5 justify-between">
          <ScrollView showsVerticalScrollIndicator={false}>
            <View className="px-2 mb-6">
              <Text className="text-xs font-bold uppercase tracking-widest text-blue-600">
                Mimilovas Decoration Conceptual
              </Text>
              <Text className="text-xl font-bold text-slate-900 mt-0.5">
                Manajemen Event
              </Text>
            </View>

            {kelompokMenu.map((grup, idx) => (
              <View key={grup.judul} className={idx > 0 ? "mt-5" : ""}>
                <Text className="px-2 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {grup.judul}
                </Text>

                <View className="gap-1.5">
                  {grup.items.map((item) => {
                    const isActive = pathname === item.path;
                    return (
                      <Pressable
                        key={item.path}
                        onPress={() => router.push(item.path as any)}
                        style={{
                          backgroundColor: isActive ? "#2563EB" : "transparent",
                        }}
                        className="flex-row items-center px-3 py-3 rounded-xl gap-3"
                      >
                        <Ionicons
                          name={isActive ? item.activeIcon : item.icon}
                          size={20}
                          color={isActive ? "#FFFFFF" : "#475569"}
                        />
                        <View className="flex-1">
                          <Text
                            style={{ color: isActive ? "#FFFFFF" : "#1E293B" }}
                            className="text-[15px] font-semibold"
                          >
                            {item.label}
                          </Text>
                          <Text
                            style={{ color: isActive ? "#DBEAFE" : "#94A3B8" }}
                            className="text-[11px]"
                          >
                            {item.subtitle}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        <View className="flex-1">
          <Slot />
        </View>
      </SafeAreaView>
    </SQLiteProvider>
  );
}