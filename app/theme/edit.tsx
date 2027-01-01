import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProLockSheet } from '@/src/components/brain-map/pro-lock-sheet';
import { CaptureHeader } from '@/src/components/capture/capture-header';
import { PrimaryButton } from '@/src/components/onboarding/primary-button';
import { findTheme } from '@/src/features/mind-map/build-theme-map';
import { bobbleItemKey, taskItemKey } from '@/src/features/mind-map/theme-overrides';
import { useSaveThemeOverrides, useThemeBrainMap } from '@/src/hooks/mind-map';
import { useBobbleColors } from '@/src/hooks/use-bobble-colors';
import { useIsPro } from '@/src/hooks/use-subscription';
import { Typography } from '@/src/theme/fonts';
import { toast } from '@/src/utils/toast';

import {
  Check,
  ChevronRight,
  Circle,
  FolderInput,
  GitMerge,
  GitFork,
  GripVertical,
  Layers,
  Pencil,
} from 'lucide-react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeInDown, FadeIn, ReduceMotion } from 'react-native-reanimated';

const actions = {
  rename: {
    title: 'Rename',
    icon: Pencil,
    tint: '#7951D6',
    description: 'Give this theme a new name',
  },
  merge: {
    title: 'Merge',
    icon: GitMerge,
    tint: '#3079C3',
    description: 'Bring another theme into this one',
  },
  split: {
    title: 'Split',
    icon: GitFork,
    tint: '#C44884',
    description: 'Start a new theme from a Bobble',
  },
  move: {
    title: 'Move tasks',
    icon: FolderInput,
    tint: '#138772',
    description: 'Send tasks to another theme',
  },
};
type Action = keyof typeof actions;
const enter = FadeInDown.duration(200).reduceMotion(ReduceMotion.System);
const pressedStyle = ({ pressed }: { pressed: boolean }) => ({ opacity: pressed ? 0.68 : 1 });
type Box = { x: number; y: number; w: number; h: number };

export default function EditThemeScreen() {
  const insets = useSafeAreaInsets();
  const colors = useBobbleColors();
  const isPro = useIsPro();
  const { themeId } = useLocalSearchParams<{ themeId: string }>();
  const { map, overrides, isLoading } = useThemeBrainMap();
  const save = useSaveThemeOverrides();
  const theme = findTheme(map, themeId);
  const others = [...map.themes, ...map.extraThemes].filter((t) => t.id !== themeId);
  const [mode, setMode] = useState<Action | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [drag, setDrag] = useState<{ title: string; x: number; y: number; over?: string } | null>(
    null
  );
  const targets = useRef(new Map<string, View>());
  const boxes = useRef(new Map<string, Box>());
  const root = useRef<View>(null);
  const origin = useRef({ x: 0, y: 0 });
  const text = { color: colors.text };
  const muted = { color: colors.textSecondary };
  const surface = { backgroundColor: colors.surface };
  const active = { borderColor: colors.primary, backgroundColor: colors.primary + '18' };
  const back = () => (mode ? setMode(null) : router.back());
  const header = (
    <CaptureHeader
      title={mode ? actions[mode].title : 'Edit theme'}
      onBack={back}
      safeTop={false}
    />
  );
  const padding = { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 };
  if (!isPro || !theme)
    return (
      <View style={[s.root, padding]}>
        {header}
        {!isPro ? (
          <ProLockSheet visible reason="edit" onClose={() => router.back()} />
        ) : (
          <Text style={[s.body, muted]}>
            {isLoading ? 'Opening theme…' : 'This theme is no longer available.'}
          </Text>
        )}
      </View>
    );

  const dest = others.find((t) => t.id === target);
  const tasks = theme.tasks.filter((t) => selected.includes(t.id));
  const bobble = theme.bobbles.find((b) => selected.includes(b.id));
  const splitId = bobble ? 'split-' + bobble.id : '';
  const title = name.trim();
  const count = tasks.length + ' task' + (tasks.length === 1 ? '' : 's');
  const disabled = {
    rename: '',
    merge: others.length ? '' : 'Create another theme first',
    split: theme.bobbles.some((b) => 'split-' + b.id !== theme.id)
      ? ''
      : 'No Bobbles available to split',
    move: !theme.tasks.length
      ? 'No tasks to move'
      : !others.length
        ? 'Create another theme first'
        : '',
  };
  const preview =
    mode === 'rename'
      ? title && title !== theme.title
        ? theme.title + ' → ' + title
        : ''
      : mode === 'merge'
        ? dest
          ? dest.title + ' → ' + theme.title
          : ''
        : mode === 'split'
          ? bobble && title
            ? 'New theme · ' + title
            : ''
          : dest && tasks.length
            ? count + ' → ' + dest.title
            : '';
  const commit = () => {
    if (!preview || save.isPending) return;
    const next = { ...overrides };
    if (mode === 'rename') next.names = { ...next.names, [theme.id]: title };
    else if (mode === 'merge' && dest) next.merges = { ...next.merges, [dest.id]: theme.id };
    else if (mode === 'split' && bobble) {
      next.merges = { ...next.merges };
      delete next.merges[splitId];
      next.customThemes = [
        ...next.customThemes.filter((t) => t.id !== splitId),
        { id: splitId, title },
      ];
      next.names = { ...next.names, [splitId]: title };
      next.itemThemes = { ...next.itemThemes, [bobbleItemKey(bobble.id)]: splitId };
    } else if (mode === 'move' && dest) {
      next.itemThemes = { ...next.itemThemes };
      for (const task of tasks) next.itemThemes[taskItemKey(task.id)] = dest.id;
    } else return;
    const leavesEmpty =
      mode === 'move'
        ? tasks.length === theme.tasks.length && !theme.bobbles.length
        : mode === 'split' &&
          theme.bobbles.length === 1 &&
          theme.tasks.every(
            (t) => t.bobbleId === bobble?.id && !overrides.itemThemes[taskItemKey(t.id)]
          );
    save.mutate(next, {
      onSuccess: () => {
        toast.success(
          mode === 'rename'
            ? 'Theme renamed'
            : mode === 'merge'
              ? 'Themes merged'
              : mode === 'split'
                ? 'Theme created'
                : 'Tasks moved'
        );
        if (leavesEmpty) router.dismissTo('/(tabs)/brain-map');
        else router.back();
      },
      onError: () => toast.error('Could not save. Please try again.'),
    });
  };
  const submit = () =>
    mode === 'merge' && dest
      ? Alert.alert(
          'Merge themes?',
          dest.title +
            ' will disappear from your map. Its Bobbles and tasks will join ' +
            theme.title +
            '.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Merge', onPress: commit },
          ]
        )
      : commit();
  const field = (
    <TextInput
      accessibilityLabel="Theme name"
      value={name}
      onChangeText={setName}
      maxLength={200}
      autoFocus={mode === 'rename'}
      selectTextOnFocus
      returnKeyType="done"
      placeholder="Theme name"
      placeholderTextColor={colors.textSecondary}
      style={[s.field, surface, text, { borderColor: colors.primary }]}
    />
  );
  const tick = (checked: boolean) =>
    checked ? (
      <Check color={colors.primary} size={21} />
    ) : (
      <Circle size={20} color={colors.textSecondary} />
    );
  function taskDrag(id: string, label: string) {
    const hit = (x: number, y: number) =>
      Array.from(boxes.current).find(
        ([, b]) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
      )?.[0];
    return Gesture.Pan()
      .runOnJS(true)
      .minDistance(4)
      .onBegin(() => {
        boxes.current.clear();
        root.current?.measureInWindow((x, y) => {
          origin.current = { x, y };
        });
        targets.current.forEach((ref, key) =>
          ref.measureInWindow((x, y, w, h) => boxes.current.set(key, { x, y, w, h }))
        );
      })
      .onUpdate(({ absoluteX: x, absoluteY: y }) =>
        setDrag({
          title: selected.includes(id) && tasks.length > 1 ? count : label,
          x: x - origin.current.x,
          y: y - origin.current.y,
          over: hit(x, y),
        })
      )
      .onEnd(({ absoluteX: x, absoluteY: y }, success) => {
        const key = hit(x, y);
        if (success && key) {
          setSelected((old) => (old.includes(id) ? old : [id]));
          setTarget(key);
        }
      })
      .onFinalize(() => setDrag(null));
  }
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1 }}
    >
      <View ref={root} collapsable={false} style={[s.root, padding]}>
        {header}
        <View style={[s.summary, surface]}>
          <View style={[s.badge, { backgroundColor: theme.backgroundColor }]}>
            <Layers size={24} color="#583486" />
          </View>
          <View style={s.flex}>
            <Text numberOfLines={2} style={[s.heading, text]}>
              {theme.title}
            </Text>
            <Text style={[s.body, muted]}>
              {theme.bobbles.length} Bobble{theme.bobbles.length === 1 ? '' : 's'} ·{' '}
              {theme.tasks.length} task{theme.tasks.length === 1 ? '' : 's'}
            </Text>
          </View>
        </View>
        <Animated.View key={mode ?? 'menu'} entering={enter} style={s.flex}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.list}
            showsVerticalScrollIndicator={false}
          >
            {!mode ? (
              <>
                <Text style={[s.subtitle, text]}>What would you like to do?</Text>
                {(Object.keys(actions) as Action[]).map((key) => {
                  const { title: label, tint, icon: Icon, description } = actions[key];
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      disabled={!!disabled[key]}
                      style={(state) => [
                        s.row,
                        surface,
                        pressedStyle(state),
                        !!disabled[key] && s.dim,
                      ]}
                      onPress={() => {
                        setName(key === 'rename' ? theme.title : '');
                        setTarget('');
                        setSelected([]);
                        setMode(key);
                      }}
                    >
                      <View style={[s.badge, { backgroundColor: tint + '19' }]}>
                        <Icon size={22} color={tint} />
                      </View>
                      <View style={s.flex}>
                        <Text style={[s.subtitle, text]}>{label}</Text>
                        <Text style={[s.body, muted]}>{disabled[key] || description}</Text>
                      </View>
                      <ChevronRight size={20} color={colors.textSecondary} />
                    </Pressable>
                  );
                })}
              </>
            ) : null}
            {mode === 'rename' ? (
              <>
                <Text style={[s.subtitle, text]}>New theme name</Text>
                {field}
              </>
            ) : null}
            {mode === 'merge' ? (
              <>
                <Text style={[s.subtitle, text]}>Which theme should join {theme.title}?</Text>
                {others.map((t) => (
                  <Pressable
                    key={t.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: t.id === target }}
                    onPress={() => setTarget(t.id)}
                    style={(state) => [
                      s.row,
                      surface,
                      t.id === target && active,
                      pressedStyle(state),
                    ]}
                  >
                    <View style={[s.dot, { backgroundColor: t.backgroundColor }]} />
                    <View style={s.flex}>
                      <Text style={[s.subtitle, text]}>{t.title}</Text>
                      <Text style={[s.body, muted]}>
                        {t.bobbles.length} Bobble{t.bobbles.length === 1 ? '' : 's'} ·{' '}
                        {t.tasks.length} task{t.tasks.length === 1 ? '' : 's'}
                      </Text>
                    </View>
                    {tick(t.id === target)}
                  </Pressable>
                ))}
              </>
            ) : null}
            {mode === 'split' ? (
              <>
                <Text style={[s.subtitle, text]}>Choose a Bobble for the new theme</Text>
                <Text style={[s.body, muted]}>
                  Its linked tasks follow it unless you’ve already moved them.
                </Text>
                {theme.bobbles
                  .filter((b) => 'split-' + b.id !== theme.id)
                  .map((b) => (
                    <Pressable
                      key={b.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: b.id === bobble?.id }}
                      onPress={() => {
                        setSelected([b.id]);
                        setName(b.title.slice(0, 200));
                      }}
                      style={(state) => [
                        s.row,
                        surface,
                        b.id === bobble?.id && active,
                        pressedStyle(state),
                      ]}
                    >
                      {tick(b.id === bobble?.id)}
                      <Text style={[s.flex, s.label, text]}>{b.title}</Text>
                    </Pressable>
                  ))}
                {bobble ? (
                  <Animated.View entering={enter} style={s.stack}>
                    <Text style={[s.subtitle, text]}>Name the new theme</Text>
                    {field}
                  </Animated.View>
                ) : null}
              </>
            ) : null}
            {mode === 'move' ? (
              <>
                <Text style={[s.body, muted]}>
                  Tap tasks and choose a theme below, or drag a handle onto a theme.
                </Text>
                {theme.tasks.map((t) => {
                  const checked = selected.includes(t.id);
                  return (
                    <View key={t.id} style={[s.task, surface, checked && active]}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked }}
                        onPress={() =>
                          setSelected((old) =>
                            checked ? old.filter((i) => i !== t.id) : [...old, t.id]
                          )
                        }
                        style={(state) => [s.choice, pressedStyle(state)]}
                      >
                        {tick(checked)}
                        <Text style={[s.label, text, s.flex]}>{t.title}</Text>
                      </Pressable>
                      <GestureDetector gesture={taskDrag(t.id, t.title)}>
                        <View collapsable={false} style={s.handle}>
                          <GripVertical size={21} color={colors.textSecondary} />
                        </View>
                      </GestureDetector>
                    </View>
                  );
                })}
              </>
            ) : null}
          </ScrollView>
          {mode === 'move' ? (
            <View style={s.stack}>
              <Text style={[s.subtitle, text]}>{drag ? 'Drop onto a theme' : 'Move to'}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={s.chips}
              >
                {others.map((t) => (
                  <Pressable
                    key={t.id}
                    ref={(v) => {
                      if (v) targets.current.set(t.id, v);
                      else targets.current.delete(t.id);
                    }}
                    collapsable={false}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: t.id === target }}
                    onPress={() => setTarget(t.id)}
                    style={(state) => [
                      s.chip,
                      surface,
                      (drag ? drag.over === t.id : target === t.id) && active,
                      pressedStyle(state),
                    ]}
                  >
                    {target === t.id ? (
                      <Check size={16} color={colors.primary} />
                    ) : (
                      <View style={[s.dot, { backgroundColor: t.backgroundColor }]} />
                    )}
                    <Text numberOfLines={1} style={[s.label, text]}>
                      {t.title}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
          {mode ? (
            <View style={s.footer}>
              {preview || mode === 'move' ? (
                <Animated.Text
                  key={mode === 'rename' ? 'name' : preview}
                  entering={FadeIn.duration(140)}
                  accessibilityLiveRegion="polite"
                  numberOfLines={2}
                  style={[s.preview, text]}
                >
                  {preview || (tasks.length ? 'Choose a destination' : 'Select one or more tasks')}
                </Animated.Text>
              ) : null}
              <PrimaryButton
                label={
                  mode === 'rename'
                    ? 'Save name'
                    : mode === 'merge'
                      ? 'Merge themes'
                      : mode === 'split'
                        ? 'Create theme'
                        : tasks.length
                          ? 'Move ' + count
                          : 'Move tasks'
                }
                disabled={!preview}
                loading={save.isPending}
                onPress={submit}
                showChevron={false}
              />
            </View>
          ) : null}
        </Animated.View>
        {drag ? (
          <View
            pointerEvents="none"
            style={[
              s.ghost,
              {
                top: drag.y - 63,
                left: Math.max(6, drag.x - 201),
                backgroundColor: colors.primary,
              },
            ]}
          >
            <Text numberOfLines={1} style={[s.label, { color: 'white' }]}>
              {drag.title}
            </Text>
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 18 },
  flex: { flex: 1 },
  stack: { gap: 9, paddingTop: 10 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 24 },
  badge: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { ...Typography.heading, fontSize: 21, lineHeight: 27 },
  subtitle: { ...Typography.heading, fontSize: 17, lineHeight: 23 },
  label: { ...Typography.body, fontSize: 16, lineHeight: 21 },
  body: { ...Typography.body, fontSize: 14, lineHeight: 20 },
  list: { gap: 11, paddingTop: 22, paddingBottom: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  dim: { opacity: 0.55 },
  dot: { width: 15, height: 15, borderRadius: 8 },
  field: { ...Typography.input, fontSize: 18, padding: 16, borderWidth: 1.5, borderRadius: 18 },
  task: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  choice: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingVertical: 14,
    paddingLeft: 13,
  },
  handle: { width: 46, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    minHeight: 48,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: 17,
    maxWidth: 210,
  },
  footer: { paddingTop: 12, gap: 10 },
  preview: { ...Typography.body, fontSize: 15, textAlign: 'center' },
  ghost: { position: 'absolute', width: 202, borderRadius: 16, padding: 12, elevation: 5 },
});
