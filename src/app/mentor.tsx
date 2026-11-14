import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button, Header, Screen } from '@/components/kit';
import { MENTOR } from '@/config';
import { scoreSummary } from '@/lib/score';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function MentorScreen() {
  const { state } = useStore();
  const [error, setError] = useState<string | null>(null);

  // Only a real score is shared with the coach, never the built-in sample.
  const summary = scoreSummary(state.reviews);
  const score = summary && !summary.sample ? summary : null;
  const messageFor = (name: string) =>
    S.mentor.message(name) +
    (score ? S.mentor.messageScore(score.latest.review.score.total, S.review.levels[score.level], S.review.parts[score.weakest]) : '');

  const open = (url: string) => {
    setError(null);
    Linking.openURL(url).catch(() => setError(S.mentor.failed));
  };

  const links = [
    MENTOR.instagram && { key: 'instagram', label: S.mentor.instagram(MENTOR.instagram), icon: 'logo-instagram' as const, url: `https://www.instagram.com/${MENTOR.instagram}/` },
    MENTOR.email && { key: 'email', label: S.mentor.email, icon: 'mail' as const, url: `mailto:${MENTOR.email}?body=${encodeURIComponent(messageFor(MENTOR.name))}` },
    MENTOR.website && { key: 'website', label: S.mentor.website, icon: 'globe' as const, url: MENTOR.website },
  ].filter((link) => !!link);
  const empty = links.length === 0 && MENTOR.coaches.length === 0;

  return (
    <Screen>
      <Header title={S.mentor.title} />

      <View style={styles.hero}>
        <View style={styles.icon}>
          <Ionicons name="people" size={30} color={colors.gold} />
        </View>
        <View style={styles.flex}>
          <Text style={type.h2}>{S.mentor.with(MENTOR.name)}</Text>
          {MENTOR.place ? <Text style={type.dim}>{MENTOR.place}</Text> : null}
        </View>
      </View>
      <Text style={[type.body, { marginBottom: space.lg }]}>{S.mentor.intro}</Text>

      {empty ? <Text style={type.dim}>{S.mentor.soon}</Text> : null}

      {MENTOR.coaches.length > 0 ? <Text style={[type.h3, { marginBottom: space.sm }]}>{S.mentor.coaches}</Text> : null}
      {MENTOR.coaches.map((coach) => (
        <View key={coach.number} style={styles.coach}>
          <View style={styles.coachHead}>
            <Ionicons name="person-circle" size={34} color={colors.gold} />
            <Text style={[type.h3, styles.flex]}>{coach.name}</Text>
          </View>
          <View style={styles.row}>
            {coach.whatsapp ? (
              <Button
                label={S.mentor.whatsapp}
                icon="logo-whatsapp"
                style={styles.flex}
                onPress={() => open(`https://wa.me/${coach.number}?text=${encodeURIComponent(messageFor(coach.name))}`)}
              />
            ) : null}
            <Button label={S.mentor.call} icon="call" variant="secondary" style={styles.flex} onPress={() => open(`tel:+${coach.number}`)} />
          </View>
          {coach.instagram ? (
            <Button
              label={S.mentor.instagram(coach.instagram)}
              icon="logo-instagram"
              variant="secondary"
              style={{ marginTop: space.sm }}
              onPress={() => open(`https://www.instagram.com/${coach.instagram}/`)}
            />
          ) : null}
        </View>
      ))}

      <View style={{ gap: space.sm, marginTop: space.sm }}>
        {links.map((link) => (
          <Button key={link.key} label={link.label} icon={link.icon} variant="secondary" onPress={() => open(link.url)} />
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {score && MENTOR.coaches.some((c) => c.whatsapp) ? <Text style={[type.small, { marginTop: space.lg }]}>{S.mentor.includeScore}</Text> : null}
      <Text style={[type.small, { marginTop: space.lg }]}>{S.mentor.note}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, marginBottom: space.lg },
  icon: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  coach: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, marginBottom: space.sm },
  coachHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  error: { color: colors.red, marginTop: space.md },
});
