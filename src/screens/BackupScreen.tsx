import React, {useState} from 'react';
import {ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, Pressable, View} from 'react-native';
import {exportBackup, importBackup, MIN_PASSPHRASE} from '../services/backup';
import {pickFile} from '../scribe/files';
import {colors, radius} from '../utils/theme';

/** Encrypted backup to a file you choose (Drive, USB, anywhere) and restore from it. */
export default function BackupScreen() {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const tooShort = pass.length < MIN_PASSPHRASE;

  const doExport = async () => {
    setBusy(true);
    setNote(null);
    try {
      const saved = await exportBackup(pass);
      setNote(saved ? 'Backup saved. Keep the passphrase safe: without it the file cannot be opened.' : 'Cancelled.');
    } catch (e: any) {
      Alert.alert('Backup failed', e?.message ?? 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const doRestore = async () => {
    try {
      const file = await pickFile();
      if (!file?.base64) {
        return;
      }
      Alert.alert(
        'Replace everything?',
        'Restoring deletes all tasks, notes and habits on this phone and replaces them with the backup. This cannot be undone.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Restore',
            style: 'destructive',
            onPress: async () => {
              setBusy(true);
              setNote(null);
              try {
                const r = await importBackup(file.base64!, pass);
                setNote(`Restored ${r.tasks} tasks and ${r.notes} notes.`);
              } catch (e: any) {
                Alert.alert('Restore failed', e?.message ?? 'Something went wrong');
              } finally {
                setBusy(false);
              }
            },
          },
        ],
      );
    } catch (e: any) {
      Alert.alert('Could not open file', e?.message ?? 'Something went wrong');
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.lead}>
        Everything (tasks, categories, Scribe notes, habits, settings) is encrypted with a passphrase you choose
        (AES-256). Your app PIN is never included.
      </Text>
      <Text style={styles.label}>PASSPHRASE</Text>
      <TextInput
        style={styles.input}
        value={pass}
        onChangeText={setPass}
        placeholder={`At least ${MIN_PASSPHRASE} characters`}
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Pressable
        style={[styles.btn, (tooShort || busy) && styles.disabled]}
        disabled={tooShort || busy}
        onPress={doExport}>
        <Text style={styles.btnText}>Create encrypted backup</Text>
      </Pressable>
      <Pressable
        style={[styles.btn, styles.ghost, (tooShort || busy) && styles.disabled]}
        disabled={tooShort || busy}
        onPress={doRestore}>
        <Text style={[styles.btnText, styles.ghostText]}>Restore from a backup file…</Text>
      </Pressable>
      {busy && <ActivityIndicator color={colors.text} style={styles.spin} />}
      {note && <Text style={styles.note}>{note}</Text>}
      <View style={styles.tip}>
        <Text style={styles.tipText}>
          Wallet keeps its own data and is not part of this backup. Photos pasted into notes are included.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.background},
  content: {padding: 20, gap: 12},
  lead: {color: colors.textMuted, fontSize: 14, lineHeight: 20},
  label: {color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginTop: 8},
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    padding: 14,
    fontSize: 16,
  },
  btn: {backgroundColor: colors.primary, borderRadius: radius.pill, padding: 16, alignItems: 'center'},
  btnText: {color: colors.onPrimary, fontWeight: '800', fontSize: 15},
  ghost: {backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border},
  ghostText: {color: colors.text},
  disabled: {opacity: 0.4},
  spin: {marginTop: 8},
  note: {color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 4},
  tip: {marginTop: 12, padding: 14, borderRadius: radius.md, backgroundColor: colors.surface},
  tipText: {color: colors.textMuted, fontSize: 12, lineHeight: 18},
});
