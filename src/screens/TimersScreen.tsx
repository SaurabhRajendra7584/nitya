import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {Task, TaskTimer} from '../types';
import {createTimer, getTasks, getTimers, setTimerStatus} from '../db/database';
import {cancelTimerNotification, scheduleTimerNotification} from '../services/notifications';
import {colors} from '../utils/theme';

function formatRemaining(ms: number): string {
  if (ms <= 0) {
    return "0:00";
  }
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export default function TimersScreen() {
  const [timers, setTimers] = useState<TaskTimer[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [minutesInput, setMinutesInput] = useState('15');
  const [now, setNow] = useState(Date.now());
  const completingRef = useRef<Set<number>>(new Set());

  const load = useCallback(async () => {
    const [timerRows, taskRows] = await Promise.all([getTimers(), getTasks()]);
    setTimers(timerRows);
    setTasks(taskRows.filter(t => t.status !== 'done'));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Reflect timers that have finished while this screen was open. `now` ticks
  // every second, so guard against firing the same completion repeatedly while
  // the write + reload is still in flight.
  useEffect(() => {
    timers.forEach(timer => {
      if (
        timer.status === 'running' &&
        new Date(timer.endsAt).getTime() <= now &&
        !completingRef.current.has(timer.id)
      ) {
        completingRef.current.add(timer.id);
        setTimerStatus(timer.id, 'completed')
          .then(load)
          .finally(() => completingRef.current.delete(timer.id));
      }
    });
  }, [now, timers, load]);

  const handleStart = async () => {
    if (selectedTaskId === null) {
      Alert.alert('Pick a task', 'Choose which task this timer is for.');
      return;
    }
    const minutes = parseFloat(minutesInput);
    if (!minutes || minutes <= 0) {
      Alert.alert('Invalid duration', 'Enter a number of minutes greater than 0.');
      return;
    }
    const task = tasks.find(t => t.id === selectedTaskId);
    const timer = await createTimer(selectedTaskId, Math.round(minutes * 60));
    await scheduleTimerNotification({id: timer.id, taskTitle: task?.title ?? 'Task', endsAt: timer.endsAt});
    setSelectedTaskId(null);
    load();
  };

  const handleCancel = async (timer: TaskTimer) => {
    await cancelTimerNotification(timer.id);
    await setTimerStatus(timer.id, 'cancelled');
    load();
  };

  const runningTimers = useMemo(() => timers.filter(t => t.status === 'running'), [timers]);
  const pastTimers = useMemo(() => timers.filter(t => t.status !== 'running'), [timers]);

  return (
    <View style={styles.container}>
      <View style={styles.form}>
        <Text style={styles.label}>Task</Text>
        {tasks.length === 0 ? (
          <Text style={styles.hint}>No open tasks yet — add one from the task list first.</Text>
        ) : (
          <View style={styles.chipRow}>
            {tasks.map(t => (
              <Pressable
                key={t.id}
                style={[styles.chip, selectedTaskId === t.id && styles.chipActive]}
                onPress={() => setSelectedTaskId(t.id)}>
                <Text style={[styles.chipText, selectedTaskId === t.id && styles.chipTextActive]} numberOfLines={1}>
                  {t.title}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text style={styles.label}>Duration (minutes)</Text>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          value={minutesInput}
          onChangeText={setMinutesInput}
          placeholder="15"
          placeholderTextColor={colors.textMuted}
        />

        <Pressable style={styles.startButton} onPress={handleStart}>
          <Text style={styles.startButtonText}>Start timer</Text>
        </Pressable>
      </View>

      <FlatList
        data={[...runningTimers, ...pastTimers]}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={<Text style={styles.hint}>No timers yet.</Text>}
        renderItem={({item}) => {
          const remaining = new Date(item.endsAt).getTime() - now;
          return (
            <View style={styles.timerRow}>
              <View style={styles.timerInfo}>
                <Text style={styles.timerTitle} numberOfLines={1}>
                  {item.taskTitle}
                </Text>
                <Text style={styles.timerStatus}>
                  {item.status === 'running'
                    ? `${formatRemaining(remaining)} remaining`
                    : item.status === 'completed'
                    ? 'Finished'
                    : 'Cancelled'}
                </Text>
              </View>
              {item.status === 'running' && (
                <Pressable onPress={() => handleCancel(item)} hitSlop={10}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              )}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  form: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  label: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 200,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.onPrimary,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
    marginBottom: 16,
  },
  startButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  startButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  listContent: {
    padding: 20,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  timerInfo: {
    flex: 1,
  },
  timerTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  timerStatus: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  cancelText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
});
