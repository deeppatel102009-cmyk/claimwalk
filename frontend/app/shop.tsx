import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, newRequestId } from "@/src/api";
import { Button, DemoTag, EmptyView, ErrorView, LoadingView, Pill, ScreenHeader, Sheet, haptic } from "@/src/components/ui";
import { fmt, useAct, useApi } from "@/src/hooks";
import { F, makeStyles, R, S, useTheme } from "@/src/theme";
import { useToast } from "@/src/toast";

const AVAIL: Record<string, string> = {
  available: "Available",
  owned: "Owned",
  level_locked: "Level locked",
  out_of_stock: "Out of stock",
  unavailable: "Unavailable in demo",
};

export default function Shop() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const q = useApi<any>(["shop"], "/shop");
  const [cat, setCat] = useState("virtual");
  const [sel, setSel] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const reqId = useRef<string>(newRequestId());
  const redeem = useAct(
    (item_id: string) => api("/shop/redeem", { method: "POST", body: { item_id, request_id: reqId.current } }),
    (r) => {
      haptic("success");
      reqId.current = newRequestId();
      setResult(r.record);
      toast.show(`Redeemed ${r.record.name}`, "success");
    },
  );
  const items = useMemo(() => (q.data?.items ?? []).filter((i: any) => i.category === cat), [q.data, cat]);
  const colW = (Math.min(width, 640) - S.lg * 2 - S.md) / 2;

  const openItem = (it: any) => {
    reqId.current = newRequestId();
    setResult(null);
    setSel(it);
  };

  return (
    <View style={s.root}>
      <ScreenHeader
        title="Rewards shop"
        subtitle="Spend earned coins"
        right={q.data ? <Pill testID="shop-coin-balance" icon="logo-bitcoin" color={colors.coin} label={fmt(q.data.coins)} /> : null}
      />
      <View style={s.chipRowWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
          {(q.data?.categories ?? []).map((c: any) => (
            <Pressable key={c.id} testID={`shop-cat-${c.id}`} onPress={() => setCat(c.id)} style={[s.chip, cat === c.id && s.chipOn]}>
              <Text style={s.chipText}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {q.isLoading ? (
        <LoadingView label="Loading catalog…" />
      ) : q.isError || !q.data ? (
        <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} />
      ) : (
        <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]}>
          {cat !== "virtual" && (
            <View style={s.notice} testID="shop-demo-notice">
              <Ionicons name="information-circle" size={18} color={colors.warning} />
              <Text style={s.noticeText}>
                Demo items only. No real products, gift cards, cash or memberships are issued — there is no verified partner or supplier yet. Redeeming creates a mock voucher code.
              </Text>
            </View>
          )}
          {items.length === 0 ? (
            <EmptyView icon="bag-outline" text="Shop inventory empty" />
          ) : (
            <View style={s.grid}>
              {items.map((it: any) => (
                <Pressable key={it.id} testID={`shop-item-${it.id}`} onPress={() => openItem(it)} style={[s.item, { width: colW }]}>
                  <View style={s.imgBox}>
                    {it.image ? (
                      <Image source={{ uri: it.image }} style={s.img} contentFit="cover" transition={200} />
                    ) : (
                      <View style={[s.img, { alignItems: "center", justifyContent: "center", backgroundColor: colors.brandTertiary }]}>
                        <Ionicons name={it.icon} size={42} color={it.frame_color ?? colors.brandSecondary} />
                      </View>
                    )}
                    <LinearGradient colors={["transparent", colors.card]} style={s.scrim} />
                    {it.is_demo && (
                      <View style={s.tagPos}>
                        <DemoTag label="DEMO ITEM" />
                      </View>
                    )}
                  </View>
                  <View style={s.itemBody}>
                    <Text style={s.itemName} numberOfLines={2}>
                      {it.name}
                    </Text>
                    <View style={s.priceRow}>
                      <Ionicons name="logo-bitcoin" size={14} color={colors.coin} />
                      <Text style={s.price}>{fmt(it.cost)}</Text>
                    </View>
                    <Text style={[s.avail, it.availability === "available" ? { color: colors.brandSecondary } : null]}>
                      {AVAIL[it.availability]}
                      {it.stock !== null && it.availability === "available" ? ` · ${it.stock_left} left` : ""}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}

          {q.data.redemptions.length > 0 && (
            <View style={{ gap: S.sm, marginTop: S.lg }}>
              <Text style={s.section}>My mock vouchers</Text>
              {q.data.redemptions.map((r: any) => (
                <View key={r.id} style={s.voucher} testID={`voucher-${r.id}`}>
                  <Ionicons name="ticket" size={18} color={colors.warning} />
                  <Text style={[s.itemName, { flex: 1 }]}>{r.name}</Text>
                  <Text style={s.code}>{r.mock_code}</Text>
                </View>
              ))}
            </View>
          )}

          <Pressable testID="shop-partner-link" onPress={() => router.push("/partner")} style={s.partner}>
            <Ionicons name="briefcase" size={20} color={colors.brandSecondary} />
            <Text style={[s.itemName, { flex: 1 }]}>Are you a business? See the partner dashboard concept</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        </ScrollView>
      )}

      <Sheet visible={!!sel} onClose={() => setSel(null)} testID="shop-item-sheet">
        {sel && (
          <>
            <View style={s.rowBetween}>
              <Text style={s.sheetTitle}>{sel.name}</Text>
              {sel.is_demo && <DemoTag label="DEMO" />}
            </View>
            <Text style={s.small}>{sel.requirements}</Text>
            <View style={s.metaRow}>
              <Text style={s.meta}>Cost: {fmt(sel.cost)} coins</Text>
              <Text style={s.meta}>Min level: {sel.min_level}</Text>
              <Text style={s.meta}>Your coins: {fmt(q.data?.coins ?? 0)}</Text>
            </View>
            {result ? (
              <View style={s.resultBox} testID="shop-redeem-result">
                <Ionicons name="checkmark-circle" size={28} color={colors.brandPrimary} />
                <Text style={s.itemName}>{result.kind === "real" ? "Mock voucher issued" : "Added to your inventory"}</Text>
                {result.mock_code && <Text style={s.code}>{result.mock_code} — not redeemable (demo)</Text>}
                <Button testID="shop-sheet-done" label="Done" onPress={() => setSel(null)} style={{ alignSelf: "stretch" }} />
              </View>
            ) : (
              <Button
                testID="shop-redeem-button"
                label={
                  sel.availability !== "available"
                    ? AVAIL[sel.availability]
                    : (q.data?.coins ?? 0) < sel.cost
                      ? `Need ${fmt(sel.cost - (q.data?.coins ?? 0))} more coins`
                      : `Redeem for ${fmt(sel.cost)} coins`
                }
                icon="bag-check"
                disabled={sel.availability !== "available" || (q.data?.coins ?? 0) < sel.cost}
                loading={redeem.isPending}
                onPress={() => redeem.mutate(sel.id)}
              />
            )}
          </>
        )}
      </Sheet>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  chipRowWrap: { height: 56, borderBottomWidth: 1, borderBottomColor: c.border },
  chipRow: { gap: S.sm, paddingHorizontal: S.lg, alignItems: "center" },
  chip: { height: 36, paddingHorizontal: S.lg, borderRadius: R.pill, borderWidth: 1, borderColor: c.borderStrong, justifyContent: "center", backgroundColor: c.card, flexShrink: 0 },
  chipOn: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  chipText: { color: c.onSurface, fontFamily: F.semi, fontSize: 13 },
  content: { padding: S.lg, gap: S.md },
  notice: { flexDirection: "row", gap: S.sm, padding: S.md, borderRadius: R.md, backgroundColor: "rgba(245,158,11,0.08)", borderWidth: 1, borderColor: "rgba(245,158,11,0.4)" },
  noticeText: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 12, flex: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: S.md },
  item: { backgroundColor: c.card, borderRadius: R.lg, overflow: "hidden", borderWidth: 1, borderColor: c.border },
  imgBox: { height: 110 },
  img: { width: "100%", height: "100%" },
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: 50 },
  tagPos: { position: "absolute", top: 8, left: 8 },
  itemBody: { padding: S.md, gap: 4 },
  itemName: { color: c.onSurface, fontFamily: F.semi, fontSize: 14 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  price: { color: c.coin, fontFamily: F.display, fontSize: 15 },
  avail: { color: c.muted, fontFamily: F.body, fontSize: 11 },
  section: { color: c.onSurface, fontFamily: F.display, fontSize: 18 },
  voucher: { flexDirection: "row", alignItems: "center", gap: S.sm, backgroundColor: c.card, borderRadius: R.md, padding: S.md, borderWidth: 1, borderColor: c.border },
  code: { color: c.warning, fontFamily: F.display, fontSize: 13 },
  partner: { flexDirection: "row", alignItems: "center", gap: S.md, padding: S.md, borderRadius: R.md, borderWidth: 1, borderColor: c.borderStrong, marginTop: S.lg },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: S.sm },
  sheetTitle: { color: c.onSurface, fontFamily: F.display, fontSize: 20, flex: 1 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 13 },
  metaRow: { gap: 4 },
  meta: { color: c.onSurfaceTertiary, fontFamily: F.semi, fontSize: 13 },
  resultBox: { alignItems: "center", gap: S.sm },
}));
