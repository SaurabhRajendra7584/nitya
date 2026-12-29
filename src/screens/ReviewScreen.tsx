import React, {useCallback, useState} from 'react';
import {Pressable, ScrollView, Share, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {getCategories, getHabitLogs, getJournalEntries, getTasks} from '../db/database';
import {buildYearReview, type YearReview} from '../utils/review';
import {MOODS} from '../utils/journal';
import {colors, radius} from '../utils/theme';

function niceDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], {day: 'numeric', month: 'long'});
}

/** "Wrapped"-style summary of the year: tasks, writing and habits. Nothing leaves the phone unless shared. */
export default function ReviewScreen() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [review, setReview] = useState<YearReview | null>(null);

  const load = useCallback(async () => {
    const [tasks, cats, entries, logs] = await Promise.all([
      getTasks(),
      getCategories(),
      getJournalEntries(),
      getHabitLogs(`${year}-01-01`),
    ]);
    setReview(buildYearReview(year, tasks, cats, entries, logs));
  }, [year]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!review) {
    return <View style={styles.container} />;
  }
  const mood = review.topMood ? MOODS.find(m => m.key === review.topMood) : null;

  const lines = [
    `My ${review.year} in Nitya`,
    `${review.tasksDone} tasks done`,
    review.bestDay ? `Best day: ${niceDate(review.bestDay.date)} (${review.bestDay.count} tasks)` : null,
    review.busiestWeekday ? `Most productive on ${review.busiestWeekday}s` : null,
    review.bestMonth ? `Biggest month: ${review.bestMonth}` : null,
    review.entries ? `${review.entries} journal entries, ${review.words} words` : null,
    review.habitCheckIns ? `${review.habitCheckIns} habit check-ins` : null,
  ].filter(Boolean) as string[];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.yearRow}>
        <Pressable onPress={() => setYear(y => y - 1)} hitSlop={10} accessibilityLabel="Previous year">
          <Text style={styles.arrow}>‹</Text>
        </Pressable>
        <Text style={styles.kicker}>YEAR IN REVIEW · {review.year}</Text>
        <Pressable
          onPress={() => setYear(y => Math.min(new Date().getFullYear(), y + 1))}
          hitSlop={10}
          accessibilityLabel="Next year">
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      </View>

      <Text style={styles.hero}>{review.tasksDone}</Text>
      <Text style={styles.heroLabel}>tasks finished</Text>

      <View style={styles.grid}>
        <Tile label="Best day" value={review.bestDay ? niceDate(review.bestDay.date) : '—'} sub={review.bestDay ? `${review.bestDay.count} tasks` : undefined} />
        <Tile label="Strongest weekday" value={review.busiestWeekday ?? '—'} />
        <Tile label="Biggest month" value={review.bestMonth ?? '—'} />
        <Tile label="Most done in" value={review.topCategory ?? '—'} />
        <Tile label="Scribe" value={`${review.entries} entries`} sub={`${review.words.toLocaleString()} words`} />
        <Tile label="Usual mood" value={mood ? `${mood.emoji} ${mood.label}` : '—'} />
        <Tile label="Habit check-ins" value={String(review.habitCheckIns)} />
      </View>

      <Pressable style={styles.share} onPress={() => Share.share({message: lines.join('\n')})}>
        <Text style={styles.shareText}>Share my year</Text>
      </Pressable>
      <Text style={styles.note}>Only the summary above is shared, never your tasks or notes.</Text>
    </ScrollView>
  );
}

function Tile({label, value, sub}: {label: string; value: string; sub?: string}) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.tileValue} numberOfLines={2}>
        {value}
      </Text>
      {sub ? <Text style={styles.tileSub}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  content: {padding: 20, paddingBottom: 60},
  yearRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  arrow: {color: colors.text, fontSize: 28, paddingHorizontal: 8},
  kicker: {color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 2},
  hero: {color: colors.text, fontSize: 96, fontWeight: '800', letterSpacing: -4, marginTop: 24},
  heroLabel: {color: colors.textMuted, fontSize: 16, marginTop: -6},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 28},
  tile: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 14,
  },
  tileLabel: {color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1.5},
  tileValue: {color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 6},
  tileSub: {color: colors.textMuted, fontSize: 12, marginTop: 2},
  share: {
    marginTop: 26,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    alignItems: 'center',
    paddingVertical: 15,
  },
  shareText: {color: colors.onPrimary, fontWeight: '800', fontSize: 15},
  note: {color: colors.faint, fontSize: 12, textAlign: 'center', marginTop: 10},
});
