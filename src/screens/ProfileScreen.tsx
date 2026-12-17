import React, {useCallback, useEffect, useState} from 'react';
import {
  Alert,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {getSetting, setSetting} from '../db/database';
import {
  calendarAvailable,
  disableCalendarSync,
  enableCalendarSync,
  getSyncCalendarId,
  isCalendarSyncEnabled,
  listCalendars,
  setSyncCalendar,
  syncAllTasksToCalendar,
  type DeviceCalendar,
} from '../services/calendar';
import {
  applyDailyDigest,
  canScheduleExactAlarms,
  DIGEST_SETTING_KEY,
  openExactAlarmSettings,
} from '../services/notifications';
import {colors, radius} from '../utils/theme';
import LockScreen from '../components/LockScreen';
import {
  biometricsAvailable,
  getLockConfig,
  removePin,
  setLockOption,
  setPin,
  setScribeUnlocked,
  type LockConfig,
  type LockOption,
} from '../services/lock';

const DIGEST_HOURS: {label: string; value: string}[] = [
  {label: 'Off', value: ''},
  {label: '7 AM', value: '7'},
  {label: '8 AM', value: '8'},
  {label: '9 AM', value: '9'},
  {label: '12 PM', value: '12'},
  {label: '6 PM', value: '18'},
  {label: '8 PM', value: '20'},
];

/** Android stores calendar colours as signed ARGB ints. */
function calendarColor(argb: number): string {
  const rgb = (((argb % 0x1000000) + 0x1000000) % 0x1000000).toString(16);
  return `#${rgb.padStart(6, '0')}`;
}

export default function ProfileScreen() {
  const [name, setName] = useState('');
  const [digest, setDigest] = useState('');
  const [exactOk, setExactOk] = useState(true);
  const [loading, setLoading] = useState(true);
  const [calOn, setCalOn] = useState(false);
  const [calendars, setCalendars] = useState<DeviceCalendar[]>([]);
  const [calId, setCalId] = useState<string | null>(null);
  const [calMsg, setCalMsg] = useState('');
  const [calBusy, setCalBusy] = useState(false);
  const [lock, setLock] = useState<LockConfig | null>(null);
  const [bioOk, setBioOk] = useState(false);
  const [creatingPin, setCreatingPin] = useState(false);

  const loadLock = useCallback(async () => {
    setLock(await getLockConfig());
    setBioOk(await biometricsAvailable());
  }, []);

  useEffect(() => {
    loadLock();
  }, [loadLock]);

  const toggleLock = async (option: LockOption, on: boolean) => {
    await setLockOption(option, on);
    if (option === 'scribe' && on) {
      setScribeUnlocked(true); // you are already in; it locks next time
    }
    loadLock();
  };

  const confirmRemovePin = () =>
    Alert.alert('Remove PIN?', 'The app and Scribe will no longer be locked.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await removePin();
          loadLock();
        },
      },
    ]);

  const loadCalendars = useCallback(async () => {
    setCalendars(await listCalendars());
    setCalId(await getSyncCalendarId());
  }, []);

  const toggleCalendar = async (on: boolean) => {
    setCalMsg('');
    if (!on) {
      setCalBusy(true);
      await disableCalendarSync();
      setCalBusy(false);
      setCalOn(false);
      return;
    }
    setCalBusy(true);
    const granted = await enableCalendarSync();
    if (!granted) {
      setCalBusy(false);
      setCalMsg('Calendar permission was denied. Allow it in system settings to sync.');
      return;
    }
    setCalOn(true);
    await loadCalendars();
    const count = await syncAllTasksToCalendar();
    setCalMsg(`Synced ${count} ${count === 1 ? 'task' : 'tasks'}.`);
    setCalBusy(false);
  };

  const chooseCalendar = async (id: string) => {
    setCalBusy(true);
    setCalId(id);
    await setSyncCalendar(id);
    setCalMsg('Calendar changed. Tasks were moved to it.');
    setCalBusy(false);
  };

  const syncNow = async () => {
    setCalBusy(true);
    const count = await syncAllTasksToCalendar();
    setCalMsg(`Synced ${count} ${count === 1 ? 'task' : 'tasks'}.`);
    setCalBusy(false);
  };

  const checkAlarms = useCallback(async () => {
    setExactOk(await canScheduleExactAlarms());
  }, []);

  useEffect(() => {
    Promise.all([getSetting('userName'), getSetting(DIGEST_SETTING_KEY)]).then(([n, d]) => {
      setName(n ?? '');
      setDigest(d ?? '');
      setLoading(false);
    });
    isCalendarSyncEnabled().then(on => {
      setCalOn(on);
      if (on) {
        loadCalendars();
      }
    });
    checkAlarms();
    // Re-check when the user returns from the system settings screen.
    const sub = AppState.addEventListener('change', s => s === 'active' && checkAlarms());
    return () => sub.remove();
  }, [checkAlarms, loadCalendars]);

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
            Android has "Alarms & reminders" turned off for Nitya. Tap to turn it on so reminders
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

      {calendarAvailable && (
        <>
          <View style={[styles.switchRow, styles.gap]}>
            <View style={styles.switchText}>
              <Text style={styles.label}>Calendar sync</Text>
              <Text style={styles.hintTight}>
                Show tasks with a due date in Google Calendar or any calendar on this phone.
              </Text>
            </View>
            <Switch value={calOn} onValueChange={toggleCalendar} disabled={calBusy} />
          </View>
          {calOn && (
            <>
              {calendars.length === 0 ? (
                <Text style={styles.hint}>No writable calendars found on this phone.</Text>
              ) : (
                calendars.map(c => (
                  <Pressable
                    key={c.id}
                    style={[styles.calRow, calId === c.id && styles.calRowActive]}
                    disabled={calBusy}
                    onPress={() => chooseCalendar(c.id)}>
                    <View style={[styles.calDot, {backgroundColor: calendarColor(c.color)}]} />
                    <View style={styles.switchText}>
                      <Text style={styles.calName} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={styles.calAccount} numberOfLines={1}>
                        {c.account}
                      </Text>
                    </View>
                    {calId === c.id && <Text style={styles.calCheck}>✓</Text>}
                  </Pressable>
                ))
              )}
              <Pressable style={styles.syncButton} onPress={syncNow} disabled={calBusy}>
                <Text style={styles.syncButtonText}>{calBusy ? 'Syncing…' : 'Sync now'}</Text>
              </Pressable>
            </>
          )}
          {calMsg !== '' && <Text style={styles.calMsg}>{calMsg}</Text>}
        </>
      )}

      <Text style={[styles.label, styles.gap]}>Privacy lock</Text>
      {lock && !lock.hasPin ? (
        <>
          <Text style={styles.hint}>
            Protect Nitya, or just your Scribe diary, with a PIN and fingerprint.
          </Text>
          <Pressable style={styles.syncButton} onPress={() => setCreatingPin(true)}>
            <Text style={styles.syncButtonText}>Set a PIN</Text>
          </Pressable>
        </>
      ) : lock ? (
        <>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.calName}>Lock the whole app</Text>
              <Text style={styles.hintTight}>Asks for the PIN when you open Nitya.</Text>
            </View>
            <Switch value={lock.app} onValueChange={v => toggleLock('app', v)} />
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.calName}>Lock Scribe only</Text>
              <Text style={styles.hintTight}>Tasks stay open; the diary asks for the PIN.</Text>
            </View>
            <Switch value={lock.scribe} onValueChange={v => toggleLock('scribe', v)} />
          </View>
          {bioOk && (
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={styles.calName}>Unlock with fingerprint</Text>
                <Text style={styles.hintTight}>The PIN still works as a backup.</Text>
              </View>
              <Switch value={lock.biometric} onValueChange={v => toggleLock('biometric', v)} />
            </View>
          )}
          <Text style={styles.hintTight}>
            The lock comes back after Nitya has been in the background for 30 seconds. The Wallet
            has its own PIN in its Account tab.
          </Text>
          <View style={styles.lockBtns}>
            <Pressable style={styles.lockBtn} onPress={() => setCreatingPin(true)}>
              <Text style={styles.lockBtnText}>Change PIN</Text>
            </Pressable>
            <Pressable style={styles.lockBtn} onPress={confirmRemovePin}>
              <Text style={[styles.lockBtnText, styles.lockBtnDanger]}>Remove PIN</Text>
            </Pressable>
          </View>
        </>
      ) : null}

      <Modal
        visible={creatingPin}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setCreatingPin(false)}>
        <LockScreen
          mode="create"
          onCancel={() => setCreatingPin(false)}
          onCreated={async pin => {
            const firstTime = !lock?.hasPin;
            await setPin(pin);
            if (firstTime) {
              await setLockOption('scribe', true);
              setScribeUnlocked(true);
            }
            setCreatingPin(false);
            loadLock();
          }}
        />
      </Modal>

      <Text style={[styles.label, styles.gap]}>Home-screen widget</Text>
      <Text style={styles.hint}>
        Long-press your home screen, choose Widgets, and add "Nitya" to see today's list and
        quick-add a task.
      </Text>

      <Pressable style={styles.link} onPress={() => openExactAlarmSettings()}>
        <Text style={styles.linkText}>Alarm & reminder permission settings →</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  lockBtns: {flexDirection: 'row', gap: 10, marginTop: 12},
  lockBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  lockBtnText: {color: colors.text, fontWeight: '700'},
  lockBtnDanger: {color: colors.danger},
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
  switchRow: {flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12},
  switchText: {flex: 1},
  hintTight: {color: colors.textMuted, fontSize: 12, lineHeight: 17},
  calRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
  },
  calRowActive: {borderColor: colors.primary},
  calDot: {width: 12, height: 12, borderRadius: 6},
  calName: {color: colors.text, fontSize: 14, fontWeight: '600'},
  calAccount: {color: colors.textMuted, fontSize: 12},
  calCheck: {color: colors.primary, fontSize: 16, fontWeight: '800'},
  syncButton: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  syncButtonText: {color: colors.text, fontSize: 14, fontWeight: '700'},
  calMsg: {color: colors.textMuted, fontSize: 12, marginTop: 8},
  link: {marginTop: 28},
  linkText: {color: colors.primary, fontWeight: '600'},
});
