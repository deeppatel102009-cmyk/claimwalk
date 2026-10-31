import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import type { PurchasesPackage } from "react-native-purchases";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Card, DemoTag, ScreenHeader, Sheet, haptic } from "@/src/components/ui";
import { isTestStore, useSubscription } from "@/src/revenuecat";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const PERKS = [
  { icon: "ban", text: "No ads, ever — not even after matches" },
  { icon: "heart", text: "Support StrideQuest development" },
] as const;

const periodLabel = (pkg: PurchasesPackage) =>
  pkg.packageType === "ANNUAL" ? "per year" : pkg.packageType === "MONTHLY" ? "per month" : pkg.product.subscriptionPeriod ?? "";

export default function Premium() {
  const router = useRouter();
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const sub = useSubscription();
  const [selected, setSelected] = useState<PurchasesPackage | null>(null);
  const [confirm, setConfirm] = useState<PurchasesPackage | null>(null);
  const packages = sub.offerings?.current?.availablePackages ?? [];
  const pkg = selected ?? packages[0] ?? null;

  const buy = async (p: PurchasesPackage) => {
    setConfirm(null);
    try {
      await sub.purchase(p);
      haptic("success");
      toast.show(isTestStore ? "Premium active (simulated test purchase)" : "Welcome to Premium!", "success");
    } catch (e: any) {
      if (e?.userCancelled) return;
      toast.show(e?.message === "identity_not_ready" ? "Account not linked to billing yet. Try again shortly." : e?.message ?? "Purchase failed", "error");
    }
  };

  const restore = async () => {
    try {
      const info = await sub.restore();
      toast.show(info.entitlements.active.pro ? "Premium restored" : "No previous purchases found", info.entitlements.active.pro ? "success" : "info");
    } catch (e: any) {
      toast.show(e?.message ?? "Restore failed", "error");
    }
  };

  return (
    <View style={s.root}>
      <ScreenHeader title="Premium" subtitle="Ad-free subscription" right={isTestStore && sub.enabled ? <DemoTag label="TEST STORE" testID="premium-test-store-tag" /> : null} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]}>
        <View style={s.hero}>
          <View style={s.crown}>
            <Ionicons name="diamond" size={36} color={colors.onBrandPrimary} />
          </View>
          <Text style={s.title}>{sub.isSubscribed ? "You're Premium" : "Go ad-free"}</Text>
          {PERKS.map((p) => (
            <View key={p.text} style={s.perk}>
              <Ionicons name={p.icon} size={18} color={colors.brandSecondary} />
              <Text style={s.perkText}>{p.text}</Text>
            </View>
          ))}
        </View>

        {isTestStore && sub.enabled && (
          <View style={s.notice} testID="premium-simulated-notice">
            <Ionicons name="flask" size={18} color={colors.warning} />
            <Text style={s.noticeText}>Preview build: purchases go to the RevenueCat Test Store and are simulated — no real money is charged.</Text>
          </View>
        )}

        {sub.identityError && (
          <View style={[s.notice, { borderColor: colors.error }]} testID="premium-identity-error">
            <Ionicons name="alert-circle" size={18} color={colors.error} />
            <Text style={s.noticeText}>Billing account link failed: {sub.identityError}</Text>
          </View>
        )}

        {sub.isSubscribed ? (
          <Card glow style={{ gap: S.sm }} testID="premium-active-card">
            <Text style={s.body}>Premium is active. Ads are switched off.</Text>
            {sub.customerInfo?.entitlements.active.pro?.expirationDate && (
              <Text style={s.small}>Renews / expires: {new Date(sub.customerInfo.entitlements.active.pro.expirationDate).toLocaleDateString()}</Text>
            )}
            <Text style={s.small}>Manage or cancel from your App Store / Google Play subscriptions.</Text>
          </Card>
        ) : !sub.enabled ? (
          <Text style={s.unavailable} testID="premium-unavailable">
            Subscription options are unavailable right now. Please try again later.
          </Text>
        ) : sub.isLoading ? (
          <ActivityIndicator color={colors.brandPrimary} testID="premium-loading" />
        ) : packages.length === 0 ? (
          <Text style={s.unavailable} testID="premium-unavailable">
            Subscription options are unavailable right now. Please try again later.
          </Text>
        ) : (
          <>
            {packages.map((p) => (
              <Pressable key={p.identifier} testID={`premium-package-${p.identifier}`} onPress={() => setSelected(p)} style={[s.pkg, pkg?.identifier === p.identifier && s.pkgOn]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.body}>{p.packageType === "ANNUAL" ? "Annual" : p.packageType === "MONTHLY" ? "Monthly" : p.product.title}</Text>
                  <Text style={s.small}>{p.product.description || "Ad-free StrideQuest"}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={s.price}>{p.product.priceString}</Text>
                  <Text style={s.small}>{periodLabel(p)}</Text>
                </View>
              </Pressable>
            ))}
            <Button
              testID="premium-subscribe-button"
              label={pkg ? `Subscribe · ${pkg.product.priceString}` : "Subscribe"}
              icon="diamond"
              disabled={!pkg || !sub.identityReady}
              loading={sub.isPurchasing}
              onPress={() => pkg && (isTestStore ? setConfirm(pkg) : buy(pkg))}
            />
            {!sub.identityReady && !sub.identityError && <Text style={s.small}>Linking your account to billing…</Text>}
          </>
        )}

        <Button testID="premium-restore-button" label="Restore purchases" icon="refresh" variant="ghost" loading={sub.isRestoring} disabled={!sub.enabled} onPress={restore} />
        <Text style={s.small}>Subscriptions auto-renew until cancelled in your store account. Payment is handled by Apple / Google via RevenueCat.</Text>
        <View style={s.legalRow}>
          <Pressable testID="premium-privacy-link" onPress={() => router.push({ pathname: "/policy", params: { doc: "privacy" } })} hitSlop={10}>
            <Text style={s.legal}>Privacy Policy</Text>
          </Pressable>
          <Pressable testID="premium-terms-link" onPress={() => router.push({ pathname: "/policy", params: { doc: "terms" } })} hitSlop={10}>
            <Text style={s.legal}>Terms of Use</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Sheet visible={!!confirm} onClose={() => setConfirm(null)} testID="premium-confirm-sheet">
        <Text style={s.title}>Confirm test purchase</Text>
        <Text style={s.small}>
          This is a simulated Test Store purchase of {confirm?.product.priceString} {confirm ? periodLabel(confirm) : ""}. No real payment will be made.
        </Text>
        <Button testID="premium-confirm-button" label="Confirm (simulated)" onPress={() => confirm && buy(confirm)} />
        <Button testID="premium-cancel-button" label="Cancel" variant="secondary" onPress={() => setConfirm(null)} />
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.md },
  hero: { alignItems: "center", gap: S.sm, paddingVertical: S.md },
  crown: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center", shadowColor: c.brandPrimary, shadowOpacity: 0.8, shadowRadius: 20, elevation: 8 },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 24 },
  perk: { flexDirection: "row", alignItems: "center", gap: S.sm, alignSelf: "stretch" },
  perkText: { color: c.onSurfaceTertiary, fontFamily: F.semi, fontSize: 14, flex: 1 },
  notice: { flexDirection: "row", gap: S.sm, padding: S.md, borderRadius: R.md, backgroundColor: "rgba(245,158,11,0.08)", borderWidth: 1, borderColor: "rgba(245,158,11,0.4)" },
  noticeText: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 12, flex: 1 },
  pkg: { flexDirection: "row", alignItems: "center", gap: S.md, backgroundColor: c.card, borderRadius: R.md, padding: S.lg, borderWidth: 1, borderColor: c.border },
  pkgOn: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  body: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12 },
  price: { color: c.coin, fontFamily: F.display, fontSize: 18 },
  unavailable: { color: c.muted, fontFamily: F.semi, fontSize: 14, textAlign: "center", padding: S.lg },
  legalRow: { flexDirection: "row", justifyContent: "center", gap: S.xl, paddingVertical: S.sm },
  legal: { color: c.brandSecondary, fontFamily: F.semi, fontSize: 13, textDecorationLine: "underline" },
}));
