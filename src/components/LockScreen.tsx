import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  biometricsAvailable,
  getLockConfig,
  lockBlockedFor,
  unlockWithBiometrics,
  verifyPin,
} from '../services/lock';
import {colors} from '../utils/theme';

type Props =
  | {mode: 'unlock'; title?: string; onUnlocked: () => void}
  | {mode: 'create'; onCreated: (pin: string) => void; onCancel: () => void};

const MIN = 4;
const MAX = 6;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

/** Full-screen PIN pad. "unlock" checks the saved PIN (or fingerprint); "create" asks twice. */
export default function LockScreen(props: Props) {
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState<string | null>(null); // create mode: the first entry
  const [message, setMessage] = useState('');
  const [pinLength, setPinLength] = useState(MAX);
  const [bio, setBio] = useState(false);

  const unlocking = props.mode === 'unlock';
  const unlockTitle = props.mode === 'unlock' ? props.title : undefined;
  const onUnlocked = props.mode === 'unlock' ? props.onUnlocked : undefined;

  useEffect(() => {
    if (!unlocking) {
      return;
    }
    let alive = true;
    (async () => {
      const cfg = await getLockConfig();
      if (!alive) {
        return;
      }
      setPinLength(cfg.pinLength);
      const canBio = cfg.biometric && (await biometricsAvailable());
      setBio(canBio);
      if (canBio && (await unlockWithBiometrics(unlockTitle ?? 'Unlock Nitya')) && alive) {
        onUnlocked?.();
      }
    })();
    return () => {
      alive = false;
    };
  }, [unlocking, unlockTitle, onUnlocked]);

  const submit = async (value: string) => {
    if (props.mode === 'unlock') {
      const wait = lockBlockedFor();
      if (wait > 0) {
        setMessage(`Too many tries. Wait ${Math.ceil(wait / 1000)}s.`);
        setPin('');
        return;
      }
      if (await verifyPin(value)) {
        props.onUnlocked();
      } else {
        const blocked = lockBlockedFor();
        setMessage(blocked > 0 ? `Too many tries. Wait ${Math.ceil(blocked / 1000)}s.` : 'Wrong PIN');
        setPin('');
      }
      return;
    }
    if (first === null) {
      setFirst(value);
      setPin('');
      setMessage('');
    } else if (value === first) {
      props.onCreated(value);
    } else {
      setFirst(null);
      setPin('');
      setMessage("PINs didn't match. Start again.");
    }
  };

  const press = (key: string) => {
    if (key === 'del') {
      setPin(p => p.slice(0, -1));
      return;
    }
    if (key === 'bio') {
      if (unlocking && bio) {
        unlockWithBiometrics(unlockTitle ?? 'Unlock Nitya').then(ok => ok && onUnlocked?.());
      }
      return;
    }
    const next = (pin + key).slice(0, MAX);
    setPin(next);
    setMessage('');
    // Unlocking knows the PIN length, so it checks as soon as enough digits are in.
    if (unlocking && next.length === pinLength) {
      submit(next);
    }
  };

  const heading = unlocking
    ? (unlockTitle ?? 'Enter your PIN')
    : first === null
      ? 'Choose a 4–6 digit PIN'
      : 'Enter it again';
  const dots = unlocking ? pinLength : Math.max(MIN, pin.length);
  const canConfirm = !unlocking && pin.length >= MIN;

  return (
    <View style={[styles.root, {paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24}]}>
      <Text style={styles.brand}>NITYA</Text>
      <Text style={styles.heading}>{heading}</Text>
      <View style={styles.dots}>
        {Array.from({length: dots}).map((_, i) => (
          <View key={i} style={[styles.dot, i < pin.length && styles.dotOn]} />
        ))}
      </View>
      <Text style={styles.message}>{message}</Text>

      <View style={styles.pad}>
        {KEYS.map(key => {
          if (key === 'bio' && !(unlocking && bio)) {
            return <View key={key} style={styles.key} />;
          }
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={key === 'del' ? 'Delete' : key === 'bio' ? 'Use fingerprint' : key}
              style={({pressed}) => [styles.key, pressed && styles.keyPressed]}
              onPress={() => press(key)}>
              <Text style={[styles.keyText, key.length > 1 && styles.keyTextSmall]}>
                {key === 'del' ? '⌫' : key === 'bio' ? 'Fingerprint' : key}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!unlocking && (
        <View style={styles.actions}>
          <Pressable onPress={props.onCancel} style={styles.action} accessibilityRole="button">
            <Text style={styles.actionText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={() => canConfirm && submit(pin)}
            style={[styles.action, styles.actionSolid, !canConfirm && styles.actionOff]}
            accessibilityRole="button">
            <Text style={[styles.actionText, styles.actionSolidText]}>
              {first === null ? 'Next' : 'Save PIN'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    alignItems: 'center',
    zIndex: 100,
    elevation: 100,
  },
  brand: {color: colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 4},
  heading: {color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 18, textAlign: 'center'},
  dots: {flexDirection: 'row', gap: 14, marginTop: 28},
  dot: {width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: colors.hairline},
  dotOn: {backgroundColor: colors.primary, borderColor: colors.primary},
  message: {color: colors.textMuted, fontSize: 13, marginTop: 16, minHeight: 18},
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 288,
    marginTop: 'auto',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  key: {
    width: 84,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: {backgroundColor: colors.surfaceAlt},
  keyText: {color: colors.text, fontSize: 28, fontWeight: '600'},
  keyTextSmall: {fontSize: 13, fontWeight: '700'},
  actions: {flexDirection: 'row', gap: 12, marginTop: 20, width: 288},
  action: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  actionSolid: {backgroundColor: colors.primary, borderColor: colors.primary},
  actionOff: {opacity: 0.35},
  actionText: {color: colors.text, fontSize: 15, fontWeight: '700'},
  actionSolidText: {color: colors.onPrimary},
});
