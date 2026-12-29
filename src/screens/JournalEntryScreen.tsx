import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Alert, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {JournalMood, RootStackParamList} from '../types';
import {deleteJournalEntry, getJournalEntry, saveJournalEntry} from '../db/database';
import {
  addDays,
  formatEntryDate,
  localDayKey,
  moodEmoji,
  MOODS,
  parseTags,
  wordCount,
} from '../utils/journal';
import {colors, radius} from '../utils/theme';
import ActionSheet, {type SheetAction} from '../components/ActionSheet';
import ScribeLock from '../components/ScribeLock';
import {TEMPLATES} from '../scribe/templates';
import RichEditor, {type ExportKind, type RichEditorHandle} from '../components/RichEditor';
import {
  extensionOf,
  MIME,
  pickFile,
  printHtml,
  renderPdf,
  safeFilename,
  saveFile,
} from '../scribe/files';

type Props = NativeStackScreenProps<RootStackParamList, 'JournalEntry'>;

type Meta = {
  title: string;
  mood: JournalMood | null;
  tags: string;
  entryDate: string;
};

const MAX_PDF_PAGES = 15;

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Entries written before rich text existed only have plain text; show it as paragraphs.
function plainToHtml(body: string): string {
  return body
    .split('\n')
    .map(l => `<div>${l ? escapeHtml(l) : '<br>'}</div>`)
    .join('');
}

export default function JournalEntryScreen({navigation, route}: Props) {
  const initialId = route.params?.entryId;
  const [meta, setMeta] = useState<Meta>({
    title: route.params?.title ?? TEMPLATES[route.params?.template ?? '']?.title ?? '',
    mood: null,
    tags: '',
    entryDate: route.params?.date ?? localDayKey(),
  });
  const [initialHtml, setInitialHtml] = useState<string | null>(
    initialId === undefined
      ? route.params?.sharedText
        ? route.params.sharedText
            .split('\n')
            .map(l => `<div>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;') || '<br>'}</div>`)
            .join('')
        : TEMPLATES[route.params?.template ?? '']?.html ?? ''
      : null,
  );
  const [words, setWords] = useState(0);
  const [details, setDetails] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const editor = useRef<RichEditorHandle>(null);
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const content = useRef({html: '', text: ''});
  const idRef = useRef<number | undefined>(initialId);
  const dirty = useRef(false);
  const loaded = useRef(initialId === undefined);

  useEffect(() => {
    if (initialId === undefined) {
      return;
    }
    getJournalEntry(initialId)
      .then(entry => {
        if (entry) {
          setMeta({
            title: entry.title,
            mood: entry.mood,
            tags: entry.tags.map(t => `#${t}`).join(' '),
            entryDate: entry.entryDate,
          });
          const html = entry.html || plainToHtml(entry.body);
          content.current = {html: entry.html, text: entry.body};
          setWords(wordCount(entry.body));
          setInitialHtml(html);
        } else {
          setInitialHtml('');
        }
        loaded.current = true;
      })
      .catch(err => {
        console.error('Failed to load entry', err);
        setInitialHtml('');
      });
  }, [initialId]);

  const updateMeta = useCallback((patch: Partial<Meta>) => {
    dirty.current = true;
    setMeta(prev => ({...prev, ...patch}));
  }, []);

  const onChange = useCallback((html: string, text: string) => {
    content.current = {html, text};
    dirty.current = true;
    setWords(wordCount(text));
  }, []);

  const persist = useCallback(async () => {
    const m = metaRef.current;
    const c = content.current;
    if (!loaded.current || !dirty.current) {
      return;
    }
    const hasImage = c.html.includes('<img');
    if (!c.text.trim() && !hasImage && !m.mood && !m.tags.trim() && idRef.current === undefined) {
      return;
    }
    idRef.current = await saveJournalEntry(
      {
        title: m.title.trim(),
        body: c.text,
        html: c.html,
        mood: m.mood,
        tags: parseTags(m.tags),
        entryDate: m.entryDate,
      },
      idRef.current,
    );
    dirty.current = false;
  }, []);

  useEffect(
    () =>
      navigation.addListener('beforeRemove', () => {
        persist().catch(err => console.error('Failed to save journal entry', err));
      }),
    [navigation, persist],
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      title: initialId === undefined ? 'New entry' : 'Entry',
      // eslint-disable-next-line react/no-unstable-nested-components
      headerRight: () => (
        <Pressable
          onPress={() => setMenu(true)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="More options">
          <Text style={styles.menuDots}>⋮</Text>
        </Pressable>
      ),
    });
  }, [navigation, initialId]);

  const exportName = () =>
    safeFilename(metaRef.current.title.trim() || `Scribe ${metaRef.current.entryDate}`);

  const startExport = (kind: ExportKind) => {
    const m = metaRef.current;
    setBusy('Preparing…');
    editor.current?.exportAs(kind, {
      title: m.title.trim(),
      date: formatEntryDate(m.entryDate),
      mood: m.mood ? `${moodEmoji(m.mood)} ${m.mood}` : '',
    });
  };

  const onExport = useCallback(
    async (e: {kind: ExportKind; base64?: string; html?: string}) => {
      try {
        const name = exportName();
        if (e.kind === 'pdf' && e.html) {
          await printHtml(name, e.html);
        } else if (e.base64) {
          const ext = e.kind === 'docx' ? 'docx' : 'txt';
          const saved = await saveFile(`${name}.${ext}`, MIME[ext], e.base64);
          if (saved) {
            Alert.alert('Saved', `${name}.${ext} was saved.`);
          }
        }
      } catch (err: any) {
        Alert.alert('Export failed', err?.message ?? 'Could not export this entry.');
      } finally {
        setBusy(null);
      }
    },
    [],
  );

  const onEditorError = useCallback((message: string) => {
    setBusy(null);
    Alert.alert('Scribe', message);
  }, []);

  const startImport = async () => {
    try {
      const file = await pickFile();
      if (!file) {
        return;
      }
      setBusy('Importing…');
      const ext = extensionOf(file.name);
      if (['txt', 'md', 'text', 'csv', 'log'].includes(ext) || file.mime.startsWith('text/')) {
        editor.current?.importText(file.base64 ?? '');
      } else if (ext === 'docx') {
        editor.current?.importDocx(file.base64 ?? '');
      } else if (ext === 'pdf' && file.path) {
        const res = await renderPdf(file.path, MAX_PDF_PAGES);
        editor.current?.importImages(res.pages);
        if (res.total > res.pages.length) {
          Alert.alert(
            'Imported part of the PDF',
            `Added the first ${res.pages.length} of ${res.total} pages as images.`,
          );
        }
      } else {
        Alert.alert('Unsupported file', 'Import works with .txt, .docx and .pdf files.');
      }
      dirty.current = true;
    } catch (err: any) {
      Alert.alert('Import failed', err?.message ?? 'Could not import that file.');
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete this entry?', 'This cannot be undone.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          dirty.current = false;
          if (idRef.current !== undefined) {
            await deleteJournalEntry(idRef.current);
          }
          navigation.goBack();
        },
      },
    ]);
  };

  const actions: SheetAction[] = [
    {label: 'Import from file (TXT, DOCX, PDF)', onPress: startImport},
    {label: 'Export as PDF', onPress: () => startExport('pdf')},
    {label: 'Export as Word (DOCX)', onPress: () => startExport('docx')},
    {label: 'Export as text (TXT)', onPress: () => startExport('txt')},
  ];
  if (initialId !== undefined) {
    actions.push({label: 'Delete entry', onPress: handleDelete, destructive: true});
  }

  const today = localDayKey();

  return (
    <View style={styles.container}>
      <View style={styles.head}>
        <View style={styles.dateRow}>
          <Pressable
            style={styles.dateBtn}
            onPress={() => updateMeta({entryDate: addDays(meta.entryDate, -1)})}
            accessibilityLabel="Previous day">
            <Text style={styles.dateBtnText}>‹</Text>
          </Pressable>
          <Text style={styles.dateText}>{formatEntryDate(meta.entryDate)}</Text>
          <Pressable
            style={[styles.dateBtn, meta.entryDate >= today && styles.dateBtnOff]}
            disabled={meta.entryDate >= today}
            onPress={() => updateMeta({entryDate: addDays(meta.entryDate, 1)})}
            accessibilityLabel="Next day">
            <Text style={styles.dateBtnText}>›</Text>
          </Pressable>
        </View>
        <TextInput
          style={styles.titleInput}
          placeholder="Title (optional)"
          placeholderTextColor={colors.textMuted}
          value={meta.title}
          onChangeText={title => updateMeta({title})}
          maxLength={120}
        />
        <Pressable onPress={() => setDetails(d => !d)} accessibilityRole="button">
          <Text style={styles.detailsToggle}>
            {meta.mood ? `${moodEmoji(meta.mood)}  ` : ''}
            {details ? 'Hide details ▲' : 'Mood & tags ▼'}
            {'   ·   '}
            {words} words
          </Text>
        </Pressable>
        {details && (
          <View>
            <View style={styles.moodRow}>
              {MOODS.map(m => {
                const active = meta.mood === m.key;
                return (
                  <Pressable
                    key={m.key}
                    accessibilityRole="button"
                    accessibilityLabel={m.label}
                    style={[styles.moodBtn, active && styles.moodBtnActive]}
                    onPress={() => updateMeta({mood: active ? null : m.key})}>
                    <Text style={styles.moodEmoji}>{m.emoji}</Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              style={styles.tagsInput}
              placeholder="#tags, separated by spaces"
              placeholderTextColor={colors.textMuted}
              value={meta.tags}
              onChangeText={tags => updateMeta({tags})}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        )}
      </View>

      {initialHtml !== null && (
        <RichEditor
          ref={editor}
          initialHtml={initialHtml}
          focusOnReady={initialId === undefined}
          onChange={onChange}
          onExport={onExport}
          onError={onEditorError}
        />
      )}

      {busy && (
        <View style={styles.busy} pointerEvents="none">
          <Text style={styles.busyText}>{busy}</Text>
        </View>
      )}

      <ActionSheet
        visible={menu}
        title="Scribe"
        subtitle="Import, export and more"
        actions={actions}
        onClose={() => setMenu(false)}
      />
      <ScribeLock />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  head: {paddingHorizontal: 16, paddingTop: 8},
  menuDots: {color: colors.text, fontSize: 26, fontWeight: '800', paddingHorizontal: 6},
  dateRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  dateBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBtnOff: {opacity: 0.3},
  dateBtnText: {color: colors.text, fontSize: 22, lineHeight: 24},
  dateText: {color: colors.text, fontSize: 15, fontWeight: '700'},
  titleInput: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailsToggle: {color: colors.textMuted, fontSize: 12, fontWeight: '600', paddingVertical: 8},
  moodRow: {flexDirection: 'row', gap: 8, marginBottom: 8},
  moodBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  moodBtnActive: {borderColor: colors.primary, backgroundColor: colors.primarySoft},
  moodEmoji: {fontSize: 22},
  tagsInput: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 8,
    color: colors.primary,
    fontSize: 14,
  },
  busy: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.scrim,
  },
  busyText: {
    color: colors.text,
    backgroundColor: colors.surface,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: radius.md,
    fontWeight: '700',
  },
});
