import React, {useCallback, useEffect, useState} from 'react';
import {Alert, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {getSetting, setSetting} from '../db/database';
import {
  applyDailyDigest,
  canScheduleExactAlarms,
  DIGEST_SETTING_KEY,
  openExactAlarmSettings,
} from '../services/notifications';
import {colors, radius} from '../utils/theme';

const DIGEST_HOURS: {label: string; value: string}[] = [
  {label: 'Off', value: ''},
  {label: '7 AM', value: '7'},
  {label: '8 AM', value: '8'},
  {label: '9 AM', value: '9'},
  {label: '12 PM', value: '12'},
  {label: '6 PM', value: '18'},
  {label: '8 PM', value: '20'},
];

export default function ProfileScreen() {
  const [name, setName] = useState('');
  const [digest, setDigest] = useState('');
  const [exactOk, setExactOk] = useState(true);
  const [loading, setLoading] = useState(true);

  const checkAlarms = useCallback(async () => {
    setExactOk(await canScheduleExactAlarms());
  }, []);

  useEffect(() => {
    Promise.all([getSetting('userName'), getSetting(DIGEST_SETTING_KEY)]).then(([n, d]) => {
      setName(n ?? '');
      setDigest(d ?? '');
      setLoading(false);
    });
    checkAlarms();
    // Re-check when the user returns from the system settings screen.
    const sub = AppState.addEventListener('change', s => s === 'active' && checkAlarms());
    return () => sub.remove();
  }, [checkAlarms]);

  const handleSave = async () => {
    await setSetting('userName', name.trim());
    Alert.alert('Saved', 'Your name will now be used in reminders and timer alerts.');
  };

  const chooseDigest = async (value: string) => {
    setDigest(value);
    await setSetting(DIGEST_SETTING_KEY, value);
    await applyDailyDigest();
  };

  if (loading) {
    return <View style={styles.container} />;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {!exactOk && (
        <Pressable style={styles.warn} onPress={() => openExactAlarmSettings()}>
          <Text style={styles.warnTitle}>Reminders may be late</Text>
          <Text style={styles.warnText}>
            Android has "Alarms & reminders" turned off for Do-It. Tap to turn it on so reminders
            ring on time.
          </Text>
        </Pressable>
      )}

      <Text style={styles.label}>Your name</Text>
      <Text style={styles.hint}>
        Used to personalize reminders and timer alerts, e.g. "{name || 'Alex'}, your task is due
        now."
      </Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Alex"
        placeholderTextColor={colors.textMuted}
        value={name}
        onChangeText={setName}
      />
      <Pressable style={styles.saveButton} onPress={handleSave}>
        <Text style={styles.saveButtonText}>Save name</Text>
      </Pressable>

      <Text style={[styles.label, styles.gap]}>Daily summary</Text>
      <Text style={styles.hint}>A morning nudge to plan your day.</Text>
      <View style={styles.chips}>
        {DIGEST_HOURS.map(h => (
          <Pressable
            key={h.label}
            style={[styles.chip, digest === h.value && styles.chipActive]}
            onPress={() => chooseDigest(h.value)}>
            <Text style={[styles.chipText, digest === h.value && styles.chipTextActive]}>
              {h.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={[styles.label, styles.gap]}>Home-screen widget</Text>
      <Text style={styles.hint}>
        Long-press your home screen, choose Widgets, and add "Do-It Tasks" to see today's list and
        quick-add a task.
      </Text>

      <Pressable style={styles.link} onPress={() => openExactAlarmSettings()}>
        <Text style={styles.linkText}>Alarm & reminder permission settings →</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  content: {padding: 20, paddingBottom: 60},
  warn: {
    backgroundColor: '#F7B84F22',
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 20,
  },
  warnTitle: {color: colors.warning, fontWeight: '800', marginBottom: 4},
  warnText: {color: colors.text, fontSize: 13, lineHeight: 18},
  label: {color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 4},
  gap: {marginTop: 28},
  hint: {color: colors.textMuted, fontSize: 12, marginBottom: 12, lineHeight: 17},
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
  saveButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14,
  },
  saveButtonText: {color: colors.onPrimary, fontSize: 16, fontWeight: '700'},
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
  link: {marginTop: 28},
  linkText: {color: colors.primary, fontWeight: '600'},
});
