import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Header, RadioCard, Screen, goBack } from '@/components/kit';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { space, type } from '@/theme';

export default function AudioScreen() {
  const { state, update } = useStore();
  const [pref, setPref] = useState(state.audioPref);

  const save = () => {
    update((s) => ({ ...s, audioPref: pref }));
    goBack();
  };

  return (
    <Screen footer={<Button label={S.common.save} onPress={save} />}>
      <Header title={S.audio.title} />
      <Text style={[type.h2, { marginBottom: space.lg }]}>{S.audio.question}</Text>
      <View accessibilityRole="radiogroup">
        <RadioCard title={S.audio.preview} subtitle={S.audio.previewDesc} selected={pref === 'preview'} onPress={() => setPref('preview')} />
        <RadioCard title={S.audio.exercise} subtitle={S.audio.exerciseDesc} selected={pref === 'exercise'} onPress={() => setPref('exercise')} />
      </View>
      <Text style={type.small}>{S.audio.note}</Text>
    </Screen>
  );
}
