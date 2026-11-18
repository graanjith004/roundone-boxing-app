import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Header, Screen } from '@/components/kit';
import { BILLING_LIVE, PAID_PLANS, PLANS } from '@/config';
import { useStore } from '@/store/AppStore';
import { S } from '@/strings';
import { colors, radius, space, type } from '@/theme';

const MONTHLY = PLANS[0].price;

export default function PremiumScreen() {
  const { state, update } = useStore();
  const [selected, setSelected] = useState<string>(PLANS[2].id);

  // Phase 1 is fully free: nobody should land on the paywall, even by direct link.
  if (!PAID_PLANS) return <Redirect href="/" />;

  return (
    <Screen>
      <Header title={S.premium.title} />
      <Text style={type.h1}>{S.premium.headline}</Text>
      <Text style={[type.dim, { marginBottom: space.lg }]}>{S.premium.sub}</Text>

      {S.premium.perks.map((perk) => (
        <View key={perk} style={styles.perk}>
          <Ionicons name="checkmark-circle" size={20} color={colors.green} />
          <Text style={[type.body, styles.flex]}>{perk}</Text>
        </View>
      ))}

      <View style={{ height: space.lg }} />
      <View accessibilityRole="radiogroup">
        {PLANS.map((plan) => {
          const isSelected = plan.id === selected;
          const perMonth = Math.round(plan.price / plan.months);
          const saving = Math.round((1 - plan.price / (MONTHLY * plan.months)) * 100);
          return (
            <Pressable
              key={plan.id}
              onPress={() => setSelected(plan.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              style={[styles.plan, isSelected && styles.planSelected]}>
              {plan.badge ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeLabel}>{plan.badge}</Text>
                </View>
              ) : null}
              <Ionicons name={isSelected ? 'radio-button-on' : 'radio-button-off'} size={22} color={isSelected ? colors.red : colors.faint} />
              <View style={styles.flex}>
                <Text style={type.h3}>{S.premium.months(plan.months)}</Text>
                <Text style={type.dim}>
                  {S.premium.perMonth(perMonth)}
                  {saving > 0 ? ` · ${S.premium.save(saving)}` : ''}
                </Text>
              </View>
              <Text style={styles.price}>{S.premium.price(plan.price)}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[type.small, { textAlign: 'center', marginVertical: space.md }]}>
        {S.premium.perDay((PLANS[3].price / 365).toFixed(2))} · {S.premium.cancelNote}
      </Text>

      {state.premium ? (
        <View style={styles.note}>
          <Ionicons name="shield-checkmark" size={20} color={colors.green} />
          <Text style={[type.body, styles.flex]}>{S.premium.active}</Text>
        </View>
      ) : null}

      {BILLING_LIVE ? (
        // Connect Google Play Billing here (for example with RevenueCat) using the selected plan id.
        <Button label={S.premium.subscribe} onPress={() => {}} />
      ) : (
        <>
          <View style={styles.note}>
            <Ionicons name="information-circle" size={20} color={colors.gold} />
            <Text style={[type.dim, styles.flex]}>{S.premium.testNote}</Text>
          </View>
          <Button
            label={state.premium ? S.premium.testLock : S.premium.testUnlock}
            variant={state.premium ? 'secondary' : 'primary'}
            onPress={() => update((s) => ({ ...s, premium: !s.premium }))}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  perk: { flexDirection: 'row', gap: space.md, alignItems: 'center', marginBottom: space.sm },
  plan: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card,
    borderRadius: radius.lg, borderWidth: 2, borderColor: colors.card, padding: space.lg, marginBottom: space.md,
  },
  planSelected: { borderColor: colors.red, backgroundColor: colors.redSoft },
  badge: { position: 'absolute', top: -10, right: 16, backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 },
  badgeLabel: { color: colors.bg, fontSize: 11, fontWeight: '900' },
  price: { color: colors.text, fontSize: 22, fontWeight: '900' },
  note: { flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg, marginBottom: space.md },
});
