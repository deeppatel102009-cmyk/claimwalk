import { Ionicons } from "@react-native-vector-icons/ionicons";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, DemoTag, IconName, ScreenHeader } from "@/src/components/ui";
import { F, makeStyles, S, useTheme } from "@/src/theme";

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: "flag", title: "Sponsored challenges", text: "Businesses create step or discovery challenges (e.g. “Walk 30k steps this week”) with a funded prize pool." },
  { icon: "gift", title: "Funded rewards", text: "Partners list vouchers, discounts or products. Coins only unlock rewards the partner has paid for." },
  { icon: "location", title: "Sponsored landmarks", text: "A café or gym can appear as a map landmark. Players are never shown to partners individually." },
  { icon: "stats-chart", title: "Aggregate analytics", text: "Partners see anonymous totals (redemptions, participation) — never names, ages or locations." },
  { icon: "shield-checkmark", title: "Fraud controls", text: "Only verified (non-demo) activity qualifies; duplicate accounts and suspicious steps are reviewed before payout." },
];

const SAMPLE = [
  { name: "GreenFuel Café · Morning Walk Week", reward: "Free smoothie voucher", status: "Draft" },
  { name: "PeakFit Gym · 50k Step Sprint", reward: "1-week pass for top 100", status: "Draft" },
];

export default function Partner() {
  const s = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={s.root}>
      <ScreenHeader title="Partner dashboard" subtitle="Future concept for businesses" right={<DemoTag label="CONCEPT" />} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + S.xl }]}>
        <Text style={s.lead}>
          This is a design preview of how participating businesses could fund real rewards. It is not live: no partners are signed up and nothing here issues real products.
        </Text>
        {FEATURES.map((f) => (
          <Card key={f.title} style={s.row}>
            <Ionicons name={f.icon} size={22} color={colors.brandSecondary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.title}>{f.title}</Text>
              <Text style={s.small}>{f.text}</Text>
            </View>
          </Card>
        ))}
        <Text style={s.section}>Example sponsored campaigns (sample)</Text>
        {SAMPLE.map((c) => (
          <Card key={c.name} style={{ gap: 4 }}>
            <Text style={s.title}>{c.name}</Text>
            <Text style={s.small}>Reward: {c.reward}</Text>
            <Text style={[s.small, { color: colors.warning }]}>{c.status} · sample data</Text>
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: S.lg, gap: S.md },
  lead: { color: c.onSurfaceTertiary, fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: "row", gap: S.md, alignItems: "flex-start" },
  title: { color: c.onSurface, fontFamily: F.semi, fontSize: 15 },
  small: { color: c.muted, fontFamily: F.body, fontSize: 12, lineHeight: 17 },
  section: { color: c.onSurface, fontFamily: F.display, fontSize: 18, marginTop: S.md },
}));
