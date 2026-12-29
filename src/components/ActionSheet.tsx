import React from 'react';
import {Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, radius} from '../utils/theme';

export type SheetAction = {
  label: string;
  onPress: () => void;
  destructive?: boolean;
};

type Props = {
  visible: boolean;
  title: string;
  subtitle?: string;
  actions: SheetAction[];
  onClose: () => void;
};

// Alert.alert on Android shows at most 3 buttons, so longer menus need their own sheet.
export default function ActionSheet({visible, title, subtitle, actions, onClose}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu">
        <Pressable
          style={[styles.sheet, {paddingBottom: insets.bottom + 12}]}
          onPress={() => {}}>
          <View style={styles.handle} />
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          {actions.map(action => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              style={({pressed}) => [styles.row, pressed && styles.rowPressed]}
              onPress={() => {
                onClose();
                action.onPress();
              }}>
              <Text style={[styles.rowText, action.destructive && styles.rowTextDanger]}>
                {action.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            style={({pressed}) => [styles.row, styles.cancel, pressed && styles.rowPressed]}
            onPress={onClose}>
            <Text style={[styles.rowText, styles.cancelText]}>Cancel</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end'},
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 14,
  },
  title: {color: colors.text, fontSize: 17, fontWeight: '700'},
  subtitle: {color: colors.textMuted, fontSize: 13, marginTop: 2, marginBottom: 6},
  row: {
    minHeight: 50,
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: radius.sm,
  },
  rowPressed: {backgroundColor: colors.surfaceAlt},
  rowText: {color: colors.text, fontSize: 16},
  rowTextDanger: {color: colors.danger, fontWeight: '600'},
  cancel: {marginTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  cancelText: {color: colors.textMuted, textAlign: 'center'},
});
