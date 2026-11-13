import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Header, Screen, goBack } from '@/components/kit';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, space, type } from '@/theme';

const MIN = 4;
const MAX = 16;

export default function WaterTargetScreen() {
  const { state, update } = useStore();
  const [target, setTarget] = useState(state.waterTarget);

  const save = () => {
    update((s) => ({ ...s, waterTarget: target }));
    goBack();
  };

  return (
    <Screen footer={<Button label={S.common.save} variant="water" onPress={save} />}>
      <Header title={S.water.targetTitle} />
      <Text style={[type.dim, { marginBottom: space.xxl }]}>{S.water.targetSub}</Text>
      <View style={styles.row}>
        <Pressable
          style={[styles.round, target <= MIN && { opacity: 0.4 }]}
          disabled={target <= MIN}
          onPress={() => setTarget((t) => Math.max(MIN, t - 1))}
          accessibilityRole="button"
          accessibilityLabel={S.water.removeGlass}>
          <Ionicons name="remove" size={30} color={colors.text} />
        </Pressable>
        <View style={{ alignItems: 'center', width: 150 }}>
          <Text style={styles.value}>{target}</Text>
          <Text style={type.dim}>{S.water.glassesPerDay}</Text>
        </View>
        <Pressable
          style={[styles.round, target >= MAX && { opacity: 0.4 }]}
          disabled={target >= MAX}
          onPress={() => setTarget((t) => Math.min(MAX, t + 1))}
          accessibilityRole="button"
          accessibilityLabel={S.water.addGlass}>
          <Ionicons name="add" size={30} color={colors.text} />
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.lg },
  round: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.water, alignItems: 'center', justifyContent: 'center' },
  value: { color: colors.text, fontSize: 72, fontWeight: '900' },
});
