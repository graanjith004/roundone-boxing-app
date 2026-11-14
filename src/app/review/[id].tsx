import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Header, Screen } from '@/components/kit';
import { REVIEW_MAX_SECONDS } from '@/config';
import { EXERCISES } from '@/data/exercises';
import { PART_MAX, ReviewError, SCORE_PARTS, requestReview, reviewIsMock, type Clip, type RoundReview } from '@/lib/review';
import { speak, stopSpeaking } from '@/lib/sound';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function ReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, saveReview } = useStore();
  const exercise = EXERCISES.find((e) => e.id === id);

  const [clip, setClip] = useState<Clip | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<RoundReview | null>(null);

  useEffect(() => stopSpeaking, []);

  if (!exercise) {
    return (
      <Screen>
        <Header title={S.review.title} />
        <Text style={type.dim}>{S.common.notFound}</Text>
      </Screen>
    );
  }

  const canRecord = Platform.OS !== 'web';
  const history = state.reviews[exercise.id] ?? [];

  const pick = async (source: 'camera' | 'library') => {
    setError(null);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(S.review.denied);
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], videoMaxDuration: REVIEW_MAX_SECONDS, quality: 0.5 };
      const result =
        source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.canceled ? undefined : result.assets[0];
      if (!asset) return;
      // The camera caps recording length; a chosen video has to be checked here.
      if (asset.duration && asset.duration > (REVIEW_MAX_SECONDS + 1) * 1000) {
        setError(S.review.errors.too_large);
        return;
      }
      setClip({ uri: asset.uri, mimeType: asset.mimeType, fileName: asset.fileName });
      setReview(null);
    } catch {
      setError(S.review.errors.bad_video);
    }
  };

  const hearFixes = (result: RoundReview) => speak(result.topMistakes.map((m) => m.fix).join(' '));

  const analyse = async () => {
    if (!clip) return;
    if (!consent) {
      setError(S.review.consentNeeded);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const result = await requestReview(clip, 'en');
      setReview(result);
      saveReview(exercise.id, result, reviewIsMock);
      if (state.soundOn) hearFixes(result);
    } catch (e) {
      setError(S.review.errors[e instanceof ReviewError ? e.code : 'failed']);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={`${S.review.title}: ${exercise.name}`} />

      {!review ? (
        <>
          <Text style={[type.dim, { marginBottom: space.lg }]}>{canRecord ? S.review.intro : `${S.review.intro} ${S.review.webCamera}`}</Text>

          <View style={styles.buttons}>
            {canRecord ? <Button label={S.review.record} icon="videocam" onPress={() => pick('camera')} style={styles.flex} disabled={busy} /> : null}
            <Button
              label={clip ? S.review.again : S.review.upload}
              icon="cloud-upload"
              variant={canRecord ? 'secondary' : 'primary'}
              onPress={() => pick('library')}
              style={styles.flex}
              disabled={busy}
            />
          </View>

          {clip ? (
            <>
              <View style={styles.ready}>
                <Ionicons name="checkmark-circle" size={20} color={colors.green} />
                <Text style={[type.body, styles.flex]} numberOfLines={1}>
                  {clip.fileName || S.review.upload}
                </Text>
              </View>

              <Pressable
                style={styles.consent}
                onPress={() => {
                  setConsent(!consent);
                  setError(null);
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: consent }}>
                <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={24} color={consent ? colors.red : colors.dim} />
                <Text style={[type.body, styles.flex]}>{S.review.consent}</Text>
              </Pressable>

              {busy ? (
                <View style={styles.working}>
                  <ActivityIndicator color={colors.red} size="large" />
                  <Text style={type.h3}>{S.review.working}</Text>
                  <Text style={type.dim}>{S.review.workingSub}</Text>
                </View>
              ) : (
                <Button label={S.review.analyse} icon="sparkles" onPress={analyse} />
              )}
            </>
          ) : null}
        </>
      ) : (
        <Result review={review} onHear={() => hearFixes(review)} onAgain={() => setReview(null)} />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {history.length > 0 && !review ? (
        <View style={{ marginTop: space.xl }}>
          <Text style={[type.h3, { marginBottom: space.sm }]}>{S.review.historyTitle}</Text>
          {history.slice(0, 5).map((item) => (
            <View key={item.id} style={styles.historyRow}>
              <Text style={[type.body, styles.flex]}>{S.review.historyRow(item.date, item.review.score.total)}</Text>
              <Text style={type.small}>{item.sample ? S.review.sampleTag : S.review.levels[item.review.level]}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={[type.small, { marginTop: space.xl }]}>{S.review.notMedical}</Text>
    </Screen>
  );
}

function Result({ review, onHear, onAgain }: { review: RoundReview; onHear: () => void; onAgain: () => void }) {
  return (
    <>
      {reviewIsMock ? (
        <View style={styles.sample}>
          <Ionicons name="information-circle" size={20} color={colors.gold} />
          <Text style={[type.dim, styles.flex]}>{S.review.sampleNote}</Text>
        </View>
      ) : null}

      <View style={styles.scoreCard}>
        <Text style={type.dim}>{S.review.scoreTitle}</Text>
        <Text style={styles.total}>{S.review.outOf(review.score.total)}</Text>
        <View style={styles.levelPill}>
          <Text style={styles.levelLabel}>{S.review.levels[review.level]}</Text>
        </View>

        <View style={{ alignSelf: 'stretch', marginTop: space.lg }}>
          {SCORE_PARTS.map((part) => (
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
      </View>

      <View style={styles.sectionHead}>
        <Text style={type.h2}>{S.review.fixesTitle}</Text>
        <Pressable onPress={onHear} style={styles.hear} accessibilityRole="button" accessibilityLabel={S.review.hearFixes}>
          <Ionicons name="volume-high" size={18} color={colors.gold} />
          <Text style={styles.hearLabel}>{S.review.hearFixes}</Text>
        </Pressable>
      </View>

      {review.topMistakes.map((item, index) => (
        <View key={`${index}-${item.fix}`} style={styles.mistake}>
          <View style={styles.mistakeHead}>
            <View style={styles.number}>
              <Text style={styles.numberLabel}>{index + 1}</Text>
            </View>
            <Text style={[styles.fix, styles.flex]}>{item.fix}</Text>
            {item.timeInVideo ? <Text style={type.small}>{S.review.at(item.timeInVideo)}</Text> : null}
          </View>
          <Text style={[type.body, { marginTop: space.sm }]}>{item.mistake}</Text>
          <Text style={styles.label}>{S.review.why}</Text>
          <Text style={type.dim}>{item.why}</Text>
          <Text style={styles.label}>{S.review.drill}</Text>
          <Text style={type.dim}>{item.drill}</Text>
        </View>
      ))}

      <View style={styles.note}>
        <Ionicons name="thumbs-up" size={20} color={colors.green} />
        <View style={styles.flex}>
          <Text style={type.h3}>{S.review.praiseTitle}</Text>
          <Text style={type.body}>{review.praise}</Text>
        </View>
      </View>
      <View style={styles.note}>
        <Ionicons name="flag" size={20} color={colors.red} />
        <View style={styles.flex}>
          <Text style={type.h3}>{S.review.focusTitle}</Text>
          <Text style={type.body}>{review.nextWeekFocus}</Text>
        </View>
      </View>

      <Pressable style={styles.mentor} onPress={() => router.push('/mentor')} accessibilityRole="button">
        <Ionicons name="people" size={24} color={colors.gold} />
        <View style={styles.flex}>
          <Text style={type.h3}>{S.mentor.cardTitle}</Text>
          <Text style={type.dim}>{S.mentor.cardSub}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.faint} />
      </Pressable>

      <Button label={S.review.again} icon="refresh" variant="secondary" onPress={onAgain} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  buttons: { flexDirection: 'row', gap: space.sm },
  ready: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, marginTop: space.md },
  consent: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', marginVertical: space.lg },
  working: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  error: { color: colors.red, marginTop: space.md },
  historyRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, marginBottom: space.sm },
  sample: { flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.goldSoft, borderRadius: radius.md, padding: space.md, marginBottom: space.md },
  scoreCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, alignItems: 'center' },
  total: { color: colors.text, fontSize: 46, fontWeight: '900' },
  levelPill: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 4, marginTop: 4 },
  levelLabel: { color: colors.bg, fontWeight: '900', fontSize: 14 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm },
  barName: { color: colors.text, fontSize: 13, fontWeight: '700', width: 82 },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: colors.red },
  barValue: { color: colors.dim, fontSize: 12, fontWeight: '700', width: 40, textAlign: 'right' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.md },
  hear: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  hearLabel: { color: colors.gold, fontWeight: '800', fontSize: 13 },
  mistake: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg, marginBottom: space.md },
  mistakeHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  number: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.redSoft, alignItems: 'center', justifyContent: 'center' },
  numberLabel: { color: colors.red, fontWeight: '900' },
  fix: { color: colors.text, fontSize: 17, fontWeight: '900' },
  label: { color: colors.gold, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: space.md, marginBottom: 2 },
  mentor: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.goldSoft,
    borderRadius: radius.md, padding: space.lg, marginBottom: space.md, borderWidth: 1, borderColor: 'rgba(245,185,33,0.4)',
  },
  note: { flexDirection: 'row', gap: space.md, backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg, marginBottom: space.md },
});
