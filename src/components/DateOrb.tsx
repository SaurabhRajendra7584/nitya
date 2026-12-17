import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {dayDiff, sameDay, shiftDays, shiftMonths} from '../utils/dayView';
import {localDayKey} from '../utils/journal';
import {colors, radius} from '../utils/theme';

type Props = {
  selected: Date;
  today: Date;
  /** Open tasks per `YYYY-MM-DD`; shown as dots under each date. */
  counts: Map<string, number>;
  onSelect: (d: Date) => void;
  /** Title of a task being moved. While set, the rail stays open and a tapped date is picked. */
  moving?: string | null;
  onPick?: (d: Date) => void;
  onCancelMove?: () => void;
};

const MONTHS = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const OFFSETS = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
const STEP_PX = 38; // finger travel per day while dragging the rail
const CLOSED = 56;

/**
 * A single date ball on the right edge. Tap and it springs open into a rail:
 * the selected day in the middle, four days either side. Drag the rail to move
 * day by day; the arrows jump a month. In "move" mode, tapping a date moves a task there.
 */
export default function DateOrb({
  selected,
  today,
  counts,
  onSelect,
  moving,
  onPick,
  onCancelMove,
}: Props) {
  const {height} = useWindowDimensions();
  const railHeight = Math.min(500, Math.round(height * 0.64));
  const [open, setOpen] = useState(false);
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(p, {
      toValue: open ? 1 : 0,
      useNativeDriver: false,
      friction: open ? 6 : 9,
      tension: open ? 70 : 90,
    }).start();
  }, [open, p]);

  useEffect(() => {
    if (moving) {
      setOpen(true);
    }
  }, [moving]);

  const close = () => {
    setOpen(false);
    if (moving) {
      onCancelMove?.();
    }
  };

  // PanResponder is created once, so it reads the latest values through refs.
  const live = useRef({selected, onSelect, open});
  live.current = {selected, onSelect, open};
  const acc = useRef(0);
  const last = useRef(0);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) => live.current.open && Math.abs(g.dy) > 6,
        onPanResponderGrant: () => {
          acc.current = 0;
          last.current = 0;
        },
        onPanResponderMove: (_e, g) => {
          acc.current += g.dy - last.current;
          last.current = g.dy;
          while (Math.abs(acc.current) >= STEP_PX) {
            const dir = acc.current > 0 ? -1 : 1; // dragging down reveals earlier days
            acc.current -= -dir * STEP_PX;
            live.current.onSelect(shiftDays(live.current.selected, dir));
            live.current.selected = shiftDays(live.current.selected, dir);
          }
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );

  const height_ = p.interpolate({inputRange: [0, 1], outputRange: [CLOSED, railHeight]});
  const chipsOpacity = p.interpolate({inputRange: [0.3, 0.9], outputRange: [0, 1], extrapolate: 'clamp'});
  const scrimOpacity = p.interpolate({inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp'});
  const away = !sameDay(selected, today);
  const monthLabel = `${MONTHS[selected.getMonth()]} ${selected.getFullYear()}`;

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      {open && (
        <Animated.View style={[styles.scrim, {opacity: scrimOpacity}]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityLabel="Close date picker"
          />
        </Animated.View>
      )}

      <View style={styles.row} pointerEvents="box-none">
        <Animated.View
          style={[styles.chips, {opacity: chipsOpacity}]}
          pointerEvents={open ? 'box-none' : 'none'}>
          {moving ? (
            <View style={styles.moveChip}>
              <Text style={styles.moveLabel}>MOVE TO A DAY</Text>
              <Text style={styles.moveTitle} numberOfLines={2}>
                {moving}
              </Text>
            </View>
          ) : null}
          <View style={styles.monthChip}>
            <Text style={styles.monthText}>{monthLabel}</Text>
          </View>
          {moving ? (
            <Pressable
              style={styles.monthChip}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Cancel move">
              <Text style={styles.monthText}>CANCEL</Text>
            </Pressable>
          ) : null}
          {away && !moving && (
            <Pressable
              style={styles.todayChip}
              onPress={() => onSelect(today)}
              accessibilityRole="button"
              accessibilityLabel="Jump to today">
              <Text style={styles.todayText}>TODAY</Text>
            </Pressable>
          )}
        </Animated.View>

        <Animated.View
          style={[styles.rail, {height: height_}, open && styles.railOpen]}
          {...pan.panHandlers}>
          <Animated.View style={[styles.arrow, {opacity: chipsOpacity}]}>
            <Pressable
              hitSlop={6}
              onPress={() => open && onSelect(shiftMonths(selected, -1))}
              accessibilityLabel="Previous month">
              <Text style={styles.arrowText}>▲</Text>
            </Pressable>
          </Animated.View>

          {OFFSETS.map(o => {
            const day = shiftDays(selected, o);
            const dist = Math.abs(o);
            const center = o === 0;
            const n = Math.min(counts.get(localDayKey(day)) ?? 0, 3);
            const past = dayDiff(day, today) < 0;
            const start = Math.min(dist * 0.09, 0.45);
            const base = dist === 4 ? 0.55 : dist === 3 ? 0.82 : 1;
            const style = center
              ? undefined
              : {
                  opacity: p.interpolate({inputRange: [start, 1], outputRange: [0, base]}),
                  transform: [
                    {scale: p.interpolate({inputRange: [start, 1], outputRange: [0.2, dist === 4 ? 0.88 : 1]})},
                  ],
                };
            return (
              <Animated.View key={o} style={style}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${WEEKDAYS[day.getDay()]} ${day.getDate()} ${MONTHS[day.getMonth()]}`}
                  onPress={() => {
                    if (moving) {
                      onPick?.(day);
                      setOpen(false);
                    } else if (center) {
                      setOpen(v => !v);
                    } else if (open) {
                      onSelect(day);
                    }
                  }}
                  style={[
                    styles.ball,
                    center && styles.ballCenter,
                    day.getDate() === 1 && !center && styles.ballMonthStart,
                  ]}>
                  <Text
                    style={[
                      styles.ballNum,
                      center && styles.ballNumCenter,
                      past && !center && styles.ballPast,
                    ]}>
                    {day.getDate()}
                  </Text>
                  <Text style={[styles.ballDay, center && styles.ballDayCenter]}>
                    {WEEKDAYS[day.getDay()]}
                  </Text>
                  {n > 0 && (
                    <View style={styles.dots}>
                      {Array.from({length: n}).map((_, i) => (
                        <View
                          key={i}
                          style={[styles.dot, center && styles.dotCenter, past && !center && styles.dotPast]}
                        />
                      ))}
                    </View>
                  )}
                </Pressable>
              </Animated.View>
            );
          })}

          <Animated.View style={[styles.arrow, {opacity: chipsOpacity}]}>
            <Pressable
              hitSlop={6}
              onPress={() => open && onSelect(shiftMonths(selected, 1))}
              accessibilityLabel="Next month">
              <Text style={styles.arrowText}>▼</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center'},
  scrim: {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000000AA'},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 8},
  chips: {marginRight: 10, alignItems: 'flex-end', gap: 8},
  monthChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  monthText: {color: colors.text, fontSize: 12, fontWeight: '800', letterSpacing: 1.5},
  moveChip: {
    maxWidth: 210,
    backgroundColor: colors.primary,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  moveLabel: {color: '#555555', fontSize: 10, fontWeight: '800', letterSpacing: 1.5},
  moveTitle: {color: colors.onPrimary, fontSize: 14, fontWeight: '800', marginTop: 2},
  todayChip: {backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 7},
  todayText: {color: colors.onPrimary, fontSize: 11, fontWeight: '800', letterSpacing: 1},
  rail: {
    width: CLOSED,
    borderRadius: CLOSED / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  railOpen: {backgroundColor: colors.surface, borderColor: '#2E2E2E'},
  arrow: {height: 22, alignItems: 'center', justifyContent: 'center'},
  arrowText: {color: colors.textMuted, fontSize: 10, fontWeight: '800'},
  ball: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  ballCenter: {width: 50, height: 50, borderRadius: 25, backgroundColor: colors.primary},
  ballMonthStart: {borderWidth: 1.5, borderColor: colors.primary},
  ballNum: {color: '#D8D8D8', fontSize: 15, fontWeight: '800', lineHeight: 17},
  ballNumCenter: {color: colors.onPrimary, fontSize: 18, lineHeight: 20},
  ballPast: {color: '#6A6A6A'},
  ballDay: {color: '#9A9A9A', fontSize: 8.5, fontWeight: '700', letterSpacing: 0.6, marginTop: 1},
  ballDayCenter: {color: '#333333'},
  dots: {position: 'absolute', bottom: 3, flexDirection: 'row', gap: 2},
  dot: {width: 3, height: 3, borderRadius: 2, backgroundColor: colors.primary},
  dotCenter: {backgroundColor: colors.onPrimary},
  dotPast: {backgroundColor: '#4A4A4A'},
});
