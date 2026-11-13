import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Header, PlusTag, Screen, goBack } from '@/components/kit';
import { CHALLENGES } from '@/data/challenges';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

const TINTS = [colors.red, '#F26B1D', '#2F8CFF'];

export default function ChallengeScreen() {
  const { state, update } = useStore();
  const [selected, setSelected] = useState(state.activeChallengeId);

  const chosen = CHALLENGES.find((ch) => ch.id === selected);
  const needsPlus = Boolean(chosen && !chosen.free && !state.premium);

  const apply = () => {
    if (needsPlus) {
      router.push('/premium');
      return;
    }
    update((s) => ({ ...s, activeChallengeId: selected }));
    goBack();
  };

  return (
    <Screen footer={<Button label={needsPlus ? S.premium.see : S.common.apply} icon={needsPlus ? 'lock-open' : 'checkmark-circle'} onPress={apply} />}>
      <Header title={S.challenge.title} />
      {CHALLENGES.map((challenge, index) => {
        const isSelected = challenge.id === selected;
        const isActive = challenge.id === state.activeChallengeId;
        return (
          <Pressable
            key={challenge.id}
            onPress={() => setSelected(challenge.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected }}
            style={[styles.card, { backgroundColor: colors.card }, isSelected && styles.cardSelected]}>
            <View style={[styles.glow, { backgroundColor: TINTS[index % TINTS.length] }]} />
            <MaterialCommunityIcons name={challenge.icon} size={150} color="rgba(255,255,255,0.10)" style={styles.bigIcon} />
            <View style={styles.topRow}>
              <View style={styles.pill}>
                <Ionicons name="timer-outline" size={15} color={colors.text} />
                <Text style={styles.pillLabel}>{S.challenge.days}</Text>
              </View>
              {!challenge.free && !state.premium ? <PlusTag /> : null}
              {isActive ? (
                <View style={[styles.pill, { backgroundColor: colors.text }]}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.red} />
                  <Text style={[styles.pillLabel, { color: colors.red }]}>{S.challenge.active}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.bottom}>
              <Text style={type.h2}>{challenge.title}</Text>
              <Text style={type.dim}>{challenge.tagline}</Text>
              <Text style={[type.small, { marginTop: space.xs }]}>
                {S.challenge.progress(state.challengeProgress[challenge.id] ?? 0)}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 210, borderRadius: radius.lg, marginBottom: space.lg, padding: space.lg,
    overflow: 'hidden', borderWidth: 3, borderColor: 'transparent', justifyContent: 'space-between',
  },
  cardSelected: { borderColor: colors.red },
  glow: { position: 'absolute', width: 260, height: 260, borderRadius: 130, right: -90, top: -110, opacity: 0.55 },
  bigIcon: { position: 'absolute', right: 10, bottom: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between' },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6,
  },
  pillLabel: { color: colors.text, fontWeight: '800', fontSize: 13 },
  bottom: { gap: 2 },
});
