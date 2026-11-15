import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, ExerciseMedia, Header, Screen } from '@/components/kit';
import { AI_FEATURES } from '@/config';
import { COACHING } from '@/data/coaching';
import { EXERCISES } from '@/data/exercises';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

type Answer = 'yes' | 'no';

function Clip({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return <VideoView player={player} style={styles.fill} nativeControls contentFit="contain" />;
}

export default function FormCheckScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, update } = useStore();
  const exercise = EXERCISES.find((e) => e.id === id);
  const coaching = id ? COACHING[id] : undefined;

  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [score, setScore] = useState<number | null>(null);

  if (!exercise) {
    return (
      <Screen>
        <Header title={S.form.title} />
        <Text style={type.dim}>{S.common.notFound}</Text>
      </Screen>
    );
  }

  // "Did you do this?" comes from the technique's steps, "did you avoid?" from its common mistakes.
  const points = [
    ...exercise.cues.map((text, i) => ({ key: `do-${i}`, text, kind: 'do' as const })),
    ...(coaching?.mistakes ?? []).map((text, i) => ({ key: `avoid-${i}`, text, kind: 'avoid' as const })),
  ];
  const answered = points.every((p) => answers[p.key]);
  const missed = points.filter((p) => answers[p.key] === 'no');
  const best = state.formScores[exercise.id];

  const pick = async (source: 'camera' | 'library') => {
    setError(null);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(S.form.denied);
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], videoMaxDuration: 30, quality: 0.6 };
      const result =
        source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets[0]) return;
      setUri(result.assets[0].uri);
      setAnswers({});
      setScore(null);
    } catch {
      setError(S.form.failed);
    }
  };

  const finish = () => {
    const value = Math.round(((points.length - missed.length) / points.length) * 100);
    setScore(value);
    update((s) => ({
      ...s,
      formScores: { ...s.formScores, [exercise.id]: Math.max(s.formScores[exercise.id] ?? 0, value) },
      // One Gold Spark the first time a technique reaches 100%.
      sparks: s.sparks + (value === 100 && (s.formScores[exercise.id] ?? 0) < 100 ? 1 : 0),
    }));
  };

  const canRecord = Platform.OS !== 'web';

  return (
    <Screen>
      <Header title={`${S.form.title}: ${exercise.name}`} />

      <View style={styles.videos}>
        <View style={styles.pane}>
          <ExerciseMedia exerciseId={exercise.id} media={exercise.media} icon={exercise.icon} label={exercise.name} />
        </View>
        <View style={[styles.pane, styles.yours]}>
          {uri ? <Clip key={uri} uri={uri} /> : <Ionicons name="videocam" size={44} color={colors.faint} />}
        </View>
      </View>

      {best !== undefined ? <Text style={styles.best}>{S.form.best(best)}</Text> : null}
      <Text style={[type.dim, { marginBottom: space.md }]}>{canRecord ? S.form.intro : `${S.form.intro} ${S.form.webCamera}`}</Text>

      <View style={styles.buttons}>
        {canRecord ? <Button label={S.form.record} icon="videocam" onPress={() => pick('camera')} style={styles.flex} /> : null}
        <Button
          label={uri ? S.form.again : S.form.upload}
          icon="cloud-upload"
          variant={canRecord ? 'secondary' : 'primary'}
          onPress={() => pick('library')}
          style={styles.flex}
        />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {uri ? (
        <>
          {(['do', 'avoid'] as const).map((kind) => {
            const list = points.filter((p) => p.kind === kind);
            if (list.length === 0) return null;
            return (
              <View key={kind}>
                <Text style={styles.heading}>{kind === 'do' ? S.form.doTitle : S.form.avoidTitle}</Text>
                {list.map((point) => (
                  <View key={point.key} style={styles.point}>
                    <Text style={[type.body, { marginBottom: space.sm }]}>{point.text}</Text>
                    <View style={styles.choices} accessibilityRole="radiogroup">
                      {(['yes', 'no'] as const).map((value) => {
                        const on = answers[point.key] === value;
                        return (
                          <Pressable
                            key={value}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on }}
                            onPress={() => {
                              setAnswers((a) => ({ ...a, [point.key]: value }));
                              setScore(null);
                            }}
                            style={[styles.choice, on && (value === 'yes' ? styles.choiceYes : styles.choiceNo)]}>
                            <Text style={[styles.choiceLabel, on && { color: colors.text }]}>{value === 'yes' ? S.form.yes : S.form.notYet}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            );
          })}

          <View style={{ height: space.md }} />
          <Button label={S.form.score} icon="analytics" onPress={finish} disabled={!answered} />
          {!answered ? <Text style={[type.small, { textAlign: 'center', marginTop: space.sm }]}>{S.form.answerAll}</Text> : null}

          {score !== null ? (
            <View style={styles.result}>
              <View style={styles.scoreRing}>
                {score === 100 ? <Ionicons name="flash" size={26} color={colors.gold} /> : null}
                <Text style={styles.scoreValue}>{S.form.result(score)}</Text>
              </View>
              <Text style={[type.h3, { textAlign: 'center' }]}>{score === 100 ? S.form.perfect : score >= 60 ? S.form.good : S.form.start}</Text>

              {missed.length > 0 ? (
                <>
                  <Text style={styles.heading}>{S.form.fixTitle}</Text>
                  {missed.map((point) => (
                    <View key={point.key} style={styles.fixRow}>
                      <Ionicons name="arrow-forward-circle" size={20} color={colors.red} />
                      <Text style={[type.body, styles.flex]}>{point.text}</Text>
                    </View>
                  ))}
                  {coaching ? (
                    <View style={styles.tip}>
                      <View style={styles.tipHead}>
                        <Ionicons name="bulb" size={18} color={colors.gold} />
                        <Text style={type.h3}>{S.form.tip}</Text>
                      </View>
                      <Text style={type.body}>{coaching.trick}</Text>
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}

      {AI_FEATURES ? (
        <>
          <Pressable style={styles.ai} onPress={() => router.push(`/review/${exercise.id}`)} accessibilityRole="button">
            <Ionicons name="sparkles" size={24} color={colors.gold} />
            <View style={styles.flex}>
              <Text style={type.h3}>{S.review.button}</Text>
              <Text style={type.dim}>{S.review.buttonSub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.faint} />
          </Pressable>

          <Pressable style={[styles.ai, { marginTop: space.md }]} onPress={() => router.push(`/live/${exercise.id}`)} accessibilityRole="button">
            <Ionicons name="videocam" size={24} color={colors.gold} />
            <View style={styles.flex}>
              <Text style={type.h3}>{S.live.entry}</Text>
              <Text style={type.dim}>{S.live.entrySub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.faint} />
          </Pressable>
        </>
      ) : null}

      <Text style={[type.small, { marginTop: space.lg }]}>{S.form.honest}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fill: { width: '100%', height: '100%' },
  videos: { flexDirection: 'row', gap: space.sm, marginBottom: space.md },
  pane: { flex: 1, height: 230, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card },
  yours: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  ai: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.goldSoft,
    borderRadius: radius.md, padding: space.lg, marginTop: space.xl, borderWidth: 1, borderColor: 'rgba(245,185,33,0.4)',
  },
  best: { color: colors.gold, fontWeight: '800', marginBottom: space.xs },
  buttons: { flexDirection: 'row', gap: space.sm },
  error: { color: colors.red, marginTop: space.md },
  heading: { ...type.h3, marginTop: space.xl, marginBottom: space.sm },
  point: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, marginBottom: space.sm },
  choices: { flexDirection: 'row', gap: space.sm },
  choice: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: 'center', backgroundColor: colors.cardAlt },
  choiceYes: { backgroundColor: colors.green },
  choiceNo: { backgroundColor: colors.red },
  choiceLabel: { color: colors.dim, fontWeight: '800' },
  result: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, marginTop: space.lg, alignItems: 'stretch' },
  scoreRing: {
    alignSelf: 'center', width: 120, height: 120, borderRadius: 60, borderWidth: 5, borderColor: colors.gold,
    alignItems: 'center', justifyContent: 'center', marginBottom: space.md, backgroundColor: colors.goldSoft,
  },
  scoreValue: { color: colors.text, fontSize: 30, fontWeight: '900' },
  fixRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', marginBottom: space.sm },
  tip: { backgroundColor: colors.goldSoft, borderRadius: radius.md, padding: space.md, marginTop: space.sm, gap: space.xs },
  tipHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
