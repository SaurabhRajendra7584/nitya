import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {Category, SubtaskCount, Task} from '../types';
import {colors, priorityColor, radius} from '../utils/theme';
import {formatMinutes} from '../utils/planning';

interface Props {
  task: Task;
  category: Category | undefined;
  subtasks?: SubtaskCount;
  onPress: () => void;
  onLongPress?: () => void;
  onToggleDone: () => void;
  tint?: string;
}

export function formatDueDate(dueDate: string | null, now: Date = new Date()): string {
  if (!dueDate) {
    return 'No due date';
  }
  const date = new Date(dueDate);
  if (Number.isNaN(date.getTime())) {
    return dueDate;
  }
  const time = date.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
  const startToday = new Date(now);
  startToday.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((date.getTime() - startToday.getTime()) / 86_400_000);
  if (diffDays === 0) {
    return `Today · ${time}`;
  }
  if (diffDays === 1) {
    return `Tomorrow · ${time}`;
  }
  if (diffDays === -1) {
    return `Yesterday · ${time}`;
  }
  const datePart = date.toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
  return `${datePart} · ${time}`;
}

function TaskCard({task, category, subtasks, onPress, onLongPress, onToggleDone, tint}: Props) {
  const isDone = task.status === 'done';
  const overdue = !isDone && task.dueDate !== null && new Date(task.dueDate) < new Date();
  const accent = priorityColor[task.priority];

  return (
    <Pressable
      style={({pressed}) => [styles.card, tint ? {backgroundColor: tint} : null, isDone && styles.cardDone, pressed && styles.cardPressed]}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityLabel={`${task.title}, ${formatDueDate(task.dueDate)}`}>
      <View style={[styles.accentBar, {backgroundColor: accent}]} />

      <Pressable
        style={styles.checkbox}
        onPress={onToggleDone}
        hitSlop={12}
        accessibilityRole="checkbox"
        accessibilityState={{checked: isDone}}>
        <View style={[styles.checkboxInner, {borderColor: accent}, isDone && {backgroundColor: accent}]}>
          {isDone && <Text style={styles.checkmark}>✓</Text>}
        </View>
      </Pressable>

      <View style={styles.content}>
        <View style={styles.titleRow}>
          {task.pinned === 1 && <Text style={styles.badge}>📌</Text>}
          <Text style={[styles.title, isDone && styles.titleDone]} numberOfLines={1}>
            {task.title}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={[styles.metaText, overdue && styles.metaOverdue]}>
            {formatDueDate(task.dueDate)}
          </Text>
          {task.recurrence !== 'none' && <Text style={styles.metaText}>🔁</Text>}
          {task.alertStyle === 'alarm' && <Text style={styles.metaText}>⏰</Text>}
          {task.estimateMinutes ? (
            <Text style={styles.metaText}>{formatMinutes(task.estimateMinutes)}</Text>
          ) : null}
          {task.waitingOn ? (
            <Text style={styles.waiting} numberOfLines={1}>
              Waiting on {task.waitingOn}
            </Text>
          ) : null}
          {subtasks && subtasks.total > 0 && (
            <Text style={styles.metaText}>
              ☑ {subtasks.done}/{subtasks.total}
            </Text>
          )}
          {category && (
            <View style={styles.categoryPill}>
              <Text style={styles.categoryText}>{category.name}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

export default React.memo(TaskCard);

const styles = StyleSheet.create({
  waiting: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
    maxWidth: 160,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingRight: 14,
    paddingLeft: 0,
    marginHorizontal: 16,
    marginVertical: 5,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardDone: {
    opacity: 0.5,
  },
  cardPressed: {
    backgroundColor: colors.surfaceAlt,
  },
  accentBar: {
    width: 4,
    alignSelf: 'stretch',
    marginRight: 12,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    marginVertical: -14,
  },
  checkbox: {
    marginRight: 12,
  },
  checkboxInner: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmark: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  content: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  badge: {
    fontSize: 12,
  },
  title: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
  titleDone: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 5,
    gap: 8,
  },
  metaText: {
    color: colors.textMuted,
    fontSize: 12,
  },
  metaOverdue: {
    color: colors.danger,
    fontWeight: '600',
  },
  categoryPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  categoryText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '600',
  },
});
