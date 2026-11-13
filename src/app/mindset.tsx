import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Header, PlusTag, Screen } from '@/components/kit';
import { speak, stopSpeaking } from '@/lib/sound';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function MindsetScreen() {
  const { state } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [talking, setTalking] = useState<string | null>(null);

  useEffect(() => stopSpeaking, []);

  return (
    <Screen>
      <Header title={S.mindset.title} />
      <Text style={[type.dim, { marginBottom: space.lg }]}>{S.mindset.sub}</Text>
      {S.mindset.talks.map((talk) => {
        const locked = !talk.free && !state.premium;
        const isOpen = open === talk.id;
        return (
          <View key={talk.id} style={styles.card}>
            <Pressable
              style={styles.head}
              accessibilityRole="button"
              onPress={() => (locked ? router.push('/premium') : setOpen(isOpen ? null : talk.id))}>
              <Ionicons name="chatbubble-ellipses" size={20} color={colors.red} />
              <Text style={[type.h3, styles.flex]}>{talk.title}</Text>
              {locked ? <PlusTag /> : <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />}
            </Pressable>
            {isOpen && !locked ? (
              <>
                <Text style={[type.body, { marginTop: space.md, lineHeight: 22 }]}>{talk.body}</Text>
                <Pressable
                  style={styles.listen}
                  accessibilityRole="button"
                  onPress={() => {
                    if (talking === talk.id) {
                      stopSpeaking();
                      setTalking(null);
                    } else {
                      speak(`${talk.title}. ${talk.body}`);
                      setTalking(talk.id);
                    }
                  }}>
                  <Ionicons name={talking === talk.id ? 'stop' : 'volume-high'} size={18} color={colors.gold} />
                  <Text style={styles.listenLabel}>{talking === talk.id ? S.library.stop : S.mindset.listen}</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg, marginBottom: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  listen: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md, alignSelf: 'flex-start' },
  listenLabel: { color: colors.gold, fontWeight: '800' },
});
