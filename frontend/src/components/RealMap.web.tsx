import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Text, View } from "react-native";

import { F, makeStyles, R, S, useTheme } from "@/src/theme";

export type RealPoint = { id: string; name: string; type: string; lat: number; lng: number; status: string };

// Web preview has no native map module; points are listed below the map area instead.
export default function RealMap(_: {
  me: { lat: number; lng: number } | null;
  points: RealPoint[];
  selected: string | null;
  onSelect: (id: string) => void;
  colorFor: (p: RealPoint) => string;
  claimRadius: number;
}) {
  const s = useStyles();
  const { colors } = useTheme();
  return (
    <View style={s.box} testID="real-map-web-fallback">
      <Ionicons name="phone-portrait" size={28} color={colors.brandSecondary} />
      <Text style={s.title}>Live street map opens on your phone</Text>
      <Text style={s.text}>The browser preview can&apos;t show the native map. Collectibles near you are listed below with live distances.</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  box: { alignSelf: "stretch", alignItems: "center", gap: S.sm, padding: S.xl, borderRadius: R.lg, backgroundColor: c.mapBase, borderWidth: 1, borderColor: c.borderStrong },
  title: { color: c.onSurface, fontFamily: F.display, fontSize: 16, textAlign: "center" },
  text: { color: c.muted, fontFamily: F.body, fontSize: 12, textAlign: "center" },
}));
