import React, {useCallback, useMemo, useState} from 'react';
import {Pressable, SectionList, StyleSheet, Text, TextInput, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import AppTabBar from '../components/AppTabBar';
import ScribeLock from '../components/ScribeLock';
import type {JournalEntry, RootStackParamList} from '../types';
import {getJournalDays, getJournalEntries} from '../db/database';
import {
  computeJournalStreak,
  journalPrompt,
  localDayKey,
  monthLabel,
  moodEmoji,
  parseDayKey,
  wordCount,
} from '../utils/journal';
import {colors, radius, shadow} from '../utils/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Journal'>;

type Section = {title: string; data: JournalEntry[]};

function EntryRow({entry, onPress}: {entry: JournalEntry; onPress: () => void}) {
  const day = parseDayKey(entry.entryDate);
  const preview = entry.body.trim().replace(/\s+/g, ' ');
  const heading = entry.title.trim() || preview.slice(0, 60) || 'Untitled entry';
  const emoji = moodEmoji(entry.mood);
  return (
    <Pressable
      accessibilityRole="button"
      style={({pressed}) => [styles.row, pressed && styles.rowPressed]}
      onPress={onPress}>
      <View style={styles.dateCol}>
        <Text style={styles.dateNum}>{day.getDate()}</Text>
        <Text style={styles.dateDow}>
          {day.toLocaleDateString(undefined, {weekday: 'short'}).toUpperCase()}
        </Text>
      </View>
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {heading}
          </Text>
          {emoji ? <Text style={styles.rowMood}>{emoji}</Text> : null}
        </View>
        {entry.title.trim() && preview ? (
          <Text style={styles.rowPreview} numberOfLines={2}>
            {preview}
          </Text>
        ) : null}
        <Text style={styles.rowMeta} numberOfLines={1}>
          {wordCount(entry.body)} words
          {entry.tags.length > 0 ? `  ·  ${entry.tags.map(t => `#${t}`).join(' ')}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

export default function JournalScreen({navigation}: Props) {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [streak, setStreak] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [rows, days] = await Promise.all([getJournalEntries(query), getJournalDays()]);
    setEntries(rows);
    setStreak(computeJournalStreak(days));
    setTotalCount(days.length);
    setLoading(false);
  }, [query]);

  useFocusEffect(
    useCallback(() => {
      load().catch(err => console.error('Failed to load journal', err));
    }, [load]),
  );

  const sections = useMemo<Section[]>(() => {
    const byMonth = new Map<string, JournalEntry[]>();
    for (const entry of entries) {
      const label = monthLabel(entry.entryDate);
      const list = byMonth.get(label);
      if (list) {
        list.push(entry);
      } else {
        byMonth.set(label, [entry]);
      }
    }
    return Array.from(byMonth, ([title, data]) => ({title, data}));
  }, [entries]);

  const today = localDayKey();
  const wroteToday = entries.some(e => e.entryDate === today);

  const header = (
    <View>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Scribe</Text>
        <Text style={styles.heroSub}>
          {streak > 0 ? `🔥 ${streak}-day streak` : 'Start your streak today'}
          {totalCount > 0 ? `  ·  ${totalCount} ${totalCount === 1 ? 'day' : 'days'} written` : ''}
        </Text>
      </View>
      {!wroteToday && !query && (
        <Pressable
          style={styles.promptCard}
          onPress={() => navigation.navigate('JournalEntry', {title: journalPrompt()})}>
          <Text style={styles.promptLabel}>TODAY'S PROMPT</Text>
          <Text style={styles.promptText}>{journalPrompt()}</Text>
          <Text style={styles.promptCta}>Write about it →</Text>
        </Pressable>
      )}
      <TextInput
        style={styles.search}
        placeholder="Search entries, words or #tags"
        placeholderTextColor={colors.textMuted}
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.flex}>
      <SectionList
        sections={sections}
        keyExtractor={item => String(item.id)}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        renderSectionHeader={({section}) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        renderItem={({item}) => (
          <EntryRow
            entry={item}
            onPress={() => navigation.navigate('JournalEntry', {entryId: item.id})}
          />
        )}
        ListEmptyComponent={
          loading ? undefined : (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>{query ? '🔎' : '📓'}</Text>
              <Text style={styles.emptyTitle}>{query ? 'No matches' : 'Scribe is empty'}</Text>
              <Text style={styles.emptySub}>
                {query
                  ? 'Try a different word or tag.'
                  : 'Write whatever is on your mind. It stays on this device.'}
              </Text>
            </View>
          )
        }
      />
      <Pressable
        accessibilityLabel="New journal entry"
        style={styles.fab}
        onPress={() => navigation.navigate('JournalEntry')}>
        <Text style={styles.fabIcon}>+</Text>
      </Pressable>
      </View>
      <AppTabBar active="scribe" />
      <ScribeLock />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  flex: {flex: 1},
  hero: {paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14},
  heroTitle: {color: colors.text, fontSize: 24, fontWeight: '800'},
  heroSub: {color: colors.textMuted, fontSize: 13, marginTop: 4},
  promptCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  promptLabel: {color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1},
  promptText: {color: colors.text, fontSize: 17, fontWeight: '600', marginTop: 6, lineHeight: 24},
  promptCta: {color: colors.primary, fontSize: 13, fontWeight: '700', marginTop: 10},
  search: {
    marginHorizontal: 16,
    marginBottom: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
  },
  listContent: {paddingBottom: 190},
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 6,
  },
  row: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 14,
    gap: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowPressed: {backgroundColor: colors.surfaceAlt},
  dateCol: {width: 42, alignItems: 'center'},
  dateNum: {color: colors.text, fontSize: 22, fontWeight: '800'},
  dateDow: {color: colors.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 0.5},
  rowBody: {flex: 1},
  rowTop: {flexDirection: 'row', alignItems: 'center', gap: 8},
  rowTitle: {flex: 1, color: colors.text, fontSize: 16, fontWeight: '700'},
  rowMood: {fontSize: 18},
  rowPreview: {color: colors.textMuted, fontSize: 13, marginTop: 4, lineHeight: 18},
  rowMeta: {color: colors.textMuted, fontSize: 11, marginTop: 6},
  empty: {alignItems: 'center', paddingTop: 50, paddingHorizontal: 32},
  emptyEmoji: {fontSize: 40, marginBottom: 8},
  emptyTitle: {color: colors.text, fontSize: 17, fontWeight: '700'},
  emptySub: {color: colors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center'},
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 104,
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
