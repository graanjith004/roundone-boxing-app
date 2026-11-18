import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BadgeIcon, Button, Screen } from '@/components/kit';
import { BADGES } from '@/data/badges';
import { ScoreTrend } from '@/components/ScoreTrend';
import { AI_FEATURES } from '@/config';
import { dayKey, lastDays } from '@/lib/dates';
import { scoreSummary } from '@/lib/score';
import { glassesToday, useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

const CHART_HEIGHT = 150;

export default function ActivityScreen() {
  const { state, setWater } = useStore();

  const today = dayKey();
  const days = lastDays(7).map((date) => {
    const key = dayKey(date);
    const seconds = state.history.filter((h) => h.date === key).reduce((sum, h) => sum + h.seconds, 0);
    return { key, date, minutes: Math.round(seconds / 60) };
  });
  const max = Math.max(10, ...days.map((d) => d.minutes));
  const total = days.reduce((sum, d) => sum + d.minutes, 0);

  const earned = BADGES.filter((b) => state.badges[b.id]).sort((a, b) => state.badges[b.id].localeCompare(state.badges[a.id]));
  const glasses = glassesToday(state);

  return (
    <Screen edges={['top']}>
      <Text style={[type.h1, { marginBottom: space.lg }]}>{S.activity.title}</Text>

      <ScoreCard />

      <View style={styles.card}>
        <Text style={type.h3}>{S.activity.chart}</Text>
        <Text style={[type.dim, { marginBottom: space.lg }]}>{total > 0 ? S.activity.chartTotal(total) : S.activity.chartEmpty}</Text>
        <View style={styles.chart}>
          {days.map((d) => {
            const isToday = d.key === today;
            const height = d.minutes > 0 ? Math.max(10, (d.minutes / max) * CHART_HEIGHT) : 6;
            return (
              <View key={d.key} style={styles.column}>
                <Text style={[styles.barValue, isToday && { color: colors.text }]}>{d.minutes > 0 ? d.minutes : ''}</Text>
                <View style={[styles.bar, { height, backgroundColor: isToday ? colors.red : d.minutes > 0 ? colors.gold : colors.border }]} />
                <Text style={[styles.dayLabel, isToday && styles.dayToday]}>{S.days[d.date.getDay()]}</Text>
                <Text style={[styles.dateLabel, isToday && styles.dayToday]}>
                  {d.date.getDate()}/{d.date.getMonth() + 1}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.sectionHead}>
        <View>
          <Text style={type.h2}>{S.activity.achievements}</Text>
          <Text style={type.dim}>{S.activity.completed(earned.length, BADGES.length)}</Text>
        </View>
        <Pressable onPress={() => router.push('/badges')} style={styles.seeAll} accessibilityRole="button">
          <Text style={styles.seeAllLabel}>{S.activity.seeAll}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.red} />
        </Pressable>
      </View>
      {earned.length === 0 ? (
        <Text style={[type.dim, { marginBottom: space.xl }]}>{S.activity.noBadges}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeRow}>
          {earned.map((badge) => (
            <View key={badge.id} style={styles.badgeItem}>
              <BadgeIcon badge={badge} earned />
              <Text style={styles.badgeName}>{S.badges.name[badge.group](badge.target)}</Text>
              <Text style={type.small}>{state.badges[badge.id]}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      <View style={styles.water}>
        <View style={[styles.waterFill, { height: `${Math.min(100, (glasses / state.waterTarget) * 100)}%` }]} />
        <Pressable style={styles.waterHead} onPress={() => router.push('/water')} accessibilityRole="button">
          <View style={{ flex: 1 }}>
            <Text style={type.h2}>{S.activity.drink}</Text>
            <Text style={type.body}>{S.activity.glasses(glasses, state.waterTarget)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.waterButtons}>
          <Button label={S.activity.add} icon="water" variant="water" onPress={() => setWater(glasses + 1)} style={styles.waterButton} />
          <Button label={S.activity.reset} icon="refresh" variant="secondary" onPress={() => setWater(0)} style={styles.waterButton} />
        </View>
      </View>
    </Screen>
  );
}

function ScoreCard() {
  const { state } = useStore();
  const summary = scoreSummary(state.reviews);
  if (!AI_FEATURES) return null;

  if (!summary) {
    return (
      <View style={styles.card}>
        <Text style={type.h3}>{S.score.title}</Text>
        <Text style={[type.dim, { marginVertical: space.md }]}>{S.score.empty}</Text>
        <Button label={S.score.first} icon="sparkles" onPress={() => router.push('/review/jab')} />
      </View>
    );
  }

  const total = summary.latest.review.score.total;
  const change = summary.change;
  return (
    <View style={styles.card}>
      <Text style={type.h3}>{S.score.title}</Text>
      <Text style={type.dim}>{S.score.latest(summary.latest.date)}</Text>

      <View style={styles.scoreTop}>
        <Text style={styles.scoreTotal}>{S.review.outOf(total)}</Text>
        <View style={styles.levelPill}>
          <Text style={styles.levelLabel}>{S.review.levels[summary.level]}</Text>
        </View>
      </View>
      {change !== null ? (
        <Text style={[type.small, { color: change > 0 ? colors.green : change < 0 ? colors.red : colors.dim }]}>
          {change > 0 ? S.score.up(change) : change < 0 ? S.score.down(-change) : S.score.same}
        </Text>
      ) : null}

      <Text style={styles.scoreHeading}>{S.score.trend}</Text>
      <ScoreTrend values={summary.trend} labels={summary.trend.map((_, i) => S.score.week(summary.trend.length - 1 - i))} />

      <View style={styles.weak}>
        <Ionicons name="flag" size={20} color={colors.red} />
        <View style={{ flex: 1 }}>
          <Text style={type.h3}>{S.score.weakest}</Text>
          <Text style={type.body}>{S.score.weakestBody(S.review.parts[summary.weakest], Math.round(summary.parts[summary.weakest]))}</Text>
          <Text style={type.dim}>{S.score.advice[summary.weakest]}</Text>
        </View>
      </View>

      {summary.sample ? <Text style={[type.small, { marginTop: space.md }]}>{S.score.sample}</Text> : null}
      <View style={{ height: space.md }} />
      <Button label={S.score.another} icon="sparkles" variant="secondary" onPress={() => router.push('/review/jab')} />
    </View>
  );
}

const styles = StyleSheet.create({
  scoreTop: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  scoreTotal: { color: colors.text, fontSize: 38, fontWeight: '900' },
  levelPill: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 4 },
  levelLabel: { color: colors.bg, fontWeight: '900', fontSize: 14 },
  scoreHeading: { color: colors.dim, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: space.lg },
  weak: { flexDirection: 'row', gap: space.md, backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: space.md, marginTop: space.lg },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, marginBottom: space.xl },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: CHART_HEIGHT + 62 },
  barValue: { color: colors.dim, fontSize: 11, fontWeight: '700', marginBottom: 4, height: 14 },
  bar: { width: 16, borderRadius: 8, marginBottom: space.sm },
  dayLabel: { color: colors.dim, fontSize: 12, fontWeight: '600' },
  dateLabel: { color: colors.faint, fontSize: 11 },
  dayToday: { color: colors.red, fontWeight: '800' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.lg },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllLabel: { color: colors.red, fontWeight: '800', fontSize: 15 },
  badgeRow: { gap: space.lg, paddingBottom: space.xl },
  badgeItem: { alignItems: 'center', width: 116, gap: 4 },
  badgeName: { color: colors.text, fontWeight: '700', fontSize: 13, textAlign: 'center', marginTop: space.xs },
  water: { backgroundColor: colors.waterDark, borderRadius: radius.lg, padding: space.lg, overflow: 'hidden' },
  waterHead: { flexDirection: 'row', alignItems: 'center', marginBottom: space.lg },
  waterFill: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(47,140,255,0.35)' },
  waterButtons: { flexDirection: 'row', gap: space.md },
  waterButton: { flex: 1 },
});
