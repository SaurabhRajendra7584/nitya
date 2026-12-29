import React, {useCallback, useMemo, useState} from 'react';
import {Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {Habit, HabitLog} from '../types';
import {createHabit, deleteHabit, getHabitLogs, getHabits, setHabitDone} from '../db/database';
import {habitStreak, lastDays} from '../utils/habits';
import {localDayKey, parseDayKey} from '../utils/journal';
import {colors, radius} from '../utils/theme';

const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const HISTORY_DAYS = 60;

/** Small daily habits with a streak and a 7-day strip; tap a day to tick or untick it. */
export default function HabitsScreen() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [name, setName] = useState('');

  const today = localDayKey();
  const week = useMemo(() => lastDays(7, today), [today]);

  const load = useCallback(async () => {
    const [h, l] = await Promise.all([getHabits(), getHabitLogs(lastDays(HISTORY_DAYS, today)[0])]);
    setHabits(h);
    setLogs(l);
  }, [today]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const daysByHabit = useMemo(() => {
    const m = new Map<number, Set<string>>();
    for (const l of logs) {
      if (!m.has(l.habitId)) {
        m.set(l.habitId, new Set());
      }
      m.get(l.habitId)!.add(l.day);
    }
    return m;
  }, [logs]);

  const add = async () => {
    const n = name.trim();
    if (!n) {
      return;
    }
    await createHabit(n);
    setName('');
    load();
  };

  const toggle = async (habitId: number, day: string, done: boolean) => {
    await setHabitDone(habitId, day, done);
    load();
  };

  const remove = (habit: Habit) =>
    Alert.alert(`Delete "${habit.name}"?`, 'Its streak and history go too.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteHabit(habit.id);
          load();
        },
      },
    ]);

  const doneToday = habits.filter(h => daysByHabit.get(h.id)?.has(today)).length;

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={habits}
      keyExtractor={h => String(h.id)}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View>
          <Text style={styles.kicker}>TODAY</Text>
          <Text style={styles.big}>
            {habits.length === 0 ? 'Build a habit.' : `${doneToday} of ${habits.length} done`}
          </Text>
          <View style={styles.addRow}>
            <TextInput
              style={styles.input}
              placeholder="New habit, e.g. Drink water"
              placeholderTextColor={colors.textMuted}
              value={name}
              onChangeText={setName}
              onSubmitEditing={add}
              returnKeyType="done"
              maxLength={60}
            />
            {name.trim().length > 0 && (
              <Pressable style={styles.addBtn} onPress={add}>
                <Text style={styles.addText}>Add</Text>
              </Pressable>
            )}
          </View>
        </View>
      }
      renderItem={({item}) => {
        const days = daysByHabit.get(item.id) ?? new Set<string>();
        const streak = habitStreak(days, today);
        const isDone = days.has(today);
        return (
          <Pressable style={styles.card} onLongPress={() => remove(item)}>
            <View style={styles.cardTop}>
              <View style={styles.flex}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.streak}>
                  {streak === 0 ? 'No streak yet' : `${streak} day streak`}
                </Text>
              </View>
              <Pressable
                style={[styles.check, isDone && styles.checkOn]}
                onPress={() => toggle(item.id, today, !isDone)}
                accessibilityRole="checkbox"
                accessibilityState={{checked: isDone}}
                accessibilityLabel={`${item.name} today`}>
                <Text style={[styles.checkText, isDone && styles.checkTextOn]}>✓</Text>
              </Pressable>
            </View>
            <View style={styles.week}>
              {week.map(day => {
                const on = days.has(day);
                return (
                  <Pressable
                    key={day}
                    style={styles.dayCol}
                    onPress={() => toggle(item.id, day, !on)}
                    accessibilityLabel={`${item.name} ${day}`}>
                    <Text style={styles.dayLabel}>{WD[parseDayKey(day).getDay()]}</Text>
                    <View style={[styles.dayDot, on && styles.dayDotOn, day === today && styles.dayToday]} />
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        );
      }}
      ListFooterComponent={
        habits.length > 0 ? <Text style={styles.hint}>Long-press a habit to delete it.</Text> : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  container: {flex: 1, backgroundColor: colors.background},
  content: {padding: 20, paddingBottom: 60},
  kicker: {color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 2},
  big: {color: colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -1, marginTop: 6},
  addRow: {flexDirection: 'row', gap: 8, marginTop: 20, marginBottom: 12},
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  addBtn: {backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 18, justifyContent: 'center'},
  addText: {color: colors.onPrimary, fontWeight: '800'},
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 16,
    marginTop: 10,
  },
  cardTop: {flexDirection: 'row', alignItems: 'center'},
  name: {color: colors.text, fontSize: 17, fontWeight: '700'},
  streak: {color: colors.textMuted, fontSize: 12, marginTop: 3},
  check: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {backgroundColor: colors.primary, borderColor: colors.primary},
  checkText: {color: colors.faint, fontSize: 18, fontWeight: '800'},
  checkTextOn: {color: colors.onPrimary},
  week: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 14},
  dayCol: {alignItems: 'center', gap: 6, paddingHorizontal: 4},
  dayLabel: {color: colors.faint, fontSize: 11, fontWeight: '700'},
  dayDot: {width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surfaceAlt},
  dayDotOn: {backgroundColor: colors.primary},
  dayToday: {borderWidth: 1.5, borderColor: colors.textMuted},
  hint: {color: colors.faint, fontSize: 12, textAlign: 'center', marginTop: 18},
});
