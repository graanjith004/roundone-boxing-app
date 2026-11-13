import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useReducer, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ExerciseMedia, Header, Screen, goBack } from '@/components/kit';
import { PREP_SECONDS, WARNING_SECONDS } from '@/config';
import { getExercise } from '@/data/exercises';
import type { Workout } from '@/data/types';
import { classSteps, getWorkout, type ClassStep } from '@/data/workouts';
import { formatClock } from '@/lib/dates';
import { playBeep, playBell, prepareSounds, speak, stopSpeaking } from '@/lib/sound';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

/** A class is played as: get ready, warm-up, rounds with rests between them, cool-down. */
interface Phase {
  kind: 'prep' | 'round' | 'rest';
  seconds: number;
  /** Index into the class steps (for rest: the step coming next). */
  step: number;
}

function buildPhases(steps: ClassStep[], restSeconds: number): Phase[] {
  const phases: Phase[] = [{ kind: 'prep', seconds: PREP_SECONDS, step: 0 }];
  steps.forEach((step, index) => {
    phases.push({ kind: 'round', seconds: step.seconds, step: index });
    // Rest only between the main rounds. Warm-up and cool-down flow straight through.
    if (step.section === 'main' && steps[index + 1]?.section === 'main' && restSeconds > 0) {
      phases.push({ kind: 'rest', seconds: restSeconds, step: index + 1 });
    }
  });
  return phases;
}

interface PlayerState {
  steps: ClassStep[];
  phases: Phase[];
  index: number;
  remaining: number;
  paused: boolean;
  done: boolean;
  /** Seconds spent in rounds (not rest). */
  activeSeconds: number;
  /** Seconds spent overall. */
  totalSeconds: number;
  /** Rounds that ran to the final bell. */
  roundsDone: number;
}

type Action = { type: 'tick'; dt: number } | { type: 'toggle' } | { type: 'next' } | { type: 'prev' };

function enter(state: PlayerState, index: number): PlayerState {
  if (index >= state.phases.length) return { ...state, done: true, remaining: 0 };
  return { ...state, index, remaining: state.phases[index].seconds };
}

function reducer(state: PlayerState, action: Action): PlayerState {
  if (state.done) return state;
  const phase = state.phases[state.index];
  switch (action.type) {
    case 'toggle':
      return { ...state, paused: !state.paused };
    case 'tick': {
      if (state.paused) return state;
      const dt = Math.min(action.dt, state.remaining);
      const next: PlayerState = {
        ...state,
        remaining: state.remaining - action.dt,
        totalSeconds: state.totalSeconds + (phase.kind === 'prep' ? 0 : dt),
        activeSeconds: state.activeSeconds + (phase.kind === 'round' ? dt : 0),
      };
      if (next.remaining > 0) return next;
      const mainRound = phase.kind === 'round' && state.steps[phase.step].section === 'main';
      return enter({ ...next, roundsDone: next.roundsDone + (mainRound ? 1 : 0) }, state.index + 1);
    }
    case 'next': {
      const target = state.phases.findIndex((p, i) => i > state.index && p.kind === 'round');
      return enter(state, target === -1 ? state.phases.length : target);
    }
    case 'prev': {
      let target = -1;
      for (let i = state.index - 1; i >= 0; i--) {
        if (state.phases[i].kind === 'round') {
          target = i;
          break;
        }
      }
      // No earlier round: restart the current phase.
      return enter(state, target === -1 ? state.index : target);
    }
  }
}

function initState(workout: Workout): PlayerState {
  const steps = classSteps(workout);
  const phases = buildPhases(steps, workout.restSeconds);
  return { steps, phases, index: 0, remaining: phases[0].seconds, paused: false, done: false, activeSeconds: 0, totalSeconds: 0, roundsDone: 0 };
}

export default function PlayerRoute() {
  const { id, challengeDay } = useLocalSearchParams<{ id: string; challengeDay?: string }>();
  const workout = getWorkout(id);
  if (!workout) {
    return (
      <Screen>
        <Header title={S.appName} />
        <Text style={type.dim}>{S.common.notFound}</Text>
      </Screen>
    );
  }
  const day = challengeDay ? Number(challengeDay) : undefined;
  return <Player workout={workout} challengeDay={day && day > 0 ? day : undefined} />;
}

function Player({ workout, challengeDay }: { workout: Workout; challengeDay?: number }) {
  const { state: app, update, completeWorkout } = useStore();
  const [st, dispatch] = useReducer(reducer, workout, initState);
  const [full, toggleFull] = useReducer((v: boolean) => !v, false);
  const saved = useRef(false);

  const soundOn = app.soundOn;
  const speakInRound = app.audioPref === 'exercise';
  const phase = st.phases[st.index];
  const step = st.steps[phase.step];
  const exercise = getExercise(step.exerciseId);
  const totalRounds = st.steps.length;
  const previous = st.index > 0 ? st.phases[st.index - 1] : undefined;
  // The bell marks the start and end of the main rounds only.
  const bellNow =
    (!st.done && phase.kind === 'round' && step.section === 'main') ||
    (previous?.kind === 'round' && st.steps[previous.step].section === 'main') ||
    st.done;

  // Clock: measure real elapsed time so the timer stays accurate if frames are dropped.
  useEffect(() => {
    if (st.paused || st.done) return;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      dispatch({ type: 'tick', dt: (now - last) / 1000 });
      last = now;
    }, 200);
    return () => clearInterval(timer);
  }, [st.paused, st.done]);

  useEffect(() => {
    prepareSounds();
    return stopSpeaking;
  }, []);

  // Bell at the start and end of every round. Entering a rest or finishing is the end bell.
  const phaseKind = st.done ? 'done' : phase.kind;
  const firstCue = exercise.cues[0];
  useEffect(() => {
    if (!soundOn || phaseKind === 'prep') return;
    if (bellNow) playBell();
    else playBeep();
    if (phaseKind === 'round' && speakInRound) speak(S.player.speak(exercise.name, firstCue));
  }, [st.index, phaseKind, bellNow, soundOn, speakInRound, exercise.name, firstCue]);

  // Warning beep with 10 seconds of the round left.
  const warning = !st.done && phase.kind === 'round' && phase.seconds > WARNING_SECONDS + 5 && st.remaining <= WARNING_SECONDS;
  useEffect(() => {
    if (warning && soundOn) playBeep();
  }, [warning, soundOn]);

  const calories = Math.round((workout.met * (app.profile.weightKg || 70) * st.activeSeconds) / 3600);
  const worthSaving = st.activeSeconds >= 20;
  const mainRounds = st.steps.filter((s) => s.section === 'main').length;
  const perfect = st.roundsDone >= mainRounds;

  useEffect(() => {
    if (!st.done || saved.current) return;
    saved.current = true;
    if (worthSaving) {
      completeWorkout({
        workoutId: workout.id,
        seconds: st.totalSeconds,
        rounds: st.roundsDone,
        calories,
        perfect,
        challengeDay,
      });
    }
  }, [st.done, st.totalSeconds, st.roundsDone, worthSaving, perfect, calories, challengeDay, workout.id, completeWorkout]);

  if (st.done) {
    return (
      <Screen footer={<Button label={S.player.done} icon="checkmark" onPress={goBack} />}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryIcon}>
            <Ionicons name={perfect ? 'flash' : 'trophy'} size={54} color={colors.gold} />
          </View>
          <Text style={type.h1}>{perfect ? S.spark.earned : S.player.summaryTitle}</Text>
          {perfect ? <Text style={styles.sparkLine}>{S.spark.classLine}</Text> : null}
          <Text style={[type.dim, { textAlign: 'center' }]}>{workout.title}</Text>
        </View>
        <View style={styles.summaryRow}>
          <SummaryStat label={S.player.time} value={formatClock(st.totalSeconds)} />
          <SummaryStat label={S.player.rounds} value={`${st.roundsDone}`} />
          <SummaryStat label={S.player.calories} value={`${calories}`} />
        </View>
        <Text style={[type.dim, { textAlign: 'center', marginTop: space.xl }]}>
          {!worthSaving ? S.player.tooShort : perfect ? S.player.savedNote : `${S.spark.missed} ${S.player.savedNote}`}
        </Text>
      </Screen>
    );
  }

  const planned = st.phases.reduce((sum, p) => sum + (p.kind === 'prep' ? 0 : p.seconds), 0);
  const before = st.phases.slice(0, st.index).reduce((sum, p) => sum + (p.kind === 'prep' ? 0 : p.seconds), 0);
  const inPhase = phase.kind === 'prep' ? 0 : phase.seconds - Math.max(0, st.remaining);
  const percent = Math.min(100, Math.round(((before + inPhase) / planned) * 100));

  const title = phase.kind === 'prep' ? S.player.getReady : phase.kind === 'rest' ? S.player.rest : exercise.name;
  const subtitle = phase.kind === 'round' ? S.sections[step.section] + ' · ' + S.player.round(phase.step + 1, totalRounds) : S.player.nextUp(exercise.name);
  const clockColor = phase.kind === 'rest' ? colors.water : warning ? colors.gold : colors.text;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.media}>
        <ExerciseMedia exerciseId={exercise.id} media={exercise.media} icon={exercise.icon} label={exercise.name} playing={!st.paused} />

        {phase.kind !== 'round' ? (
          <View style={styles.overlay}>
            <Text style={styles.overlayTitle}>{title}</Text>
            <Text style={styles.overlaySub}>{subtitle}</Text>
          </View>
        ) : null}

        <View style={styles.topBar}>
          <RoundButton icon="chevron-back" label={S.common.back} onPress={goBack} />
          <RoundButton
            icon={soundOn ? 'volume-high' : 'volume-mute'}
            label={S.player.sound}
            onPress={() => {
              if (soundOn) stopSpeaking();
              update((s) => ({ ...s, soundOn: !s.soundOn }));
            }}
          />
        </View>

        {full ? (
          <View style={styles.fullInfo}>
            <Text style={styles.fullName} numberOfLines={1}>
              {title}
            </Text>
            <Text style={[styles.fullClock, { color: clockColor }]}>{formatClock(st.remaining)}</Text>
          </View>
        ) : null}

        <View style={styles.fullButton}>
          <RoundButton icon={full ? 'contract' : 'expand'} label={S.player.fullscreen} onPress={toggleFull} />
        </View>
      </View>

      {full ? null : (
        <View style={styles.panel}>
          <Text style={[type.h2, { textAlign: 'center' }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[type.small, { textAlign: 'center', marginBottom: space.md }]} numberOfLines={1}>
            {subtitle}
          </Text>

          <View style={styles.numbers}>
            <View style={styles.side}>
              <Text style={styles.sideValue}>
                {phase.step + 1}/{totalRounds}
              </Text>
              <Text style={type.small}>{S.player.exercise}</Text>
            </View>
            <Text style={[styles.clock, { color: clockColor }]}>{formatClock(st.remaining)}</Text>
            <View style={styles.side}>
              <Text style={styles.sideValue}>{percent}%</Text>
              <Text style={type.small}>{S.player.completed}</Text>
            </View>
          </View>

          <View style={styles.track}>
            <View style={[styles.fill, { width: `${percent}%` }]} />
          </View>

          <View style={styles.controls}>
            <Pressable onPress={() => dispatch({ type: 'prev' })} style={styles.textButton} accessibilityRole="button">
              <Text style={styles.textButtonLabel}>{S.player.prev}</Text>
            </Pressable>
            <Pressable
              onPress={() => dispatch({ type: 'toggle' })}
              style={styles.pause}
              accessibilityRole="button"
              accessibilityLabel={st.paused ? S.player.resume : S.player.pause}>
              <Ionicons name={st.paused ? 'play' : 'pause'} size={34} color={colors.text} />
            </Pressable>
            <Pressable onPress={() => dispatch({ type: 'next' })} style={styles.textButton} accessibilityRole="button">
              <Text style={[styles.textButtonLabel, { color: colors.text }]}>{S.player.next}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

function RoundButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.roundButton} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryStat}>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  media: { flex: 1, overflow: 'hidden' },
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.62)',
    alignItems: 'center', justifyContent: 'center', padding: space.xl,
  },
  overlayTitle: { color: colors.text, fontSize: 40, fontWeight: '900', textTransform: 'uppercase' },
  overlaySub: { color: colors.text, fontSize: 16, marginTop: space.sm, textAlign: 'center' },
  topBar: { position: 'absolute', top: space.md, left: space.md, right: space.md, flexDirection: 'row', justifyContent: 'space-between' },
  roundButton: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  fullButton: { position: 'absolute', right: space.md, bottom: space.md },
  fullInfo: { position: 'absolute', left: space.lg, bottom: space.md, right: 80 },
  fullName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  fullClock: { fontSize: 44, fontWeight: '900', fontVariant: ['tabular-nums'] },
  panel: {
    backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: space.xl, paddingTop: space.lg, paddingBottom: space.md, marginTop: -24,
  },
  numbers: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 86, alignItems: 'center' },
  sideValue: { color: colors.text, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  clock: { fontSize: 52, fontWeight: '900', fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden', marginVertical: space.lg },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.red },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  textButton: { width: 86, height: 54, alignItems: 'center', justifyContent: 'center' },
  textButtonLabel: { color: colors.dim, fontSize: 17, fontWeight: '700' },
  pause: { width: 84, height: 84, borderRadius: radius.lg, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center' },
  summaryTop: { alignItems: 'center', gap: space.sm, marginTop: space.xxl, marginBottom: space.xl },
  summaryIcon: { width: 110, height: 110, borderRadius: 55, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  sparkLine: { color: colors.gold, fontWeight: '800', fontSize: 15, textAlign: 'center' },
  summaryRow: { flexDirection: 'row', gap: space.sm },
  summaryStat: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: space.lg, alignItems: 'center', gap: 4 },
  summaryValue: { color: colors.text, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
});
