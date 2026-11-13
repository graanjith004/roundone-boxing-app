import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { goBack } from '@/components/kit';
import { glassesToday, useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, space } from '@/theme';

export default function WaterScreen() {
  const { state, setWater } = useStore();
  const glasses = glassesToday(state);
  const fraction = Math.min(1, glasses / state.waterTarget);
  const percent = Math.round((glasses / state.waterTarget) * 100);

  // Animated water level, plus a gentle bob so the surface never looks frozen.
  const [level] = useState(() => new Animated.Value(fraction));
  const [bob] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(level, { toValue: fraction, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [fraction, level]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        Animated.timing(bob, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);

  const height = level.interpolate({ inputRange: [0, 1], outputRange: ['6%', '100%'] });
  const surface = bob.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] });

  return (
    <View style={styles.screen}>
      <Animated.View style={[styles.water, { height }]}>
        <Animated.View style={[styles.surface, { transform: [{ translateY: surface }, { scaleX: 1.6 }] }]} />
      </Animated.View>

      <SafeAreaView style={styles.content} edges={['top', 'bottom']}>
        <Pressable onPress={goBack} style={styles.back} accessibilityRole="button" accessibilityLabel={S.common.back}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>

        <View style={styles.center}>
          <Text style={styles.percent}>{percent}%</Text>
          <Text style={styles.progress}>{S.water.progress(glasses, state.waterTarget)}</Text>
        </View>

        <View style={styles.buttons}>
          <Pressable
            style={[styles.round, { backgroundColor: colors.water }]}
            onPress={() => setWater(glasses + 1)}
            accessibilityRole="button"
            accessibilityLabel={S.water.addGlass}>
            <Ionicons name="add" size={34} color={colors.text} />
          </Pressable>
          <Pressable
            style={[styles.round, { backgroundColor: colors.red, opacity: glasses === 0 ? 0.4 : 1 }]}
            disabled={glasses === 0}
            onPress={() => setWater(glasses - 1)}
            accessibilityRole="button"
            accessibilityLabel={S.water.removeGlass}>
            <Ionicons name="remove" size={34} color={colors.text} />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B1626' },
  water: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#1C6FD6' },
  surface: { position: 'absolute', top: -14, left: 0, right: 0, height: 30, borderRadius: 200, backgroundColor: '#3B8FF0' },
  content: { flex: 1, padding: space.lg },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  percent: { color: colors.text, fontSize: 84, fontWeight: '900' },
  progress: { color: 'rgba(255,255,255,0.85)', fontSize: 20, fontWeight: '600' },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 56, paddingBottom: space.xl },
  round: { width: 84, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
