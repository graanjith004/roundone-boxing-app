import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ArtTile, Button, Screen, WorkoutRow } from '@/components/kit';
import { getChallenge } from '@/data/challenges';
import { CATEGORIES, WORKOUTS, categoryIcon, getWorkout, isPremium, workoutMinutes } from '@/data/workouts';
import { dayKey, lastDays } from '@/lib/dates';
import { AI_FEATURES } from '@/config';
import { focusWorkouts, scoreSummary } from '@/lib/score';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function PlanScreen() {
  const { state, update, completeChallengeDay } = useStore();
  const challenge = getChallenge(state.activeChallengeId);
  const done = state.challengeProgress[challenge.id] ?? 0;
  const total = challenge.days.length;
  const finished = done >= total;
  const day = Math.min(done + 1, total);
  const todayWorkout = finished ? undefined : getWorkout(challenge.days[done] ?? undefined);

  const summary = AI_FEATURES ? scoreSummary(state.reviews) : null;

  const weekKeys = new Set(lastDays(7).map((d) => dayKey(d)));
  const sessionsThisWeek = new Set(state.history.filter((h) => weekKeys.has(h.date)).map((h) => h.date)).size;

  return (
    <Screen edges={['top']}>
      <Text style={type.h1}>{S.plan.greeting(state.profile.name)}</Text>
      <Text style={[type.dim, { marginBottom: space.xl }]}>
        {state.weeklyGoal > 0 ? S.plan.weekGoal(sessionsThisWeek, state.weeklyGoal) : S.plan.weekFree(sessionsThisWeek)}
      </Text>

      {/* Today's session from the active challenge */}
      <View style={styles.today}>
        <View style={styles.todayTop}>
          <View style={styles.flex}>
            <Text style={styles.kicker}>{S.plan.today}</Text>
            <Text style={type.small}>
              {challenge.title} · {S.plan.dayOf(day, total)}
            </Text>
          </View>
          <Pressable onPress={() => router.push('/challenge')} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>{S.plan.change}</Text>
          </Pressable>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${(done / total) * 100}%` }]} />
        </View>

        {finished ? (
          <>
            <Text style={[type.h2, { marginTop: space.lg }]}>{S.plan.finished}</Text>
            <Text style={[type.dim, { marginVertical: space.sm }]}>{S.plan.finishedBody}</Text>
            <Button
              label={S.plan.restart}
              icon="refresh"
              onPress={() => update((s) => ({ ...s, challengeProgress: { ...s.challengeProgress, [challenge.id]: 0 } }))}
            />
          </>
        ) : todayWorkout ? (
          <>
            <View style={styles.todayBody}>
              <ArtTile icon={categoryIcon(todayWorkout.category)} size={76} />
              <View style={styles.flex}>
                <Text style={type.h2}>{todayWorkout.title}</Text>
                <Text style={type.dim}>{todayWorkout.blurb}</Text>
                <Text style={[type.small, { marginTop: 4 }]}>
                  {S.common.min(workoutMinutes(todayWorkout))} · {S.common.rounds(todayWorkout.rounds.length)} · {todayWorkout.level}
                </Text>
              </View>
            </View>
            <Button
              label={S.plan.start}
              icon="play"
              onPress={() => router.push(`/workout/${todayWorkout.id}?challengeDay=${day}`)}
            />
          </>
        ) : (
          <>
            <View style={styles.todayBody}>
              <ArtTile icon="sleep" size={76} tint={colors.water} />
              <View style={styles.flex}>
                <Text style={type.h2}>{S.plan.restDay}</Text>
                <Text style={type.dim}>{S.plan.restBody}</Text>
              </View>
            </View>
            <Button label={S.plan.restDone} icon="checkmark" variant="secondary" onPress={() => completeChallengeDay(day)} />
          </>
        )}
      </View>

      {summary ? (
        <View style={styles.focus}>
          <View style={styles.focusHead}>
            <Ionicons name="flag" size={22} color={colors.red} />
            <View style={styles.flex}>
              <Text style={type.h2}>{S.score.focusTitle}</Text>
              <Text style={type.dim}>{S.score.focusSub(S.review.parts[summary.weakest])}</Text>
            </View>
          </View>
          {focusWorkouts(summary.weakest).map((workout) => (
            <WorkoutRow key={workout.id} workout={workout} locked={isPremium(workout) && !state.premium} onPress={() => router.push(`/workout/${workout.id}`)} />
          ))}
          {summary.sample ? <Text style={type.small}>{S.score.sample}</Text> : null}
        </View>
      ) : null}

      <View style={styles.quick}>
        <QuickLink icon="school" label={S.library.tabTechniques} onPress={() => router.push('/technique/stance')} />
        <QuickLink icon="chatbubble-ellipses" label={S.mindset.title} onPress={() => router.push('/mindset')} />
        <QuickLink icon="people" label={S.mentor.short} onPress={() => router.push('/mentor')} />
      </View>

      <TopPicks />

      <Pressable style={styles.explore} onPress={() => router.push('/discover')} accessibilityRole="button">
        <View style={styles.exploreIcon}>
          <Ionicons name="compass" size={30} color={colors.text} />
        </View>
        <View style={styles.flex}>
          <Text style={type.h2}>{S.plan.explore}</Text>
          <Text style={[type.dim, { color: 'rgba(255,255,255,0.8)' }]}>{S.plan.exploreSub}</Text>
        </View>
        <View style={styles.exploreArrow}>
          <Ionicons name="arrow-forward" size={20} color={colors.red} />
        </View>
      </Pressable>
    </Screen>
  );
}

function QuickLink({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.quickItem} onPress={onPress} accessibilityRole="button">
      <Ionicons name={icon} size={22} color={colors.red} />
      <Text style={styles.quickLabel} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

function TopPicks() {
  const { state } = useStore();
  const [page, setPage] = useState(0);
  const [width, setWidth] = useState(0);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);

  // Same rule as Discover: equipment classes only show for people who own that equipment.
  const usable = WORKOUTS.filter((w) => w.equipment === 'none' || w.equipment === state.equipment);
  const categories = CATEGORIES.filter((c) => usable.some((w) => w.category === c.id));
  const current = categories[Math.min(page, categories.length - 1)];

  const goTo = (index: number) => {
    setPage(index);
    pager.current?.scrollTo({ x: index * width, animated: true });
  };

  return (
    <View style={styles.picks}>
      <View style={styles.picksHead}>
        <View style={styles.star}>
          <MaterialCommunityIcons name="star" size={22} color={colors.gold} />
        </View>
        <View style={styles.flex}>
          <Text style={type.h2}>{S.plan.topPicks}</Text>
          <Text style={type.dim}>{S.plan.topPicksSub}</Text>
        </View>
      </View>

      <View style={styles.categoryRow}>
        <View style={styles.dash} />
        <Text style={styles.categoryName}>{current?.name}</Text>
        <View style={styles.dash} />
      </View>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            if (width > 0) {
              const next = Math.round(e.nativeEvent.contentOffset.x / width);
              if (next !== page && next >= 0 && next < categories.length) setPage(next);
            }
          }}>
          {categories.map((category) => (
            <View key={category.id} style={{ width: width || undefined }}>
              {usable
                .filter((w) => w.category === category.id)
                .slice(0, 3)
                .map((workout) => (
                  <WorkoutRow key={workout.id} workout={workout} locked={isPremium(workout) && !state.premium} onPress={() => router.push(`/workout/${workout.id}`)} />
                ))}
            </View>
          ))}
        </ScrollView>
      </View>

      <View style={styles.dots}>
        {categories.map((category, index) => (
          <Pressable
            key={category.id}
            onPress={() => goTo(index)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={category.name}
            style={[styles.dot, index === page && styles.dotActive]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  focus: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, marginBottom: space.xl },
  focusHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  quick: { flexDirection: 'row', gap: space.sm, marginBottom: space.xl },
  quickItem: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, alignItems: 'center', gap: 6 },
  quickLabel: { color: colors.text, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  today: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, marginBottom: space.xl },
  todayTop: { flexDirection: 'row', alignItems: 'center', marginBottom: space.md },
  kicker: { color: colors.red, fontWeight: '900', fontSize: 13, textTransform: 'uppercase', letterSpacing: 1 },
  link: { color: colors.dim, fontWeight: '700', fontSize: 13, textDecorationLine: 'underline' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.red },
  todayBody: { flexDirection: 'row', gap: space.md, alignItems: 'center', marginVertical: space.lg },
  picks: {
    borderWidth: 1, borderColor: 'rgba(245,185,33,0.35)', borderRadius: radius.lg,
    padding: space.lg, marginBottom: space.xl,
  },
  picksHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  star: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: space.lg },
  dash: { flex: 1, borderTopWidth: 1, borderColor: 'rgba(245,185,33,0.35)', borderStyle: 'dashed' },
  categoryName: { color: colors.text, fontWeight: '800', fontSize: 15 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, marginTop: space.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 24, backgroundColor: colors.gold },
  explore: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.red,
    borderRadius: radius.lg, padding: space.lg,
  },
  exploreIcon: { width: 54, height: 54, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  exploreArrow: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
});
