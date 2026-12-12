import React, {useCallback, useMemo, useState} from 'react';
import {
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
import type {Category, RootStackParamList, SubtaskCount, Task} from '../types';
import {
  completeRunningTimersForTask,
  completeTask,
  createCategory,
  createTask,
  deleteTask,
  getCategories,
  getSetting,
  getSubtaskCounts,
  getTasks,
  getTotals,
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
import {syncWidget} from '../services/widget';
import {openWallet, walletAvailable} from '../services/wallet';
import {parseQuickAdd} from '../utils/quickAdd';
import {buildSections, type ViewKey} from '../utils/sections';
import TaskCard, {formatDueDate} from '../components/TaskCard';
import ActionSheet, {type SheetAction} from '../components/ActionSheet';
import {colors, greeting, radius, shadow} from '../utils/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

const VIEWS: {key: ViewKey; label: string}[] = [
  {key: 'today', label: 'Today'},
  {key: 'upcoming', label: 'Upcoming'},
  {key: 'all', label: 'All'},
  {key: 'done', label: 'Done'},
];

const CATEGORY_COLORS = ['#5B9BFF', '#FF7070', '#4FCB8B', '#F7B84F', '#A78BFA', '#38BDF8'];

export default function HomeScreen({navigation}: Props) {
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subtaskCounts, setSubtaskCounts] = useState<Map<number, SubtaskCount>>(new Map());
  const [view, setView] = useState<ViewKey>('today');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [quick, setQuick] = useState('');
  const [name, setName] = useState('');
  const [totals, setTotals] = useState({open: 0, done: 0, overdue: 0});
  const [loading, setLoading] = useState(true);
  const [menuTask, setMenuTask] = useState<Task | null>(null);

  const load = useCallback(async () => {
    const [taskRows, categoryRows, counts, totalRow, userName] = await Promise.all([
      getTasks(),
      getCategories(),
      getSubtaskCounts(),
      getTotals(),
      getSetting('userName'),
    ]);
    setTasks(taskRows);
    setCategories(categoryRows);
    setSubtaskCounts(new Map(counts.map(c => [c.taskId, c])));
    setTotals(totalRow);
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
  const sections = useMemo(() => buildSections(tasks, view, query), [tasks, view, query]);

  const todayStats = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const doneToday = tasks.filter(
      t => t.status === 'done' && t.completedAt && new Date(t.completedAt) >= start,
    ).length;
    const dueToday = tasks.filter(
      t => t.status !== 'done' && t.dueDate && new Date(t.dueDate) < end,
    ).length;
    const total = doneToday + dueToday;
    return {doneToday, dueToday, pct: total === 0 ? 0 : doneToday / total};
  }, [tasks]);

  const parsedPreview = useMemo(() => (quick.trim() ? parseQuickAdd(quick) : null), [quick]);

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
        const {task: updated} = await completeTask(task.id);
        await cancelTaskNotifications(task.id);
        await afterTaskChange(updated);
        const timerIds = await completeRunningTimersForTask(task.id);
        await Promise.all(timerIds.map(id => cancelTimerNotification(id)));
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
      {label: 'Edit', onPress: () => navigation.navigate('TaskForm', {taskId: task.id})},
      {
        label: 'Delete',
        destructive: true,
        onPress: async () => {
          const timerIds = await deleteTask(task.id);
          await cancelTaskNotifications(task.id);
          await Promise.all(timerIds.map(id => cancelTimerNotification(id)));
          await syncWidget();
          load();
        },
      },
    ];
  }, [menuTask, load, navigation]);

  const pct = Math.round(todayStats.pct * 100);

  const header = (
    <View>
      <View style={[styles.hero, {paddingTop: insets.top + 14}]}>
        <View style={styles.heroTop}>
          <View style={styles.flex}>
            <Text style={styles.greeting}>
              {greeting()}
              {name ? `, ${name}` : ''}
            </Text>
            <Text style={styles.heroSub}>
              {todayStats.dueToday === 0
                ? 'Nothing left for today 🎉'
                : `${todayStats.dueToday} to go today${totals.overdue ? ` · ${totals.overdue} overdue` : ''}`}
            </Text>
          </View>
          {walletAvailable && (
            <Pressable
              style={styles.iconBtn}
              onPress={() => openWallet()}
              hitSlop={8}
              accessibilityLabel="Open wallet">
              <Text style={styles.iconText}>💰</Text>
            </Pressable>
          )}
          <Pressable style={styles.iconBtn} onPress={() => setSearching(s => !s)} hitSlop={8}>
            <Text style={styles.iconText}>🔍</Text>
          </Pressable>
          <Pressable style={styles.iconBtn} onPress={() => navigation.navigate('Stats')} hitSlop={8}>
            <Text style={styles.iconText}>📊</Text>
          </Pressable>
          <Pressable style={styles.iconBtn} onPress={() => navigation.navigate('Profile')} hitSlop={8}>
            <Text style={styles.iconText}>⚙️</Text>
          </Pressable>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, {width: `${pct}%`}]} />
        </View>
        <Text style={styles.progressLabel}>
          {todayStats.doneToday} done today · {pct}%
        </Text>
      </View>

      {searching && (
        <TextInput
          style={styles.search}
          placeholder="Search tasks"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          autoFocus
          returnKeyType="search"
        />
      )}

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
        <Pressable
          style={[styles.quickBtn, !quick.trim() && styles.quickBtnOff]}
          onPress={handleQuickAdd}
          disabled={!quick.trim()}>
          <Text style={styles.quickBtnText}>Add</Text>
        </Pressable>
      </View>
      {parsedPreview && (parsedPreview.dueDate || parsedPreview.priority || parsedPreview.categoryName || parsedPreview.recurrence !== 'none') && (
        <View style={styles.previewRow}>
          {parsedPreview.dueDate && <Text style={styles.previewChip}>🗓 {formatDueDate(parsedPreview.dueDate.toISOString())}</Text>}
          {parsedPreview.priority && <Text style={styles.previewChip}>❗ {parsedPreview.priority}</Text>}
          {parsedPreview.recurrence !== 'none' && <Text style={styles.previewChip}>🔁 {parsedPreview.recurrence}</Text>}
          {parsedPreview.categoryName && <Text style={styles.previewChip}>#{parsedPreview.categoryName}</Text>}
        </View>
      )}

      <View style={styles.tabs}>
        {VIEWS.map(v => (
          <Pressable
            key={v.key}
            style={[styles.tab, view === v.key && styles.tabActive]}
            onPress={() => setView(v.key)}>
            <Text style={[styles.tabText, view === v.key && styles.tabTextActive]}>{v.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <SectionList
        sections={sections}
        keyExtractor={item => String(item.id)}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        renderSectionHeader={({section}) => (
          <View style={styles.sectionHeader}>
            <Text
              style={[
                styles.sectionTitle,
                section.accent === 'danger' && {color: colors.danger},
                section.accent === 'primary' && {color: colors.primary},
              ]}>
              {section.title}
            </Text>
            <Text style={styles.sectionCount}>{section.data.length}</Text>
          </View>
        )}
        renderItem={({item}) => (
          <TaskCard
            task={item}
            category={item.categoryId ? categoryMap.get(item.categoryId) : undefined}
            subtasks={subtaskCounts.get(item.id)}
            onPress={() => navigation.navigate('TaskForm', {taskId: item.id})}
            onLongPress={() => handleLongPress(item)}
            onToggleDone={() => handleToggleDone(item)}
          />
        )}
        ListEmptyComponent={
          loading ? undefined : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyEmoji}>{view === 'done' ? '🏁' : query ? '🔎' : '✨'}</Text>
              <Text style={styles.emptyStateText}>
                {query ? 'No matches' : view === 'done' ? 'Nothing completed yet' : 'All clear'}
              </Text>
              <Text style={styles.emptyStateSubtext}>
                {query ? 'Try a different search.' : 'Type in Quick add above, or tap + for details.'}
              </Text>
            </View>
          )
        }
      />

      <View style={[styles.fabRow, {bottom: 24 + insets.bottom}]}>
        <Pressable style={styles.fabSecondary} onPress={() => navigation.navigate('Timers')}>
          <Text style={styles.fabSecondaryText}>⏱ Focus</Text>
        </Pressable>
        <Pressable style={styles.fab} onPress={() => navigation.navigate('TaskForm')}>
          <Text style={styles.fabIcon}>+</Text>
        </Pressable>
      </View>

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
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 18,
    backgroundColor: colors.surface,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    marginBottom: 14,
  },
  heroTop: {flexDirection: 'row', alignItems: 'center', gap: 6},
  greeting: {color: colors.text, fontSize: 22, fontWeight: '800'},
  heroSub: {color: colors.textMuted, fontSize: 13, marginTop: 3},
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {fontSize: 16},
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surfaceAlt,
    marginTop: 16,
    overflow: 'hidden',
  },
  progressFill: {height: 8, borderRadius: 4, backgroundColor: colors.success},
  progressLabel: {color: colors.textMuted, fontSize: 12, marginTop: 6},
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
  quickWrap: {
    flexDirection: 'row',
    marginHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  quickInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  quickBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  quickBtnOff: {opacity: 0.4},
  quickBtnText: {color: colors.onPrimary, fontWeight: '800'},
  previewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginHorizontal: 16,
    marginTop: 8,
  },
  previewChip: {
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    padding: 4,
  },
  tab: {flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.pill},
  tabActive: {backgroundColor: colors.primary},
  tabText: {color: colors.textMuted, fontSize: 13, fontWeight: '700'},
  tabTextActive: {color: colors.onPrimary},
  listContent: {paddingBottom: 140},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 4,
  },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  sectionCount: {color: colors.textMuted, fontSize: 12, fontWeight: '700'},
  emptyState: {alignItems: 'center', paddingTop: 60, paddingHorizontal: 32},
  emptyEmoji: {fontSize: 40, marginBottom: 8},
  emptyStateText: {color: colors.text, fontSize: 17, fontWeight: '700'},
  emptyStateSubtext: {color: colors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center'},
  fabRow: {
    position: 'absolute',
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fabSecondary: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  fabSecondaryText: {color: colors.text, fontWeight: '700', fontSize: 14},
  fab: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  fabIcon: {color: colors.onPrimary, fontSize: 30, fontWeight: '700', lineHeight: 32},
});
