import React, {useEffect, useState} from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {AlertStyle, Category, Priority, Recurrence, RootStackParamList, TaskStatus} from '../types';
import {
  addSubtask,
  completeRunningTimersForTask,
  createTask,
  deleteSubtask,
  deleteTask,
  getCategories,
  getSubtasks,
  getTaskById,
  toggleSubtask,
  updateTask,
} from '../db/database';
import {
  afterTaskChange,
  cancelTaskNotifications,
  cancelTimerNotification,
} from '../services/notifications';
import {removeTaskFromCalendar} from '../services/calendar';
import {syncWidget} from '../services/widget';
import {RECURRENCE_LABEL} from '../utils/recurrence';
import {parseQuickAdd} from '../utils/quickAdd';
import {ESTIMATES, formatMinutes} from '../utils/planning';
import {colors, priorityLabel, radius, statusLabel} from '../utils/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'TaskForm'>;

const PRIORITIES: Priority[] = ['low', 'medium', 'high'];
const STATUSES: TaskStatus[] = ['pending', 'in_progress', 'done'];
const RECURRENCES = Object.keys(RECURRENCE_LABEL) as Recurrence[];
const LEAD_OPTIONS: {label: string; value: number | null}[] = [
  {label: 'None', value: null},
  {label: '5 min', value: 5},
  {label: '15 min', value: 15},
  {label: '30 min', value: 30},
  {label: '1 hour', value: 60},
  {label: '1 day', value: 1440},
];

interface DraftSubtask {
  key: string;
  id?: number;
  title: string;
  done: boolean;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric'});
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
}

function mergeDatePart(base: Date | null, datePart: Date): Date {
  const merged = base ? new Date(base) : new Date(datePart);
  merged.setFullYear(datePart.getFullYear(), datePart.getMonth(), datePart.getDate());
  if (!base) {
    merged.setHours(9, 0, 0, 0);
  }
  return merged;
}

function mergeTimePart(base: Date | null, timePart: Date): Date {
  const merged = base ? new Date(base) : new Date();
  merged.setHours(timePart.getHours(), timePart.getMinutes(), 0, 0);
  return merged;
}

function presetDate(kind: 'hour' | 'evening' | 'tomorrow' | 'nextweek'): Date {
  const d = new Date();
  d.setSeconds(0, 0);
  if (kind === 'hour') {
    d.setHours(d.getHours() + 1, 0, 0, 0);
  } else if (kind === 'evening') {
    d.setHours(18, 0, 0, 0);
    if (d.getTime() <= Date.now()) {
      d.setDate(d.getDate() + 1);
    }
  } else if (kind === 'tomorrow') {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
  } else {
    d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); // next Monday
    d.setHours(9, 0, 0, 0);
  }
  return d;
}

function Chip({label, active, onPress}: {label: string; active: boolean; onPress: () => void}) {
  return (
    <Pressable style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function TaskFormScreen({route, navigation}: Props) {
  const taskId = route.params?.taskId;
  const isEditing = taskId !== undefined;

  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState(route.params?.prefillTitle ?? '');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [lead, setLead] = useState<number | null>(15);
  const [priority, setPriority] = useState<Priority>('medium');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [recurrence, setRecurrence] = useState<Recurrence>('none');
  const [alertStyle, setAlertStyle] = useState<AlertStyle>('notification');
  const [pinned, setPinned] = useState(false);
  const [estimate, setEstimate] = useState<number | null>(null);
  const [waitingOn, setWaitingOn] = useState('');
  const [subtasks, setSubtasks] = useState<DraftSubtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [loading, setLoading] = useState(isEditing);

  useEffect(() => {
    navigation.setOptions({title: isEditing ? 'Edit task' : 'New task'});
  }, [navigation, isEditing]);

  const loadSubtasks = async (id: number) => {
    const rows = await getSubtasks(id);
    setSubtasks(rows.map(r => ({key: `s${r.id}`, id: r.id, title: r.title, done: r.done === 1})));
  };

  useEffect(() => {
    (async () => {
      setCategories(await getCategories());
      if (isEditing && taskId) {
        const task = await getTaskById(taskId);
        if (task) {
          setTitle(task.title);
          setDescription(task.description ?? '');
          setDueDate(task.dueDate ? new Date(task.dueDate) : null);
          setLead(task.reminderLeadMinutes);
          setPriority(task.priority);
          setStatus(task.status);
          setCategoryId(task.categoryId);
          setRecurrence(task.recurrence);
          setAlertStyle(task.alertStyle);
          setPinned(task.pinned === 1);
          setEstimate(task.estimateMinutes ?? null);
          setWaitingOn(task.waitingOn ?? '');
          await loadSubtasks(task.id);
        }
      } else if (route.params?.prefillTitle) {
        const parsed = parseQuickAdd(route.params.prefillTitle);
        setTitle(parsed.title);
        if (parsed.dueDate) {
          setDueDate(parsed.dueDate);
        }
      }
      setLoading(false);
    })();
  }, [isEditing, taskId, route.params?.prefillTitle]);

  const handleAddSubtask = async () => {
    const text = newSubtask.trim();
    if (!text) {
      return;
    }
    setNewSubtask('');
    if (isEditing && taskId) {
      await addSubtask(taskId, text);
      await loadSubtasks(taskId);
    } else {
      setSubtasks(prev => [...prev, {key: `n${Date.now()}`, title: text, done: false}]);
    }
  };

  const handleToggleSubtask = async (s: DraftSubtask) => {
    if (s.id !== undefined) {
      await toggleSubtask(s.id, !s.done);
    }
    setSubtasks(prev => prev.map(x => (x.key === s.key ? {...x, done: !x.done} : x)));
  };

  const handleRemoveSubtask = async (s: DraftSubtask) => {
    if (s.id !== undefined) {
      await deleteSubtask(s.id);
    }
    setSubtasks(prev => prev.filter(x => x.key !== s.key));
  };

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert('Title required', 'Please enter a task title.');
      return;
    }
    const input = {
      title: title.trim(),
      description: description.trim() ? description.trim() : null,
      dueDate: dueDate ? dueDate.toISOString() : null,
      reminderLeadMinutes: dueDate ? lead : null,
      priority,
      status,
      categoryId,
      // Repeating needs a date to repeat from.
      recurrence: dueDate ? recurrence : ('none' as Recurrence),
      alertStyle: dueDate ? alertStyle : ('notification' as AlertStyle),
      pinned: pinned ? 1 : 0,
      estimateMinutes: estimate,
      waitingOn: waitingOn.trim() ? waitingOn.trim() : null,
    };
    let id = taskId;
    if (isEditing && taskId) {
      await updateTask(taskId, input);
    } else {
      id = await createTask(input);
      for (const s of subtasks) {
        await addSubtask(id, s.title);
      }
    }
    if (id) {
      await afterTaskChange({id, ...input} as never);
      // A finished task shouldn't keep a running timer that fires "time's up".
      if (input.status === 'done') {
        const timerIds = await completeRunningTimersForTask(id);
        await Promise.all(timerIds.map(tid => cancelTimerNotification(tid)));
      }
    }
    navigation.goBack();
  };

  const handleDelete = () => {
    if (!taskId) {
      return;
    }
    Alert.alert('Delete task', 'Are you sure you want to delete this task?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await removeTaskFromCalendar(taskId);
          const timerIds = await deleteTask(taskId);
          await cancelTaskNotifications(taskId);
          await Promise.all(timerIds.map(id => cancelTimerNotification(id)));
          await syncWidget();
          navigation.goBack();
        },
      },
    ]);
  };

  if (loading) {
    return <View style={styles.container} />;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <TextInput
        style={[styles.input, styles.titleInput]}
        placeholder="What needs doing?"
        placeholderTextColor={colors.textMuted}
        value={title}
        onChangeText={setTitle}
        autoFocus={!isEditing}
      />

      <TextInput
        style={[styles.input, styles.textArea]}
        placeholder="Notes (optional)"
        placeholderTextColor={colors.textMuted}
        value={description}
        onChangeText={setDescription}
        multiline
      />

      <Text style={styles.label}>When</Text>
      <View style={styles.chips}>
        <Chip label="In 1 hour" active={false} onPress={() => setDueDate(presetDate('hour'))} />
        <Chip label="This evening" active={false} onPress={() => setDueDate(presetDate('evening'))} />
        <Chip label="Tomorrow 9am" active={false} onPress={() => setDueDate(presetDate('tomorrow'))} />
        <Chip label="Next Monday" active={false} onPress={() => setDueDate(presetDate('nextweek'))} />
      </View>
      <View style={styles.dateTimeRow}>
        <Pressable style={[styles.input, styles.dateTimeInput]} onPress={() => setShowDatePicker(true)}>
          <Text style={dueDate ? styles.inputText : styles.inputPlaceholder}>
            {dueDate ? formatDate(dueDate) : 'No due date'}
          </Text>
        </Pressable>
        <Pressable style={[styles.input, styles.dateTimeInput]} onPress={() => setShowTimePicker(true)}>
          <Text style={dueDate ? styles.inputText : styles.inputPlaceholder}>
            {dueDate ? formatTime(dueDate) : '--:--'}
          </Text>
        </Pressable>
      </View>
      {dueDate && (
        <Pressable onPress={() => setDueDate(null)}>
          <Text style={styles.clearDate}>Clear date</Text>
        </Pressable>
      )}
      {showDatePicker && (
        <DateTimePicker
          value={dueDate ?? new Date()}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_event, selected) => {
            setShowDatePicker(false);
            if (selected) {
              setDueDate(mergeDatePart(dueDate, selected));
            }
          }}
        />
      )}
      {showTimePicker && (
        <DateTimePicker
          value={dueDate ?? new Date()}
          mode="time"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_event, selected) => {
            setShowTimePicker(false);
            if (selected) {
              setDueDate(mergeTimePart(dueDate, selected));
            }
          }}
        />
      )}

      {dueDate && (
        <>
          <Text style={styles.label}>Repeat</Text>
          <View style={styles.chips}>
            {RECURRENCES.map(r => (
              <Chip key={r} label={RECURRENCE_LABEL[r]} active={recurrence === r} onPress={() => setRecurrence(r)} />
            ))}
          </View>

          <Text style={styles.label}>Remind me early</Text>
          <View style={styles.chips}>
            {LEAD_OPTIONS.map(o => (
              <Chip key={o.label} label={o.label} active={lead === o.value} onPress={() => setLead(o.value)} />
            ))}
          </View>

          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text style={styles.switchTitle}>Alarm mode</Text>
              <Text style={styles.switchHint}>Rings and stays on screen until you tap Done or Snooze.</Text>
            </View>
            <Switch
              value={alertStyle === 'alarm'}
              onValueChange={v => setAlertStyle(v ? 'alarm' : 'notification')}
              trackColor={{true: colors.primary, false: colors.border}}
            />
          </View>
        </>
      )}

      <View style={styles.switchRow}>
        <View style={styles.flex}>
          <Text style={styles.switchTitle}>Pin to top</Text>
          <Text style={styles.switchHint}>Keeps this task first and on your widget.</Text>
        </View>
        <Switch
          value={pinned}
          onValueChange={setPinned}
          trackColor={{true: colors.primary, false: colors.border}}
        />
      </View>

      <Text style={styles.label}>Subtasks</Text>
      {subtasks.map(s => (
        <View key={s.key} style={styles.subRow}>
          <Pressable onPress={() => handleToggleSubtask(s)} hitSlop={8}>
            <View style={[styles.subBox, s.done && styles.subBoxDone]}>
              {s.done && <Text style={styles.subCheck}>✓</Text>}
            </View>
          </Pressable>
          <Text style={[styles.subText, s.done && styles.subTextDone]}>{s.title}</Text>
          <Pressable onPress={() => handleRemoveSubtask(s)} hitSlop={8}>
            <Text style={styles.subRemove}>✕</Text>
          </Pressable>
        </View>
      ))}
      <View style={styles.subAdd}>
        <TextInput
          style={[styles.input, styles.flex]}
          placeholder="Add a step"
          placeholderTextColor={colors.textMuted}
          value={newSubtask}
          onChangeText={setNewSubtask}
          onSubmitEditing={handleAddSubtask}
          returnKeyType="done"
        />
        <Pressable style={styles.subAddBtn} onPress={handleAddSubtask}>
          <Text style={styles.subAddText}>Add</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>How long will it take?</Text>
      <View style={styles.chips}>
        <Chip label="Not sure" active={estimate === null} onPress={() => setEstimate(null)} />
        {ESTIMATES.map(m => (
          <Chip key={m} label={formatMinutes(m)} active={estimate === m} onPress={() => setEstimate(m)} />
        ))}
      </View>

      <Text style={styles.label}>Waiting on someone?</Text>
      <TextInput
        style={styles.waitingInput}
        placeholder="e.g. Rahul's reply (leave empty if not)"
        placeholderTextColor={colors.textMuted}
        value={waitingOn}
        onChangeText={setWaitingOn}
        maxLength={60}
      />
      {waitingOn.trim() !== '' && (
        <Text style={styles.waitingHint}>
          It stays out of the "Up next" spotlight. Set the due date as your follow-up day.
        </Text>
      )}

      <Text style={styles.label}>Priority</Text>
      <View style={styles.chips}>
        {PRIORITIES.map(p => (
          <Chip key={p} label={priorityLabel[p]} active={priority === p} onPress={() => setPriority(p)} />
        ))}
      </View>

      <Text style={styles.label}>Status</Text>
      <View style={styles.chips}>
        {STATUSES.map(s => (
          <Chip key={s} label={statusLabel[s]} active={status === s} onPress={() => setStatus(s)} />
        ))}
      </View>

      <Text style={styles.label}>Category</Text>
      <View style={styles.chips}>
        <Chip label="None" active={categoryId === null} onPress={() => setCategoryId(null)} />
        {categories.map(c => (
          <Chip key={c.id} label={c.name} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
        ))}
      </View>

      <Pressable style={styles.saveButton} onPress={handleSave}>
        <Text style={styles.saveButtonText}>{isEditing ? 'Save changes' : 'Create task'}</Text>
      </Pressable>

      {isEditing && (
        <Pressable style={styles.deleteButton} onPress={handleDelete}>
          <Text style={styles.deleteButtonText}>Delete task</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  waitingInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
  },
  waitingHint: {color: colors.textMuted, fontSize: 12, marginTop: 6},
  flex: {flex: 1},
  container: {flex: 1, backgroundColor: colors.background},
  content: {padding: 20, paddingBottom: 60},
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 22,
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
  },
  titleInput: {fontSize: 18, fontWeight: '700'},
  dateTimeRow: {flexDirection: 'row', gap: 8, marginTop: 10},
  dateTimeInput: {flex: 1},
  inputText: {color: colors.text, fontSize: 15},
  inputPlaceholder: {color: colors.textMuted, fontSize: 15},
  textArea: {textAlignVertical: 'top', minHeight: 80, marginTop: 10},
  clearDate: {color: colors.primary, fontSize: 12, marginTop: 8},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {color: colors.textMuted, fontSize: 13, fontWeight: '600'},
  chipTextActive: {color: colors.onPrimary},
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  switchTitle: {color: colors.text, fontSize: 15, fontWeight: '700'},
  switchHint: {color: colors.textMuted, fontSize: 12, marginTop: 2},
  subRow: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8},
  subBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subBoxDone: {backgroundColor: colors.primary},
  subCheck: {color: colors.onPrimary, fontSize: 12, fontWeight: '800'},
  subText: {flex: 1, color: colors.text, fontSize: 15},
  subTextDone: {color: colors.textMuted, textDecorationLine: 'line-through'},
  subRemove: {color: colors.textMuted, fontSize: 14},
  subAdd: {flexDirection: 'row', gap: 8, marginTop: 6},
  subAddBtn: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  subAddText: {color: colors.text, fontWeight: '700'},
  saveButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 32,
  },
  saveButtonText: {color: colors.onPrimary, fontSize: 16, fontWeight: '800'},
  deleteButton: {
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  deleteButtonText: {color: colors.danger, fontSize: 15, fontWeight: '600'},
});
