import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Header, Screen } from '@/components/kit';
import { EXERCISES } from '@/data/exercises';
import { LiveView } from '@/live/LiveView';
import { scoreRound, type LiveScore } from '@/live/coach';
import type { Stance } from '@/live/pose';
import { LIVE } from '@/live/thresholds';
import { MISTAKES, type MistakeId, type RoundStats } from '@/live/tracker';
import type { LiveStatus } from '@/live/types';
import { PART_MAX, SCORE_PARTS, levelFor, type Mistake, type RoundReview, type ScorePart } from '@/lib/review';
import { speak, stopSpeaking } from '@/lib/sound';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

/** Turns the round's counts into the same review shape the AI review uses, so it joins the Boxing Score. */
function buildReview(score: LiveScore, stats: RoundStats): RoundReview {
  const counted = MISTAKES.filter((id) => stats.mistakes[id] > 0)
    .sort((a, b) => stats.mistakes[b] - stats.mistakes[a])
    .slice(0, 3);
  const topMistakes: Mistake[] = counted.map((id) => ({
    mistake: `${S.live.mistake[id]} (${S.live.times(stats.mistakes[id])})`,
    timeInVideo: '',
    why: S.live.why[id],
    fix: S.live.fix[id],
    drill: S.live.drill[id],
  }));
  const weakest = SCORE_PARTS.reduce((low, part) => (score[part] < score[low] ? part : low), SCORE_PARTS[0]);
  return {
    score,
    level: levelFor(score.total),
    topMistakes,
    praise: counted.length === 0 ? S.live.clean : S.live.praise,
    nextWeekFocus: S.score.advice[weakest],
  };
}

export default function LiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, saveReview } = useStore();
  const exercise = EXERCISES.find((e) => e.id === id);

  const [stance, setStance] = useState<Stance>('orthodox');
  const [consent, setConsent] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<LiveStatus>('idle');
  const [stats, setStats] = useState<RoundStats | null>(null);
  const [seen, setSeen] = useState(true);
  const [cue, setCue] = useState<MistakeId | null>(null);
  const [result, setResult] = useState<{ review: RoundReview; stats: RoundStats } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const cueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      stopSpeaking();
      if (cueTimer.current) clearTimeout(cueTimer.current);
    },
    [],
  );

  if (!exercise) {
    return (
      <Screen>
        <Header title={S.live.title} />
        <Text style={type.dim}>{S.common.notFound}</Text>
      </Screen>
    );
  }

  if (Platform.OS !== 'web') {
    return (
      <Screen>
        <Header title={`${S.live.title}: ${exercise.name}`} />
        <View style={styles.card}>
          <Ionicons name="phone-portrait" size={28} color={colors.gold} />
          <Text style={[type.body, styles.flex]}>{S.live.nativeOnly}</Text>
        </View>
      </Screen>
    );
  }

  const start = () => {
    if (!consent) {
      setNotice(S.live.consentNeeded);
      return;
    }
    setNotice(null);
    setResult(null);
    setStats(null);
    setCue(null);
    setRunning(true);
  };

  const finish = (final: RoundStats) => {
    setRunning(false);
    if (final.seconds < LIVE.minSaveSeconds) {
      setNotice(final.seconds > 0 ? S.live.tooShort(LIVE.minSaveSeconds) : null);
      return;
    }
    const review = buildReview(scoreRound(final), final);
    // A live round is a real measurement, so it counts towards the Boxing Score.
    saveReview(exercise.id, review, false);
    setResult({ review, stats: final });
  };

  const total = stats?.mistakes ? MISTAKES.reduce((sum, m) => sum + stats.mistakes[m], 0) : 0;
  const statusText =
    status === 'loading' ? S.live.loading : status === 'nocamera' ? S.live.noCamera : status === 'error' ? S.live.error : null;

  return (
    <Screen>
      <Header title={`${S.live.title}: ${exercise.name}`} />

      <Text style={[type.dim, { marginBottom: space.md }]}>{S.live.intro}</Text>

      {!running ? (
        <>
          <Text style={styles.heading}>{S.live.stance}</Text>
          <View style={styles.stances}>
            {(['orthodox', 'southpaw'] as const).map((value) => (
              <Pressable
                key={value}
                onPress={() => setStance(value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: stance === value }}
                style={[styles.stance, stance === value && styles.stanceOn]}>
                <Text style={[styles.stanceLabel, stance === value && { color: colors.text }]}>{S.live[value]}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            style={styles.consent}
            onPress={() => {
              setConsent(!consent);
              setNotice(null);
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}>
            <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={24} color={consent ? colors.red : colors.dim} />
            <Text style={[type.body, styles.flex]}>{S.live.consent}</Text>
          </Pressable>
        </>
      ) : null}

      <LiveView
        running={running}
        stance={stance}
        onStatus={(next) => {
          setStatus(next);
          // If the camera or model fails there is nothing to track, so end the round.
          if (next === 'nocamera' || next === 'error') setRunning(false);
        }}
        onCue={(id2) => {
          setCue(id2);
          // Clear the on-screen cue after a few seconds so an old correction does not stay on screen.
          if (cueTimer.current) clearTimeout(cueTimer.current);
          cueTimer.current = setTimeout(() => setCue(null), 3000);
          if (state.soundOn) speak(S.live.cue[id2]);
        }}
        onUpdate={(next, bodyInView) => {
          setStats(next);
          setSeen(bodyInView);
          if (next.seconds >= LIVE.roundSeconds) setRunning(false);
        }}
        onFinish={finish}
      />

      {running ? (
        <>
          {statusText ? <Text style={styles.status}>{statusText}</Text> : null}
          <View style={styles.counters}>
            <Text style={styles.counter}>{S.live.clock(Math.min(LIVE.roundSeconds, Math.floor(stats?.seconds ?? 0)), LIVE.roundSeconds)}</Text>
            <Text style={styles.counter}>{S.live.punches(stats?.punches ?? 0)}</Text>
            <Text style={styles.counter}>{S.live.mistakesCount(total)}</Text>
          </View>
          {status === 'ready' && !seen ? <Text style={styles.status}>{S.live.noBody}</Text> : null}
          {cue ? (
            <View style={styles.cue}>
              <Ionicons name="megaphone" size={22} color={colors.gold} />
              <View style={styles.flex}>
                <Text style={type.small}>{S.live.coachSays}</Text>
                <Text style={type.h3}>{S.live.cue[cue]}</Text>
              </View>
            </View>
          ) : null}
          <Button label={S.live.stop} icon="stop" variant="secondary" onPress={() => setRunning(false)} />
        </>
      ) : (
        <View style={{ marginTop: space.md }}>
          <Button label={result ? S.live.again : S.live.start} icon="play" onPress={start} />
        </View>
      )}

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {!running && statusText ? <Text style={styles.notice}>{statusText}</Text> : null}

      {result ? <Result review={result.review} stats={result.stats} /> : null}

      <Text style={[type.small, { marginTop: space.xl }]}>{S.review.notMedical}</Text>
    </Screen>
  );
}

function Result({ review, stats }: { review: RoundReview; stats: RoundStats }) {
  return (
    <View style={{ marginTop: space.xl }}>
      <View style={styles.scoreCard}>
        <Text style={type.dim}>{S.live.resultTitle}</Text>
        <Text style={styles.total}>{S.review.outOf(review.score.total)}</Text>
        <View style={styles.levelPill}>
          <Text style={styles.levelLabel}>{S.review.levels[review.level]}</Text>
        </View>
        <View style={{ alignSelf: 'stretch', marginTop: space.lg }}>
          {SCORE_PARTS.map((part: ScorePart) => (
            <View key={part} style={styles.barRow}>
              <Text style={styles.barName}>{S.review.parts[part]}</Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${(review.score[part] / PART_MAX) * 100}%` }]} />
              </View>
              <Text style={styles.barValue}>
                {review.score[part]}/{PART_MAX}
              </Text>
            </View>
          ))}
        </View>
        <Text style={[type.small, { marginTop: space.sm }]}>
          {S.live.punches(stats.punches)} · {S.live.mistakesCount(MISTAKES.reduce((sum, m) => sum + stats.mistakes[m], 0))}
        </Text>
      </View>

      {review.topMistakes.length === 0 ? (
        <Text style={[type.body, { marginTop: space.md }]}>{review.praise}</Text>
      ) : (
        review.topMistakes.map((item, index) => (
          <View key={`${index}-${item.fix}`} style={styles.mistake}>
            <Text style={styles.fix}>{item.mistake}</Text>
            <Text style={[type.body, { marginTop: space.xs }]}>{item.fix}</Text>
            <Text style={styles.label}>{S.review.why}</Text>
            <Text style={type.dim}>{item.why}</Text>
            <Text style={styles.label}>{S.review.drill}</Text>
            <Text style={type.dim}>{item.drill}</Text>
          </View>
        ))
      )}
      <Text style={[type.small, { marginTop: space.md }]}>{S.live.saved}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg },
  heading: { ...type.h3, marginBottom: space.sm },
  stances: { gap: space.sm, marginBottom: space.md },
  stance: { paddingVertical: 12, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.cardAlt },
  stanceOn: { backgroundColor: colors.red },
  stanceLabel: { color: colors.dim, fontWeight: '800' },
  consent: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', marginBottom: space.lg },
  status: { color: colors.gold, marginTop: space.md },
  counters: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: space.md },
  counter: { color: colors.text, fontWeight: '800', fontSize: 15 },
  cue: { flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.goldSoft, borderRadius: radius.md, padding: space.md, marginBottom: space.md },
  notice: { color: colors.red, marginTop: space.md },
  scoreCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, alignItems: 'center' },
  total: { color: colors.text, fontSize: 46, fontWeight: '900' },
  levelPill: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 4, marginTop: 4 },
  levelLabel: { color: colors.bg, fontWeight: '900', fontSize: 14 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm },
  barName: { color: colors.text, fontSize: 13, fontWeight: '700', width: 82 },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: colors.red },
  barValue: { color: colors.dim, fontSize: 12, fontWeight: '700', width: 40, textAlign: 'right' },
  mistake: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg, marginTop: space.md },
  fix: { color: colors.text, fontSize: 16, fontWeight: '900' },
  label: { color: colors.gold, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: space.md, marginBottom: 2 },
});
