import React, {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import LockScreen from './LockScreen';
import {getLockConfig, isScribeUnlocked, onLockChange, setScribeUnlocked} from '../services/lock';
import {colors} from '../utils/theme';

/** Covers a Scribe screen with the PIN pad when "Lock Scribe" is on and it isn't unlocked yet. */
export default function ScribeLock() {
  const [state, setState] = useState<'checking' | 'locked' | 'open'>('checking');

  useEffect(() => {
    let alive = true;
    const check = async () => {
      const cfg = await getLockConfig();
      if (alive) {
        setState(cfg.scribe && !isScribeUnlocked() ? 'locked' : 'open');
      }
    };
    check();
    const off = onLockChange(check);
    return () => {
      alive = false;
      off();
    };
  }, []);

  if (state === 'open') {
    return null;
  }
  if (state === 'checking') {
    return <View style={styles.cover} />;
  }
  return <LockScreen mode="unlock" title="Unlock Scribe" onUnlocked={() => setScribeUnlocked(true)} />;
}

const styles = StyleSheet.create({
  cover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    zIndex: 100,
    elevation: 100,
  },
});
