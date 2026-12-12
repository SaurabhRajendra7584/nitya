import React, {useCallback, useState} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {computeStreak, getCompletionsByDay, getTotals} from '../db/database';
import type {DayStat} from '../types';
import {colors, radius} from '../utils/theme';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const BAR_MAX_HEIGHT = 110;

function Tile({label, value, tint}: {label: string; value: string | number; tint?: string}) {
  return (
    <View style={styles.tile}>
      <Text style={[styles.tileValue, tint ? {color: tint} : null]}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

export default function StatsScreen() {
  const [week, setWeek] = useState<DayStat[]>([]);
  const [streak, setStreak] = useState(0);
  const [totals, setTotals] = useState({open: 0, done: 0, overdue: 0});

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [days, t] = await Promise.all([getCompletionsByDay(60), getTotals()]);
        setWeek(days.slice(-7));
        setStreak(computeStreak(days));
        setTotals(t);
      })();
    }, []),
  );

  const max = Math.max(1, ...week.map(d => d.count));
  const weekTotal = week.reduce((sum, d) => sum + d.count, 0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.tiles}>
        <Tile label="Day streak" value={`🔥 ${streak}`} tint={colors.warning} />
        <Tile label="This week" value={weekTotal} tint={colors.success} />
      </View>
      <View style={styles.tiles}>
        <Tile label="Open" value={totals.open} />
        <Tile label="Overdue" value={totals.overdue} tint={totals.overdue ? colors.danger : undefined} />
        <Tile label="All-time done" value={totals.done} />
      </View>

      <Text style={styles.heading}>Completed, last 7 days</Text>
      <View style={styles.chart}>
        {week.map(d => {
          const date = new Date(`${d.day}T00:00:00`);
          const h = d.count === 0 ? 4 : Math.max(10, (d.count / max) * BAR_MAX_HEIGHT);
          const isToday = d === week[week.length - 1];
          return (
            <View key={d.day} style={styles.barCol}>
              <Text style={styles.barCount}>{d.count || ''}</Text>
              <View
                style={[
                  styles.bar,
                  {height: h, backgroundColor: d.count ? colors.primary : colors.surfaceAlt},
                  isToday && d.count > 0 && {backgroundColor: colors.success},
                ]}
              />
              <Text style={[styles.barLabel, isToday && {color: colors.text}]}>
                {DAY_LETTERS[date.getDay()]}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.note}>
        A streak counts consecutive days with at least one completed task.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  content: {padding: 16, paddingBottom: 48},
  tiles: {flexDirection: 'row', gap: 10, marginBottom: 10},
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  tileValue: {color: colors.text, fontSize: 26, fontWeight: '800'},
  tileLabel: {color: colors.textMuted, fontSize: 12, marginTop: 4, fontWeight: '600'},
  heading: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 12,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 10,
    height: BAR_MAX_HEIGHT + 64,
  },
  barCol: {flex: 1, alignItems: 'center', justifyContent: 'flex-end'},
  bar: {width: 22, borderRadius: 6},
  barCount: {color: colors.textMuted, fontSize: 11, marginBottom: 4, height: 14},
  barLabel: {color: colors.textMuted, fontSize: 12, marginTop: 6, fontWeight: '700'},
  note: {color: colors.textMuted, fontSize: 12, marginTop: 12},
});
