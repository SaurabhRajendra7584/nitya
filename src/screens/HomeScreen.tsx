import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Alert, 
  Keyboard,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {Category, JournalEntry, RootStackParamList, SubtaskCount, Task} from '../types';
import {
  createCategory,
  createTask,
  deleteTask,
  getCategories,
  getJournalEntries,
  getSetting,
  getSubtaskCounts,
  getTasks,
  setTaskPinned,
  setTaskStatus,
  snoozeTask,
} from '../db/database';
import {
  afterTaskChange,
  cancelTaskNotifications,
  cancelTimerNotification,
  SNOOZE_MINUTES,
} from '../services/notifications';
import {removeTaskFromCalendar} from '../services/calendar';
import {syncWidget} from '../services/widget';
import {markTaskDone, moveTaskToDay} from '../services/taskActions';
import {openWalletExpense, walletAvailable} from '../services/wallet';
import {parseQuickAdd} from '../utils/quickAdd';
import {listenOnce, speechAvailable} from '../services/speech';
import {buildSections} from '../utils/sections';
import TaskCard, {formatDueDate} from '../components/TaskCard';
import ActionSheet, {type SheetAction} from '../components/ActionSheet';
import AppTabBar from '../components/AppTabBar';
import DateOrb from '../components/DateOrb';
import {countsByDay, dayDiff, sameDay, startOfDay, tasksForDay} from '../utils/dayView';
import {localDayKey} from '../utils/journal';
import {formatMinutes, minutesByDay} from '../utils/planning';
import {colors, pastel, shadow, greeting, priorityLabel, radius} from '../utils/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

const rowTints = [colors.surface, pastel.sand, pastel.sky, pastel.rose, pastel.lavender];
const CATEGORY_COLORS = ['#5B9BFF', '#FF7070', '#4FCB8B', '#F7B84F', '#A78BFA', '#38BDF8'];

export default function HomeScreen({navigation}: Props) {
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subtaskCounts, setSubtaskCounts] = useState<Map<number, SubtaskCount>>(new Map());
  const [day, setDay] = useState<Date>(() => startOfDay(new Date()));
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [quick, setQuick] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [menuTask, setMenuTask] = useState<Task | null>(null);
  const [movingTask, setMovingTask] = useState<Task | null>(null);

  const load = useCallback(async () => {
    const [taskRows, categoryRows, counts, userName] = await Promise.all([
      getTasks(),
      getCategories(),
      getSubtaskCounts(),
      getSetting('userName'),
    ]);
    setTasks(taskRows);
    setCategories(categoryRows);
    setSubtaskCounts(new Map(counts.map(c => [c.taskId, c])));
    setName(userName?.trim() ?? '');
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      syncWidget();
    }, [load]),
  );

  const categoryMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);
  const today = useMemo(() => startOfDay(new Date()), []);
  const dayTasks = useMemo(() => tasksForDay(tasks, day), [tasks, day]);
  const dayCounts = useMemo(
    () => countsByDay(tasks.filter(t => t.status !== 'done'), localDayKey),
    [tasks],
  );
  const searchSections = useMemo(() => buildSections(tasks, 'all', query), [tasks, query]);
  const dayMinutes = useMemo(() => minutesByDay(tasks, localDayKey), [tasks]);
  const [scribeHits, setScribeHits] = useState<JournalEntry[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    const q = query.trim();
    if (!searching || !q) {
      setScribeHits([]);
      return;
    }
    let alive = true;
    // Search reaches into Scribe too, so one box finds a task or a diary line.
    getJournalEntries(q)
      .then(rows => alive && setScribeHits(rows.slice(0, 20)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [query, searching]);
  const isToday = sameDay(day, today);
  const offset = dayDiff(day, today);
  // The hero is the first open task that is not already late; late ones follow in the list.
  const hero = useMemo(() => {
    // Tasks waiting on someone else never take the spotlight.
    const open = dayTasks.filter(t => t.status !== 'done' && !t.waitingOn);
    return (
      open.find(t => !t.dueDate || new Date(t.dueDate).getTime() >= startOfDay(day).getTime()) ??
      open[0] ??
      null
    );
  }, [dayTasks, day]);
  const rest = useMemo(() => dayTasks.filter(t => t !== hero), [dayTasks, hero]);
  const doneOnDay = dayTasks.filter(t => t.status === 'done').length;

  const parsedPreview = useMemo(() => (quick.trim() ? parseQuickAdd(quick) : null), [quick]);

  const [listening, setListening] = useState(false);
  const handleVoice = async () => {
    setListening(true);
    try {
      const heard = await listenOnce();
      if (heard) {
        setQuick(heard);
      }
    } catch (e: any) {
      Alert.alert('Voice input', e?.message ?? 'Could not listen');
    } finally {
      setListening(false);
    }
  };

  const handleQuickAdd = async () => {
    if (!quick.trim()) {
      return;
    }
    const parsed = parseQuickAdd(quick);
    let categoryId: number | null = null;
    if (parsed.categoryName) {
      const existing = categories.find(
        c => c.name.toLowerCase() === parsed.categoryName!.toLowerCase(),
      );
      if (existing) {
        categoryId = existing.id;
      } else {
        try {
          const color = CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length];
          categoryId = await createCategory(parsed.categoryName, color);
        } catch {
          categoryId = null;
        }
      }
    }
    const input = {
      title: parsed.title,
      description: null,
      dueDate: parsed.dueDate ? parsed.dueDate.toISOString() : null,
      reminderLeadMinutes: null,
      priority: parsed.priority ?? ('medium' as const),
      status: 'pending' as const,
      categoryId,
      recurrence: parsed.recurrence,
      alertStyle: 'notification' as const,
      pinned: 0,
    };
    const id = await createTask(input);
    await afterTaskChange({id, ...input} as unknown as Task);
    setQuick('');
    Keyboard.dismiss();
    await load();
  };

  const handleToggleDone = useCallback(
    async (task: Task) => {
      if (task.status === 'done') {
        await setTaskStatus(task.id, 'pending');
        await afterTaskChange({...task, status: 'pending'});
      } else {
        // Recurring tasks roll forward to their next occurrence instead of staying done.
        await markTaskDone(task.id);
      }
      load();
    },
    [load],
  );

  const handleLongPress = useCallback((task: Task) => setMenuTask(task), []);

  const menuActions = useMemo<SheetAction[]>(() => {
    const task = menuTask;
    if (!task) {
      return [];
    }
    return [
      {
        label: task.pinned === 1 ? 'Unpin' : 'Pin to top',
        onPress: async () => {
          await setTaskPinned(task.id, task.pinned !== 1);
          await syncWidget();
          load();
        },
      },
      {
        label: `Snooze ${SNOOZE_MINUTES} min`,
        onPress: async () => {
          const updated = await snoozeTask(task.id, SNOOZE_MINUTES);
          await afterTaskChange(updated);
          load();
        },
      },
      {label: 'Move to another day…', onPress: () => setMovingTask(task)},
      ...(walletAvailable
        ? [{label: 'Log an expense for this', onPress: () => openWalletExpense(task.title)}]
        : []),
      {label: 'Edit', onPress: () => navigation.navigate('TaskForm', {taskId: task.id})},
      {
        label: 'Delete',
        destructive: true,
        onPress: async () => {
          await removeTaskFromCalendar(task.id);
          const timerIds = await deleteTask(task.id);
          await cancelTaskNotifications(task.id);
          await Promise.all(timerIds.map(id => cancelTimerNotification(id)));
          await syncWidget();
          load();
        },
      },
    ];
  }, [menuTask, load, navigation]);

  const WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const MO = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const dateLabel = `${WD[day.getDay()]} ${day.getDate()} ${MO[day.getMonth()]}`;
  const relative = isToday
    ? 'TODAY'
    : offset === 1
      ? 'TOMORROW'
      : offset === -1
        ? 'YESTERDAY'
        : offset > 0
          ? `IN ${offset} DAYS`
          : `${-offset} DAYS AGO`;
  const lead = isToday
    ? `${greeting()}${name ? `, ${name}` : ''}`
    : offset < 0
      ? 'Looking back'
      : 'Planning ahead';
  const timeOf = (t: Task) =>
    t.dueDate
      ? new Date(t.dueDate).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
      : 'anytime';
  const searchingNow = searching && query.trim().length > 0;
  const categoryName = hero?.categoryId ? categoryMap.get(hero.categoryId)?.name : undefined;

  const kicker = hero
    ? isToday
      ? `UP NEXT · ${timeOf(hero).toUpperCase()}`
      : offset > 0
        ? `FIRST UP · ${timeOf(hero).toUpperCase()}`
        : 'STILL OPEN'
    : dayTasks.length
      ? `${doneOnDay} COMPLETED`
      : offset < 0
        ? 'NOTHING LOGGED'
        : 'FREE DAY';
  const emptyTitle = hero
    ? hero.title
    : dayTasks.length
      ? isToday
        ? 'All done.'
        : 'Everything finished.'
      : offset < 0
        ? 'A quiet day.'
        : 'Nothing planned.';

  const sections = searchingNow
    ? searchSections
    : [
        {
          key: 'rest',
          title: isToday ? 'LATER TODAY' : offset < 0 ? 'ALSO ON THIS DAY' : 'ALSO PLANNED',
          data: rest,
        },
      ];

  const header = searchingNow ? null : (
    <View style={[styles.hero, {paddingTop: insets.top + 12}]}>
      <View style={styles.heroTop}>
        <View style={styles.flex}>
          <Text style={styles.greeting}>{lead}</Text>
          <Text style={styles.dateLine}>
            {dateLabel} · {relative}
          </Text>
        </View>
      </View>

      <View style={styles.heroCard}>
      <Text style={styles.kicker}>{kicker}</Text>
      <Text style={styles.heroTitle} numberOfLines={4}>
        {emptyTitle}
      </Text>
      {hero && (
        <Text style={styles.heroMeta}>
          {[
            categoryName,
            `${priorityLabel[hero.priority]} priority`,
            hero.estimateMinutes ? formatMinutes(hero.estimateMinutes) : null,
            subtaskCounts.get(hero.id)?.total
              ? `${subtaskCounts.get(hero.id)!.done}/${subtaskCounts.get(hero.id)!.total} steps`
              : null,
            hero.recurrence !== 'none' ? `repeats ${hero.recurrence}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      )}
      {hero && (
        <View style={styles.heroBtns}>
          <Pressable
            style={styles.btnGhost}
            onPress={async () => {
              if (isToday) {
                const updated = await snoozeTask(hero.id, SNOOZE_MINUTES);
                await afterTaskChange(updated);
                load();
              } else {
                navigation.navigate('TaskForm', {taskId: hero.id});
              }
            }}>
            <Text style={styles.btnGhostText}>{isToday ? `Snooze ${SNOOZE_MINUTES}m` : 'Edit'}</Text>
          </Pressable>
          <Pressable style={styles.btnSolid} onPress={() => handleToggleDone(hero)}>
            <Text style={styles.btnSolidText}>Done</Text>
          </Pressable>
        </View>
      )}
      </View>

      <View style={styles.quickWrap}>
        <TextInput
          style={styles.quickInput}
          placeholder='Quick add: "Call mom tomorrow 6pm !high #Personal"'
          placeholderTextColor={colors.textMuted}
          value={quick}
          onChangeText={setQuick}
          onSubmitEditing={handleQuickAdd}
          returnKeyType="done"
        />
        {speechAvailable && quick.trim().length === 0 && (
          <Pressable style={[styles.quickBtn, styles.micBtn]} onPress={handleVoice} disabled={listening}>
            <Text style={[styles.quickBtnText, styles.micText]}>{listening ? 'Listening…' : 'Mic'}</Text>
          </Pressable>
        )}
        {quick.trim().length > 0 && (
          <Pressable style={styles.quickBtn} onPress={handleQuickAdd}>
            <Text style={styles.quickBtnText}>Add</Text>
          </Pressable>
        )}
      </View>
      {parsedPreview &&
        (parsedPreview.dueDate ||
          parsedPreview.priority ||
          parsedPreview.categoryName ||
          parsedPreview.recurrence !== 'none') && (
          <View style={styles.previewRow}>
            {parsedPreview.dueDate && (
              <Text style={styles.previewChip}>{formatDueDate(parsedPreview.dueDate.toISOString())}</Text>
            )}
            {parsedPreview.priority && <Text style={styles.previewChip}>{parsedPreview.priority}</Text>}
            {parsedPreview.recurrence !== 'none' && (
              <Text style={styles.previewChip}>{parsedPreview.recurrence}</Text>
            )}
            {parsedPreview.categoryName && (
              <Text style={styles.previewChip}>#{parsedPreview.categoryName}</Text>
            )}
          </View>
        )}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.flex}>
        <View style={[styles.topBar, {top: insets.top + 8}]} pointerEvents="box-none">
          <Pressable style={styles.topBtn} onPress={() => setSearching(s => !s)} hitSlop={6}>
            <Text style={styles.topBtnText}>{searching ? 'Close' : 'Search'}</Text>
          </Pressable>
          <Pressable style={styles.topBtn} onPress={() => navigation.navigate('Plan')} hitSlop={6}>
            <Text style={styles.topBtnText}>Plan</Text>
          </Pressable>
          <Pressable style={styles.topBtn} onPress={() => setMoreOpen(true)} hitSlop={6}>
            <Text style={styles.topBtnText}>More</Text>
          </Pressable>
        </View>

        <SectionList
          sections={sections}
          keyExtractor={item => String(item.id)}
          ListHeaderComponent={
            <View>
              {searching && (
                <TextInput
                  style={[styles.search, {marginTop: insets.top + 56}]}
                  placeholder="Search tasks and Scribe"
                  placeholderTextColor={colors.textMuted}
                  value={query}
                  onChangeText={setQuery}
                  autoFocus
                  returnKeyType="search"
                />
              )}
              {header}
            </View>
          }
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          renderSectionHeader={({section}) =>
            section.data.length === 0 ? null : (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.sectionCount}>{section.data.length}</Text>
              </View>
            )
          }
          renderItem={({item, index}) => (
            <TaskCard
              tint={item.status === 'done' ? undefined : rowTints[index % rowTints.length]}
              task={item}
              category={item.categoryId ? categoryMap.get(item.categoryId) : undefined}
              subtasks={subtaskCounts.get(item.id)}
              onPress={() => navigation.navigate('TaskForm', {taskId: item.id})}
              onLongPress={() => handleLongPress(item)}
              onToggleDone={() => handleToggleDone(item)}
            />
          )}
          ListFooterComponent={
            searchingNow && scribeHits.length > 0 ? (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>SCRIBE</Text>
                  <Text style={styles.sectionCount}>{scribeHits.length}</Text>
                </View>
                {scribeHits.map(e => (
                  <Pressable
                    key={e.id}
                    style={styles.noteHit}
                    onPress={() => navigation.navigate('JournalEntry', {entryId: e.id})}>
                    <Text style={styles.noteHitTitle} numberOfLines={1}>
                      {e.title || e.body.split('\n')[0] || 'Untitled'}
                    </Text>
                    <Text style={styles.noteHitMeta} numberOfLines={1}>
                      {e.entryDate} · {e.body.replace(/\s+/g, ' ').slice(0, 80)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            searchingNow && !loading && scribeHits.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>No matches</Text>
                <Text style={styles.emptyStateSubtext}>Try a different search.</Text>
              </View>
            ) : undefined
          }
        />

        <View style={styles.fabRow}>
          <Pressable style={styles.fabSecondary} onPress={() => navigation.navigate('Timers')}>
            <Text style={styles.fabSecondaryText}>Focus timer</Text>
          </Pressable>
          <Pressable
            style={styles.fab}
            onPress={() => navigation.navigate('TaskForm')}
            accessibilityLabel="New task">
            <Text style={styles.fabIcon}>+</Text>
          </Pressable>
        </View>

        {!searching && (
          <DateOrb
            selected={day}
            today={today}
            counts={dayCounts}
            minutes={dayMinutes}
            onSelect={setDay}
            moving={movingTask?.title ?? null}
            onCancelMove={() => setMovingTask(null)}
            onPick={async target => {
              const task = movingTask;
              setMovingTask(null);
              if (task) {
                await moveTaskToDay(task.id, target);
                setDay(target);
                load();
              }
            }}
          />
        )}
      </View>

      <AppTabBar active="doit" />

      <ActionSheet
        visible={moreOpen}
        title="Nitya"
        actions={[
          {label: 'Plan my day', onPress: () => navigation.navigate('Plan')},
          {label: 'Habits', onPress: () => navigation.navigate('Habits')},
          {label: 'Focus timers', onPress: () => navigation.navigate('Timers')},
          {label: 'Insights', onPress: () => navigation.navigate('Stats')},
          {label: 'Year in review', onPress: () => navigation.navigate('Review')},
          {label: 'Backup & restore', onPress: () => navigation.navigate('Backup')},
          {label: 'Settings', onPress: () => navigation.navigate('Profile')},
        ]}
        onClose={() => setMoreOpen(false)}
      />

      <ActionSheet
        visible={menuTask !== null}
        title={menuTask?.title ?? ''}
        subtitle={menuTask ? formatDueDate(menuTask.dueDate) : undefined}
        actions={menuActions}
        onClose={() => setMenuTask(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  container: {flex: 1, backgroundColor: colors.background},
  topBar: {
    position: 'absolute',
    right: 14,
    zIndex: 5,
    flexDirection: 'row',
    gap: 6,
  },
  topBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  topBtnText: {color: colors.text, fontSize: 12, fontWeight: '700'},
  noteHit: {
    marginHorizontal: 16,
    marginVertical: 5,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  noteHitTitle: {color: colors.text, fontSize: 15, fontWeight: '700'},
  noteHitMeta: {color: colors.textMuted, fontSize: 12, marginTop: 3},
  hero: {paddingHorizontal: 22, paddingBottom: 6, paddingRight: 80},
  heroTop: {flexDirection: 'row', alignItems: 'center', marginTop: 44},
  greeting: {color: colors.textMuted, fontSize: 15, fontWeight: '500'},
  dateLine: {color: colors.text, fontSize: 12, fontWeight: '800', letterSpacing: 2, marginTop: 4},
  heroCard: {
    backgroundColor: colors.hero,
    borderRadius: 28,
    padding: 20,
    marginTop: 22,
    marginRight: -58,
    overflow: 'hidden',
  },
  kicker: {
    color: colors.heroInk,
    opacity: 0.75,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  heroTitle: {
    color: colors.heroInk,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '800',
    letterSpacing: -0.6,
    marginTop: 8,
  },
  heroMeta: {color: colors.heroInk, opacity: 0.8, fontSize: 13, marginTop: 8},
  heroBtns: {flexDirection: 'row', gap: 10, marginTop: 18},
  btnGhost: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: radius.pill,
    backgroundColor: '#FFFFFF99',
  },
  btnGhostText: {color: colors.heroInk, fontSize: 14, fontWeight: '700'},
  btnSolid: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.heroInk,
  },
  btnSolidText: {color: colors.onPrimary, fontSize: 14, fontWeight: '800'},
  search: {
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
  },
  quickWrap: {flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 28},
  quickInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  quickBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  quickBtnText: {color: colors.onPrimary, fontWeight: '800'},
  micBtn: {backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border},
  micText: {color: colors.text},
  previewRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8},
  previewChip: {
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.hairline,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  listContent: {paddingBottom: 200},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 22,
    paddingRight: 80,
    paddingTop: 26,
    paddingBottom: 6,
  },
  sectionTitle: {color: colors.faint, fontSize: 11, fontWeight: '800', letterSpacing: 2},
  sectionCount: {color: colors.faint, fontSize: 12, fontWeight: '700'},
  emptyState: {alignItems: 'center', paddingTop: 60, paddingHorizontal: 32},
  emptyStateText: {color: colors.text, fontSize: 17, fontWeight: '700'},
  emptyStateSubtext: {color: colors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center'},
  fabRow: {
    position: 'absolute',
    left: 20,
    bottom: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fabSecondary: {
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fabSecondaryText: {color: colors.text, fontWeight: '700', fontSize: 14},
  fab: {
    width: 58,
    height: 58,
    borderRadius: 21,
    backgroundColor: colors.accent,
    ...shadow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabIcon: {color: colors.text, fontSize: 30, fontWeight: '700', lineHeight: 32},
});
