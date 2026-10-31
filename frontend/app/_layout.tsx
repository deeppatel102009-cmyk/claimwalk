import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, LogBox, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { AuthProvider, useAuth } from "@/src/auth";
import { ErrorBoundary } from "@/src/components/error-boundary";
import { queryClient } from "@/src/query-client";
import { initializeRevenueCat, SubscriptionProvider } from "@/src/revenuecat";
import { F, useTheme } from "@/src/theme";
import { ToastProvider } from "@/src/toast";

LogBox.ignoreAllLogs(true);

try {
  initializeRevenueCat();
} catch (err) {
  console.warn("RevenueCat unavailable:", err);
}

function Gate({ ready }: { ready: boolean }) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const segments = useSegments();
  const router = useRouter();
  // Explicit redirect so signed-out users always land on login, regardless of route order.
  useEffect(() => {
    if (!ready || user !== null) return;
    const first = segments[0] as string | undefined;
    if (first !== "login" && first !== "policy") router.replace("/login");
  }, [ready, user, segments, router]);
  if (!ready || user === undefined) {
    return (
      <View testID="splash-screen" style={[styles.splash, { backgroundColor: colors.surface }]}>
        <ActivityIndicator size="large" color={colors.brandPrimary} />
        <Text style={{ color: colors.muted, marginTop: 12 }}>StrideQuest</Text>
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface }, animation: "slide_from_right" }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="activity" />
        <Stack.Screen name="shop" />
        <Stack.Screen name="hq" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="family" />
        <Stack.Screen name="partner" />
        <Stack.Screen name="premium" />
        <Stack.Screen name="challenge/new" />
        <Stack.Screen name="challenge/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Screen name="policy" />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [F.display]: require("../assets/fonts/SpaceGrotesk-Bold.ttf"),
    [F.displayMed]: require("../assets/fonts/SpaceGrotesk-Medium.ttf"),
    [F.body]: require("../assets/fonts/Inter-Regular.ttf"),
    [F.semi]: require("../assets/fonts/Inter-SemiBold.ttf"),
    [F.bold]: require("../assets/fonts/Inter-Bold.ttf"),
  });
  return (
    <GestureHandlerRootView style={styles.root}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <KeyboardProvider>
            <AuthProvider>
              <SubscriptionProvider>
                <ToastProvider>
                  <StatusBar style="light" />
                  <Gate ready={loaded || !!error} />
                </ToastProvider>
              </SubscriptionProvider>
            </AuthProvider>
          </KeyboardProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  splash: { flex: 1, alignItems: "center", justifyContent: "center" },
});
