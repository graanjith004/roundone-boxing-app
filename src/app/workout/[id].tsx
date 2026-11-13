import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ArtTile, Button, Header, HeartButton, Screen } from '@/components/kit';
import { getChallenge } from '@/data/challenges';
import { COACHING } from '@/data/coaching';
import { getExercise } from '@/data/exercises';
import type { Section } from '@/data/types';
import {
  COOLDOWNS,
  WARMUPS,
  categoryIcon,
  categoryName,
  classSteps,
  getWorkout,
  isPremium,
  workoutMinutes,
} from '@/data/workouts';
import { formatClock } from '@/lib/dates';
import { prepareSounds, speak, stopSpeaking } from '@/lib/sound';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

const SECTION_ORDER: Section[] = ['warmup', 'main', 'cooldown'];

export default function WorkoutScreen() {
  const { id, challengeDay } = useLocalSearchParams<{ id: string; challengeDay?: string }>();
  const { state, toggleFavourite } = useStore();
  const workout = getWorkout(id);

  useEffect(() => stopSpeaking, []);

  if (!workout) {
    return (
      <Screen>
        <Header title={S.appName} />
        <Text style={type.dim}>{S.common.notFound}</Text>
      </Screen>
    );
  }

  // Classes that are part of a free challenge stay open even if they are above beginner level.
  const viaFreeChallenge = Boolean(challengeDay) && getChallenge(state.activeChallengeId).free;
  const locked = isPremium(workout) && !state.premium && !viaFreeChallenge;

  const steps = classSteps(workout);
  const previewAudio = state.audioPref === 'preview';
  const start = () => {
    stopSpeaking();
    prepareSounds();
    // Replace, so leaving the player returns to the tab the class was opened from.
    router.replace(challengeDay ? `/player/${workout.id}?challengeDay=${challengeDay}` : `/player/${workout.id}`);
  };

  const footer = locked ? (
    <Button label={S.premium.see} icon="lock-open" onPress={() => router.push('/premium')} />
  ) : (
    <Button label={S.workout.start} icon="play" onPress={start} />
  );

  return (
    <Screen footer={footer}>
      <Header
        title={workout.title}
        right={<HeartButton active={state.favourites.includes(workout.id)} onPress={() => toggleFavourite(workout.id)} />}
      />

      <View style={styles.hero}>
        <ArtTile icon={categoryIcon(workout.category)} size={84} />
        <View style={styles.flex}>
          <Text style={type.dim}>
            {categoryName(workout.category)} · {workout.level}
          </Text>
          <Text style={[type.h3, { marginTop: 2 }]}>
            {S.common.min(workoutMinutes(workout))} · {S.common.rounds(workout.rounds.length)}
          </Text>
          <Text style={type.small}>{S.workout.rest(workout.restSeconds)}</Text>
        </View>
      </View>

      <View style={styles.lesson}>
        <Text style={styles.kicker}>{S.sections.lesson}</Text>
        <Text style={type.body}>{workout.lesson}</Text>
      </View>

      {locked ? (
        <View style={styles.locked}>
          <Ionicons name="lock-closed" size={20} color={colors.gold} />
          <View style={styles.flex}>
            <Text style={type.h3}>{S.premium.lockedTitle}</Text>
            <Text style={type.dim}>{S.premium.lockedBody}</Text>
          </View>
        </View>
      ) : null}

      {previewAudio ? <Text style={[type.small, { marginBottom: space.md }]}>{S.workout.tapHint}</Text> : null}

      {SECTION_ORDER.map((section) => {
        const why = section === 'warmup' ? WARMUPS[workout.focus].why : section === 'cooldown' ? COOLDOWNS[workout.focus].why : null;
        return (
          <View key={section} style={{ marginBottom: space.lg }}>
            <Text style={type.h3}>{S.sections[section]}</Text>
            {why ? <Text style={[type.dim, { marginBottom: space.sm }]}>{why}</Text> : <View style={{ height: space.sm }} />}
            {steps.map((step, index) => {
              if (step.section !== section) return null;
              const exercise = getExercise(step.exerciseId);
              const hasLesson = section === 'main' && Boolean(COACHING[exercise.id]);
              return (
                <View key={`${step.exerciseId}-${index}`} style={styles.round}>
                  <Pressable
                    style={styles.roundMain}
                    disabled={!previewAudio}
                    onPress={() => speak(`${exercise.name}. ${exercise.cues.join(' ')}`)}>
                    <View style={styles.roundHead}>
                      <Text style={[type.body, styles.flex, { fontWeight: '700' }]}>{exercise.name}</Text>
                      <Text style={styles.clock}>{formatClock(step.seconds)}</Text>
                    </View>
                    {section === 'main'
                      ? exercise.cues.map((cue) => (
                          <Text key={cue} style={[type.dim, { marginTop: 3 }]}>
                            • {cue}
                          </Text>
                        ))
                      : null}
                  </Pressable>
                  {hasLesson ? (
                    <Pressable onPress={() => router.push(`/technique/${exercise.id}`)} style={styles.learn} accessibilityRole="button">
                      <Ionicons name="school" size={16} color={colors.gold} />
                      <Text style={styles.learnLabel}>{S.sections.learn}</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', gap: space.lg, alignItems: 'center', marginBottom: space.lg },
  lesson: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg, marginBottom: space.lg, borderLeftWidth: 4, borderLeftColor: colors.red },
  kicker: { color: colors.red, fontWeight: '900', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  locked: {
    flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.goldSoft,
    borderRadius: radius.md, padding: space.lg, marginBottom: space.lg,
  },
  round: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, marginBottom: space.sm },
  roundMain: {},
  roundHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  clock: { color: colors.dim, fontWeight: '700', fontVariant: ['tabular-nums'] },
  learn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm, alignSelf: 'flex-start', paddingVertical: 4 },
  learnLabel: { color: colors.gold, fontWeight: '800', fontSize: 13 },
});
