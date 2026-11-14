import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme';

const HEIGHT = 110;
const PAD = 12;
const DOT = 10;

/** A small line chart of weekly totals (0 to 100), drawn with plain Views. Weeks without a score are skipped. */
export function ScoreTrend({ values, labels }: { values: (number | null)[]; labels: string[] }) {
  const [width, setWidth] = useState(0);

  const step = values.length > 1 ? (width - PAD * 2) / (values.length - 1) : 0;
  const points = values
    .map((value, index) => (value === null ? null : { index, value, x: PAD + index * step, y: PAD + (1 - value / 100) * (HEIGHT - PAD * 2) }))
    .filter((p) => p !== null);

  return (
    <View>
      <View style={styles.plot} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {[0, 0.5, 1].map((line) => (
          <View key={line} style={[styles.grid, { top: PAD + line * (HEIGHT - PAD * 2) }]} />
        ))}
        {width > 0
          ? points.slice(1).map((to, i) => {
              const from = points[i];
              const dx = to.x - from.x;
              const dy = to.y - from.y;
              const length = Math.sqrt(dx * dx + dy * dy);
              return (
                <View
                  key={`line-${to.index}`}
                  style={[
                    styles.segment,
                    {
                      width: length,
                      left: (from.x + to.x) / 2 - length / 2,
                      top: (from.y + to.y) / 2 - 1.5,
                      transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
                    },
                  ]}
                />
              );
            })
          : null}
        {width > 0
          ? points.map((p, i) => (
              <View key={`dot-${p.index}`}>
                <View style={[styles.dot, { left: p.x - DOT / 2, top: p.y - DOT / 2 }, i === points.length - 1 && styles.dotLast]} />
                <Text style={[styles.value, { left: p.x - 16, top: p.y - DOT / 2 - 17 }]}>{p.value}</Text>
              </View>
            ))
          : null}
      </View>
      <View style={styles.labels}>
        {labels.map((label, index) => (
          <Text key={index} style={styles.label}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { height: HEIGHT, marginTop: 10 },
  grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.border },
  segment: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: colors.gold },
  dot: { position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.gold },
  dotLast: { backgroundColor: colors.red },
  value: { position: 'absolute', width: 32, textAlign: 'center', color: colors.text, fontSize: 11, fontWeight: '800' },
  labels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  label: { color: colors.faint, fontSize: 10, width: 24, textAlign: 'center' },
});
