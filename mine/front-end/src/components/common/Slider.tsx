import { dimension, radius } from '../../theme/tokens';
import React, { useRef } from 'react';
import { AccessibilityActionEvent, PanResponder, View } from 'react-native';
import { useTheme } from '../../theme/index';
import { clamp } from '../../utils/helpers';

// Minimal 0-100 slider built on PanResponder (no native slider library).
export default function Slider({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const { c } = useTheme();
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const box = useRef({ x: 0, w: 1 });
  const cb = useRef(onChange);
  cb.current = onChange;

  const setFrom = (pageX: number) => cb.current(Math.round(clamp((pageX - box.current.x) / box.current.w, 0, 1) * 100));
  const measure = (after?: () => void) =>
    ref.current?.measureInWindow((x: number, _y: number, w: number) => { box.current = { x, w: w || 1 }; after?.(); });

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => { const px = e.nativeEvent.pageX; measure(() => setFrom(px)); },
      onPanResponderMove: (_e, g) => setFrom(g.moveX),
    }),
  ).current;

  const onAction = (e: AccessibilityActionEvent) => {
    onChange(clamp(value + (e.nativeEvent.actionName === 'increment' ? 5 : -5), 0, 100));
  };

  return (
    <View
      ref={ref}
      onLayout={() => measure()}
      {...pan.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
      style={{ height: dimension(36), justifyContent: 'center' }}>
      <View style={{ height: dimension(8), borderRadius: radius(8), backgroundColor: c.soft, overflow: 'hidden' }}>
        <View style={{ width: `${value}%`, height: '100%', backgroundColor: c.pri2 }} />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute', left: `${value}%`, marginLeft: -11, width: dimension(22), height: dimension(22), borderRadius: radius(11),
          backgroundColor: c.white, borderWidth: 3, borderColor: c.pri2,
        }}
      />
    </View>
  );
}
