import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Header, RadioCard, Screen, goBack } from '@/components/kit';
import { S } from '@/strings';
import { colors, space, type } from '@/theme';

export default function LanguageScreen() {
  return (
    <Screen footer={<Button label={S.common.apply} icon="checkmark-circle" onPress={goBack} />}>
      <Header title={S.language.title} />
      <View style={styles.top}>
        <View style={styles.globe}>
          <Ionicons name="globe-outline" size={34} color={colors.red} />
        </View>
        <Text style={[type.h2, { textAlign: 'center' }]}>{S.language.heading}</Text>
        <Text style={[type.dim, { textAlign: 'center' }]}>{S.language.sub}</Text>
      </View>
      <View accessibilityRole="radiogroup">
        {S.language.list.map((language) => (
          <RadioCard
            key={language.code}
            title={language.name}
            subtitle={language.native}
            tag={language.available ? undefined : S.common.comingSoon}
            selected={language.available}
            disabled={!language.available}
            onPress={() => {}}
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', gap: space.sm, marginBottom: space.xl },
  globe: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.redSoft, alignItems: 'center', justifyContent: 'center' },
});
