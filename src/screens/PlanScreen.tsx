import React, {useCallback, useMemo, useState} from 'react';
import {Pressable, SectionList, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootStackParamList, Task} from '../types';
import {getTasks} from '../db/database';
import {markTaskDone, moveTaskToDay} from '../services/taskActions';
import {shiftDays, startOfDay, tasksForDay} from '../utils/dayView';
import {formatMinutes, plannedMinutes} from '../utils/planning';
import {colors, radius} from '../utils/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Plan'>;

/**
 * Morning triage: everything overdue or due today, one decision per task —
 * done, keep it today, or push it to tomorrow.
 */
export default function PlanScreen({navigation}: Props) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => setTasks(await getTasks()), []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const today = startOfDay(new Date());
  const sections = useMemo(() => {
    const open = tasksForDay(tasks, today).filter(t => t.status !== 'done');
    const overdue = open.filter(t => t.dueDate && new Date(t.dueDate) < today);
    const rest = open.filter(t => !overdue.includes(t));
    return [
      {key: 'overdue', title: 'LEFT FROM BEFORE', data: overdue},
      {key: 'today', title: 'TODAY', data: rest},
    ].filter(s => s.data.length > 0);
  }, [tasks, today]);

  const todayTasks = sections.flatMap(s => s.data);
  const minutes = plannedMinutes(todayTasks);
  const unestimated = todayTasks.filter(t => !t.estimateMinutes).length;

  const act = async (task: Task, what: 'done' | 'today' | 'tomorrow') => {
    setBusy(task.id);
    try {
      if (what === 'done') {
        await markTaskDone(task.id);
      } else {
        await moveTaskToDay(task.id, what === 'today' ? today : shiftDays(today, 1));
      }
    } finally {
      setBusy(null);
      load();
    }
  };

  const overdueCount = sections.find(s => s.key === 'overdue')?.data.length ?? 0;

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={t => String(t.id)}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <View>
          <Text style={styles.kicker}>PLAN YOUR DAY</Text>
          <Text style={styles.big}>
            {todayTasks.length === 0 ? 'Nothing to plan.' : `${todayTasks.length} things today`}
          </Text>
          {todayTasks.length > 0 && (
            <Text style={styles.load}>
              {minutes > 0 ? `About ${formatMinutes(minutes)} of work` : 'No time estimates yet'}
              {unestimated > 0 && minutes > 0 ? ` · ${unestimated} without an estimate` : ''}
              {minutes > 8 * 60 ? ' · that is a heavy day, push something to tomorrow' : ''}
            </Text>
          )}
          {overdueCount > 1 && (
            <Pressable
              style={styles.bulk}
              onPress={async () => {
                for (const t of sections[0].data) {
                  await moveTaskToDay(t.id, today);
                }
                load();
              }}>
              <Text style={styles.bulkText}>Bring all {overdueCount} into today</Text>
            </Pressable>
          )}
        </View>
      }
      renderSectionHeader={({section}) => <Text style={styles.section}>{section.title}</Text>}
      renderItem={({item, section}) => (
        <View style={[styles.card, busy === item.id && styles.cardBusy]}>
          <Pressable onPress={() => navigation.navigate('TaskForm', {taskId: item.id})}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.meta}>
              {[
                item.dueDate
                  ? new Date(item.dueDate).toLocaleString([], {
                      weekday: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Anytime',
                item.estimateMinutes ? formatMinutes(item.estimateMinutes) : null,
                item.waitingOn ? `waiting on ${item.waitingOn}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </Pressable>
          <View style={styles.actions}>
            <Pressable style={styles.btn} onPress={() => act(item, 'tomorrow')} disabled={busy !== null}>
              <Text style={styles.btnText}>Tomorrow</Text>
            </Pressable>
            {section.key === 'overdue' && (
              <Pressable style={styles.btn} onPress={() => act(item, 'today')} disabled={busy !== null}>
                <Text style={styles.btnText}>Today</Text>
              </Pressable>
            )}
            <Pressable style={[styles.btn, styles.btnSolid]} onPress={() => act(item, 'done')} disabled={busy !== null}>
              <Text style={[styles.btnText, styles.btnSolidText]}>Done</Text>
            </Pressable>
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  content: {padding: 20, paddingBottom: 60},
  kicker: {color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 2},
  big: {color: colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -1, marginTop: 6},
  load: {color: colors.textMuted, fontSize: 13, marginTop: 8},
  bulk: {
    marginTop: 16,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  bulkText: {color: colors.text, fontWeight: '700'},
  section: {color: colors.faint, fontSize: 11, fontWeight: '800', letterSpacing: 2, marginTop: 26, marginBottom: 4},
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 14,
    marginTop: 8,
  },
  cardBusy: {opacity: 0.4},
  title: {color: colors.text, fontSize: 16, fontWeight: '700'},
  meta: {color: colors.textMuted, fontSize: 12, marginTop: 4},
  actions: {flexDirection: 'row', gap: 8, marginTop: 12},
  btn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  btnSolid: {backgroundColor: colors.primary, borderColor: colors.primary},
  btnText: {color: colors.text, fontWeight: '700', fontSize: 13},
  btnSolidText: {color: colors.onPrimary},
});
