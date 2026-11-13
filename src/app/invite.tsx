import Ionicons from '@expo/vector-icons/Ionicons';
import { Share, StyleSheet, Text, View } from 'react-native';

import { Button, Header, Screen } from '@/components/kit';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

export default function InviteScreen() {
  const { state } = useStore();

  const share = () => {
    Share.share({ message: S.invite.message(state.inviteCode) }).catch(() => {});
  };

  return (
    <Screen>
      <Header title={S.invite.title} />
      <Text style={[type.dim, { marginBottom: space.xl }]}>{S.invite.sub}</Text>
      <View style={styles.code}>
        <Text style={type.small}>{S.invite.code}</Text>
        <Text style={styles.codeValue} selectable>
          {state.inviteCode}
        </Text>
      </View>
      <Button label={S.invite.share} icon="share-social" onPress={share} />
      <View style={styles.note}>
        <Ionicons name="gift" size={20} color={colors.gold} />
        <Text style={[type.dim, { flex: 1 }]}>{S.invite.note}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.xl, alignItems: 'center', marginBottom: space.lg, gap: 4 },
  codeValue: { color: colors.text, fontSize: 30, fontWeight: '900', letterSpacing: 2 },
  note: { flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.goldSoft, borderRadius: radius.md, padding: space.lg, marginTop: space.lg },
});
