import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {RootStackParamList} from '../types';
import {openWallet, walletAvailable} from '../services/wallet';
import {colors} from '../utils/theme';

type TabKey = 'doit' | 'wallet' | 'scribe';

export const DOCK_SPACE = 100; // bottom padding screens need so content clears the floating dock

// Icons are drawn from plain Views so they stay crisp and take any colour.
function Icon({kind, color}: {kind: TabKey; color: string}) {
  if (kind === 'doit') {
    return (
      <View style={[styles.circle, {borderColor: color}]}>
        <View style={[styles.checkShort, {backgroundColor: color}]} />
        <View style={[styles.checkLong, {backgroundColor: color}]} />
      </View>
    );
  }
  if (kind === 'wallet') {
    return (
      <View style={[styles.wallet, {borderColor: color}]}>
        <View style={[styles.walletLine, {backgroundColor: color}]} />
        <View style={[styles.walletDot, {backgroundColor: color}]} />
      </View>
    );
  }
  return (
    <View style={styles.pencilBox}>
      <View style={[styles.pencil, {borderColor: color}]}>
        <View style={[styles.pencilTip, {backgroundColor: color}]} />
      </View>
    </View>
  );
}

const TABS: {key: TabKey; label: string}[] = [
  {key: 'doit', label: 'Tasks'},
  {key: 'wallet', label: 'Wallet'},
  {key: 'scribe', label: 'Scribe'},
];

/** Floating pill dock that switches between the three apps. Wallet is its own screen, so it launches. */
export default function AppTabBar({active}: {active: 'doit' | 'scribe'}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();

  const onPress = (key: TabKey) => {
    if (key === 'wallet') {
      openWallet();
    } else if (key !== active) {
      navigation.replace(key === 'doit' ? 'Home' : 'Journal');
    }
  };

  return (
    <View style={[styles.wrap, {bottom: Math.max(insets.bottom, 10) + 8}]} pointerEvents="box-none">
      <View style={styles.dock}>
        {TABS.filter(t => t.key !== 'wallet' || walletAvailable).map(tab => {
          const selected = tab.key === active;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{selected}}
              accessibilityLabel={tab.label}
              style={[styles.tab, selected && styles.tabOn]}
              onPress={() => onPress(tab.key)}>
              <Icon kind={tab.key} color={selected ? colors.onPrimary : colors.textMuted} />
              {selected && <Text style={styles.label}>{tab.label}</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {position: 'absolute', left: 0, right: 0, alignItems: 'center'},
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 6,
    borderRadius: 32,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  tab: {
    minWidth: 52,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  tabOn: {backgroundColor: colors.primary, paddingHorizontal: 18},
  label: {color: colors.onPrimary, fontSize: 14, fontWeight: '800'},
  circle: {width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center'},
  checkShort: {position: 'absolute', width: 2, height: 6, left: 6, top: 9, transform: [{rotate: '-45deg'}]},
  checkLong: {position: 'absolute', width: 2, height: 10, left: 11, top: 4, transform: [{rotate: '40deg'}]},
  wallet: {width: 24, height: 18, borderRadius: 5, borderWidth: 2, justifyContent: 'center'},
  walletLine: {position: 'absolute', top: 3, left: 0, right: 0, height: 2},
  walletDot: {position: 'absolute', right: 3, bottom: 3, width: 4, height: 4, borderRadius: 2},
  pencilBox: {width: 22, height: 22, alignItems: 'center', justifyContent: 'center'},
  pencil: {width: 7, height: 20, borderWidth: 2, borderRadius: 2, transform: [{rotate: '40deg'}]},
  pencilTip: {position: 'absolute', bottom: -3, left: 0.5, width: 3, height: 3},
});
