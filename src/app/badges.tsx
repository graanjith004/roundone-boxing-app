import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BadgeIcon, goBack } from '@/components/kit';
import { BADGES, BADGE_GROUPS } from '@/data/badges';
import { badgeCounts, useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, space, type } from '@/theme';

export default function BadgesScreen() {
  const { state } = useStore();
  const counts = badgeCounts(state);

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
        <View style={styles.hero}>
          <View style={styles.glow} />
          <SafeAreaView edges={['top']} style={styles.heroInner}>
            <Pressable onPress={goBack} style={styles.back} accessibilityRole="button" accessibilityLabel={S.common.back}>
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </Pressable>
            <Ionicons name="trophy" size={110} color={colors.gold} />
            <Text style={type.h1}>{S.badges.title}</Text>
            <Text style={[type.dim, { color: 'rgba(255,255,255,0.8)' }]}>{S.badges.sub}</Text>
          </SafeAreaView>
        </View>

        {BADGE_GROUPS.map((group) => (
          <View key={group} style={styles.group}>
            <Text style={[type.h2, { marginBottom: space.lg }]}>{S.badges.group[group](counts[group])}</Text>
            <View style={styles.grid}>
              {BADGES.filter((b) => b.group === group).map((badge) => {
                const date = state.badges[badge.id];
                return (
                  <View key={badge.id} style={styles.item}>
                    <BadgeIcon badge={badge} earned={Boolean(date)} />
                    <Text style={[styles.name, !date && { color: colors.faint }]}>{S.badges.name[group](badge.target)}</Text>
                    {date ? <Text style={type.small}>{date}</Text> : null}
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  hero: { backgroundColor: colors.redDark, overflow: 'hidden', borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  glow: { position: 'absolute', width: 360, height: 360, borderRadius: 180, backgroundColor: colors.red, opacity: 0.5, top: -160, alignSelf: 'center' },
  heroInner: { alignItems: 'center', paddingBottom: space.xl, paddingTop: space.md, gap: 4 },
  back: {
    position: 'absolute', left: space.lg, top: space.lg, width: 42, height: 42, borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', zIndex: 2,
  },
  group: { paddingHorizontal: space.lg, marginTop: space.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  item: { width: '33.33%', alignItems: 'center', marginBottom: space.xl, gap: 4 },
  name: { color: colors.text, fontWeight: '700', fontSize: 13, textAlign: 'center', marginTop: space.xs },
});
