import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useEffect, useRef } from "react";
import { Platform, StyleSheet, View } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";

import { useTheme } from "@/src/theme";

export type RealPoint = { id: string; name: string; type: string; lat: number; lng: number; status: string };
type Props = {
  me: { lat: number; lng: number } | null;
  points: RealPoint[];
  selected: string | null;
  onSelect: (id: string) => void;
  colorFor: (p: RealPoint) => string;
  claimRadius: number;
};

const ICON: Record<string, any> = { crystal: "diamond", relic: "hourglass", chest: "cube", landmark: "flag" };

export default function RealMap({ me, points, selected, onSelect, colorFor, claimRadius }: Props) {
  const { colors } = useTheme();
  const ref = useRef<MapView>(null);
  const centered = useRef(false);

  useEffect(() => {
    if (me && !centered.current) {
      centered.current = true;
      ref.current?.animateToRegion({ latitude: me.lat, longitude: me.lng, latitudeDelta: 0.008, longitudeDelta: 0.008 }, 600);
    }
  }, [me]);

  return (
    <View style={styles.wrap} testID="real-map">
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        showsUserLocation
        showsMyLocationButton={Platform.OS === "android"}
        userInterfaceStyle="dark"
        initialRegion={me ? { latitude: me.lat, longitude: me.lng, latitudeDelta: 0.008, longitudeDelta: 0.008 } : undefined}
      >
        {me && <Circle center={{ latitude: me.lat, longitude: me.lng }} radius={claimRadius} strokeColor={colors.xp} fillColor="rgba(96,165,250,0.15)" />}
        {points.map((p) => (
          <Marker key={p.id} coordinate={{ latitude: p.lat, longitude: p.lng }} onPress={() => onSelect(p.id)} tracksViewChanges={false}>
            <View
              style={[
                styles.marker,
                { backgroundColor: colorFor(p), shadowColor: colorFor(p), borderColor: selected === p.id ? colors.onSurface : "transparent" },
              ]}
            >
              <Ionicons name={p.status === "claimed" ? "checkmark" : ICON[p.type]} size={14} color={colors.surface} />
            </View>
          </Marker>
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 380, borderRadius: 20, overflow: "hidden", alignSelf: "stretch" },
  marker: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 2, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 5 },
});
