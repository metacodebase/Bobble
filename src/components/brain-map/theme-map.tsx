import { useContext, useRef, useState } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { MapScale } from './pinch-zoom-mind-map';
import { useSaveThemeOverrides } from '@/src/hooks/mind-map';
import { toast } from '@/src/utils/toast';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import type {
  ThemeMapOverrides,
  ThemeBrainMap,
  ThemeMapTheme,
} from '@/src/features/mind-map/types';
import { useNightForeground } from '@/src/hooks/use-night-foreground';
import { FontFamily, Typography } from '@/src/theme/fonts';

const MAX_WIDTH = 360;
const HEIGHT = 280;
const CENTER_W = 112;
const CENTER_H = 72;
const NODE_W = 104;
const NODE_H = 68;

type Point = { x: number; y: number };

function centerOf(pos: Point, w: number, h: number) {
  return { x: pos.x + w / 2, y: pos.y + h / 2 };
}

type ThemeMapProps = {
  map: ThemeBrainMap;
  overrides: ThemeMapOverrides;
  editable: boolean;
  onPressTheme: (theme: ThemeMapTheme) => void;
};

export function ThemeMap({ map, onPressTheme, overrides, editable }: ThemeMapProps) {
  const night = useNightForeground();
  const { width: screenWidth } = useWindowDimensions();
  const canvasWidth = Math.min(MAX_WIDTH, screenWidth - 32);
  const save = useSaveThemeOverrides();
  const scale = useContext(MapScale);
  const height = HEIGHT + Math.ceil(map.extraThemes.length / 2) * 84;
  const [drag, setDrag] = useState<{ id: string; pos: Point } | null>(null);
  const start = useRef({ x: 0, y: 0, absoluteX: 0, absoluteY: 0 });
  const position = (id: string, fallback: Point, w: number, h: number) => {
    if (drag?.id === id) return drag.pos;
    const point = overrides.positions?.[id];
    return point ? { x: point.x * (canvasWidth - w), y: point.y * (height - h) } : fallback;
  };
  function pan(id: string, pos: Point, w: number, h: number) {
    const move = (event: { absoluteX: number; absoluteY: number }) => ({
      x: Math.min(
        canvasWidth - w,
        Math.max(0, start.current.x + (event.absoluteX - start.current.absoluteX) / scale.value)
      ),
      y: Math.min(
        height - h,
        Math.max(0, start.current.y + (event.absoluteY - start.current.absoluteY) / scale.value)
      ),
    });
    return Gesture.Pan()
      .enabled(editable)
      .maxPointers(1)
      .minDistance(5)
      .runOnJS(true)
      .onBegin((event) => {
        start.current = { ...pos, absoluteX: event.absoluteX, absoluteY: event.absoluteY };
      })
      .onStart(() => {
        setDrag({ id, pos });
      })
      .onUpdate((event) => setDrag({ id, pos: move(event) }))
      .onEnd((event, success) => {
        if (!success) return;
        const point = move(event);
        const normalized = { x: point.x / (canvasWidth - w), y: point.y / (height - h) };
        save.mutate(
          { ...overrides, positions: { ...overrides.positions, [id]: normalized } },
          {
            onError: () => toast.error('Could not save position'),
            onSettled: () => setDrag((current) => (current?.id === id ? null : current)),
          }
        );
      })
      .onFinalize((_, success) => {
        if (!success) setDrag(null);
      });
  }
  const origin = { x: (canvasWidth - CENTER_W) / 2, y: (HEIGHT - CENTER_H) / 2 };
  const centerPos = position('center', origin, CENTER_W, CENTER_H);
  const layout: Record<ThemeMapTheme['position'], Point> = {
    top: { x: (canvasWidth - NODE_W) / 2, y: 8 },
    left: { x: 4, y: origin.y + (CENTER_H - NODE_H) / 2 },
    right: { x: canvasWidth - NODE_W - 4, y: origin.y + (CENTER_H - NODE_H) / 2 },
    'bottom-left': { x: 16, y: HEIGHT - NODE_H - 12 },
    'bottom-right': { x: canvasWidth - NODE_W - 16, y: HEIGHT - NODE_H - 12 },
  };
  const center = centerOf(centerPos, CENTER_W, CENTER_H);
  const placed = [...map.themes, ...map.extraThemes].map((theme, index) => ({
    theme,
    pos: position(
      theme.id,
      index < 5
        ? layout[theme.position]
        : {
            x: index % 2 ? 16 : canvasWidth - NODE_W - 16,
            y: HEIGHT + Math.floor((index - 5) / 2) * 84,
          },
      NODE_W,
      NODE_H
    ),
  }));
  const byId = new Map(placed.map((item) => [item.theme.id, item]));

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, night.text ? { color: night.text } : null]}>Your themes</Text>
      <View style={[styles.canvas, { width: canvasWidth, height }]}>
        <Svg width={canvasWidth} height={height} style={StyleSheet.absoluteFill}>
          {placed.map(({ theme, pos }) => {
            const tip = centerOf(pos, NODE_W, NODE_H);
            return (
              <Line
                key={`spoke-${theme.id}`}
                x1={center.x}
                y1={center.y}
                x2={tip.x}
                y2={tip.y}
                stroke={theme.lineColor}
                strokeWidth={2}
              />
            );
          })}
          {map.connections.map((connection) => {
            const from = byId.get(connection.fromThemeId);
            const to = byId.get(connection.toThemeId);
            if (!from || !to) return null;
            const a = centerOf(from.pos, NODE_W, NODE_H);
            const b = centerOf(to.pos, NODE_W, NODE_H);
            return (
              <Line
                key={`link-${connection.fromThemeId}-${connection.toThemeId}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#C4B5FD"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            );
          })}
        </Svg>

        <GestureDetector gesture={pan('center', centerPos, CENTER_W, CENTER_H)}>
          <View
            style={[
              styles.centerNode,
              drag?.id === 'center' && styles.dragging,
              { left: centerPos.x, top: centerPos.y, width: CENTER_W, height: CENTER_H },
            ]}
          >
            <Text style={styles.centerTitle}>You</Text>
          </View>
        </GestureDetector>
        {placed.map(({ theme, pos }) => (
          <GestureDetector key={theme.id} gesture={pan(theme.id, pos, NODE_W, NODE_H)}>
            <Pressable
              accessibilityHint={editable ? 'Drag to reposition or tap to open' : undefined}
              accessibilityRole="button"
              accessibilityLabel={`${theme.title}, ${theme.looping ? 'looping' : `${theme.openCount} open`}`}
              onPress={() => onPressTheme(theme)}
              style={[
                styles.themeNode,
                drag?.id === theme.id && styles.dragging,
                {
                  left: pos.x,
                  top: pos.y,
                  width: NODE_W,
                  height: NODE_H,
                  backgroundColor: theme.backgroundColor,
                },
              ]}
            >
              <Text style={styles.themeTitle} numberOfLines={1}>
                {theme.title}
              </Text>
              <Text style={styles.themeMeta} numberOfLines={1}>
                {theme.looping ? 'Looping' : `${theme.openCount} open`}
              </Text>
            </Pressable>
          </GestureDetector>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dragging: { zIndex: 10, elevation: 6, opacity: 0.9 },
  wrap: {
    alignItems: 'center',
    width: '100%',
  },
  label: {
    ...Typography.heading,
    fontFamily: FontFamily.bold,
    fontSize: 15,
    lineHeight: 20,
    color: '#111111',
    marginBottom: 4,
  },
  canvas: {
    position: 'relative',
  },
  centerNode: {
    position: 'absolute',
    borderRadius: 18,
    backgroundColor: '#C4B5FD',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  centerTitle: {
    ...Typography.heading,
    fontSize: 16,
    lineHeight: 20,
    color: '#4C1D95',
    textAlign: 'center',
  },
  themeNode: {
    position: 'absolute',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  themeTitle: {
    ...Typography.heading,
    fontSize: 13,
    lineHeight: 16,
    color: '#3B2F4A',
  },
  themeMeta: {
    ...Typography.body,
    fontSize: 11,
    lineHeight: 14,
    color: '#6B5B7A',
    marginTop: 2,
  },
});
