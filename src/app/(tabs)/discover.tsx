import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip, HeartButton, PlusTag, Screen, WorkoutRow } from '@/components/kit';
import { COACHING, FREE_TECHNIQUES, LIBRARY } from '@/data/coaching';
import { getExercise } from '@/data/exercises';
import { LEVELS, type CategoryId, type Level } from '@/data/types';
import { CATEGORIES, WORKOUTS, isPremium } from '@/data/workouts';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function DiscoverScreen() {
  const { state, toggleFavourite } = useStore();
  const [tab, setTab] = useState<'classes' | 'library'>('classes');
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [level, setLevel] = useState<Level | null>(null);

  // Equipment classes only show for people who own that equipment.
  const usable = WORKOUTS.filter((w) => w.equipment === 'none' || w.equipment === state.equipment);
  const categories = CATEGORIES.filter((c) => usable.some((w) => w.category === c.id));
  const list = usable.filter((w) => (!category || w.category === category) && (!level || w.level === level));

  return (
    <Screen edges={['top']}>
      <Text style={[type.h1, { marginBottom: space.md }]}>{S.discover.title}</Text>

      <View style={styles.switch} accessibilityRole="tablist">
        {(['classes', 'library'] as const).map((key) => (
          <Pressable
            key={key}
            onPress={() => setTab(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            style={[styles.switchItem, tab === key && styles.switchOn]}>
            <Text style={[styles.switchLabel, tab === key && { color: colors.text }]}>
              {key === 'classes' ? S.library.tabWorkouts : S.library.tabTechniques}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'classes' ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label={S.discover.all} active={category === null} onPress={() => setCategory(null)} />
            {categories.map((c) => (
              <Chip key={c.id} label={c.name} active={category === c.id} onPress={() => setCategory(c.id)} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, { marginBottom: space.lg }]}>
            <Chip label={S.discover.all} active={level === null} onPress={() => setLevel(null)} />
            {LEVELS.map((l) => (
              <Chip key={l} label={l} active={level === l} onPress={() => setLevel(l)} />
            ))}
          </ScrollView>

          {list.length === 0 ? <Text style={type.dim}>{S.discover.empty}</Text> : null}
          {list.map((workout) => (
            <WorkoutRow
              key={workout.id}
              workout={workout}
              locked={isPremium(workout) && !state.premium}
              onPress={() => router.push(`/workout/${workout.id}`)}
              right={<HeartButton active={state.favourites.includes(workout.id)} onPress={() => toggleFavourite(workout.id)} />}
            />
          ))}
        </>
      ) : (
        <>
          <Text style={[type.dim, { marginBottom: space.lg }]}>{S.library.sub}</Text>
          {LIBRARY.map((group) => (
            <View key={group.title} style={{ marginBottom: space.lg }}>
              <Text style={[type.h3, { marginBottom: space.sm }]}>{group.title}</Text>
              {group.ids.map((id) => {
                const exercise = getExercise(id);
                const locked = !state.premium && !FREE_TECHNIQUES.has(id);
                return (
                  <Pressable key={id} style={styles.technique} accessibilityRole="button" onPress={() => router.push(`/technique/${id}`)}>
                    <View style={{ flex: 1 }}>
                      <Text style={[type.body, { fontWeight: '700' }]}>{exercise.name}</Text>
                      <Text style={type.small} numberOfLines={1}>
                        {COACHING[id]?.muscles ?? exercise.level}
                      </Text>
                    </View>
                    {locked ? <PlusTag /> : null}
                    <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  switch: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.pill, padding: 4, marginBottom: space.lg },
  switchItem: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: 'center' },
  switchOn: { backgroundColor: colors.red },
  switchLabel: { color: colors.dim, fontWeight: '800', fontSize: 14 },
  chips: { gap: space.sm, paddingBottom: space.md },
  technique: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card,
    borderRadius: radius.md, padding: space.lg, marginBottom: space.sm,
  },
});
