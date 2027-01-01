import { Image } from 'expo-image';
import { Href, router } from 'expo-router';
import { ArrowUp, ArrowUpRight, ChevronRight, Sparkles } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askMap, type AskMapAnswer } from '@/src/api/mind-map';
import { ProLockSheet } from '@/src/components/brain-map/pro-lock-sheet';
import { CaptureHeader } from '@/src/components/capture/capture-header';
import { useBobbleColors } from '@/src/hooks/use-bobble-colors';
import { useIsPro } from '@/src/hooks/use-subscription';
import { Typography } from '@/src/theme/fonts';

const ANSWER_MASCOT = require('@/src/assets/images/bobble-nerd.png');
const MASCOT = require('@/src/assets/images/bobble-search.png');
const SUGGESTIONS = [
  'What have I been focusing on lately?',
  'What commitments have I mentioned?',
  'What patterns do you notice in my thoughts?',
];

type Turn = { id: number; question: string; answer?: AskMapAnswer; error?: string };

function Welcome({ onSelect }: { onSelect: (question: string) => void }) {
  const colors = useBobbleColors();
  const float = useRef(new Animated.Value(0)).current;
  const appear = useRef(SUGGESTIONS.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const breathing = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: -5, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    const entrance = Animated.stagger(100, appear.map((value) => Animated.timing(value, { toValue: 1, duration: 300, useNativeDriver: true })));
    breathing.start(); entrance.start();
    return () => { breathing.stop(); entrance.stop(); };
  }, [appear, float]);
  return (
    <View style={styles.welcome}>
      <Animated.View style={{ transform: [{ translateY: float }] }}>
        <Image source={MASCOT} style={styles.mascot} contentFit="contain" />
      </Animated.View>
      <Text style={[styles.welcomeTitle, { color: colors.text }]}>What’s on your mind?</Text>
      <Text style={[styles.welcomeCopy, { color: colors.textSecondary }]}>Explore your thoughts, rediscover ideas, and connect the dots.</Text>
      <View style={styles.suggestions}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Try asking</Text>
        {SUGGESTIONS.map((question, index) => (
          <Animated.View key={question} style={{ opacity: appear[index], transform: [{ translateY: appear[index]!.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
            <Pressable accessibilityRole="button" onPress={() => onSelect(question)} style={({ pressed }) => [styles.suggestion, { backgroundColor: colors.surface }, pressed && styles.pressed]}>
              <Sparkles size={19} color={colors.primary} />
              <Text style={[styles.suggestionText, { color: colors.text }]}>{question}</Text>
              <ArrowUpRight size={17} color={colors.textSecondary} />
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

function Thinking() {
  const colors = useBobbleColors();
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
    ]));
    animation.start(); return () => animation.stop();
  }, [pulse]);
  return <Animated.View accessibilityLabel="Connecting your thoughts" style={[styles.answerCard, { backgroundColor: colors.surface, opacity: pulse }]}><Text style={[styles.body, { color: colors.textSecondary }]}>Connecting your thoughts…</Text></Animated.View>;
}

function AnswerCard({ turn, onRetry }: { turn: Turn; onRetry: () => void }) {
  const colors = useBobbleColors();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => { const animation = Animated.timing(fade, { toValue: 1, duration: 280, useNativeDriver: true }); animation.start(); return () => animation.stop(); }, [fade]);
  return (
    <Animated.View style={[styles.answerCard, { backgroundColor: colors.surface, opacity: fade }]}>
      <View style={styles.answerHeading}><Image source={ANSWER_MASCOT} style={styles.answerMascot} contentFit="contain" accessible={false} /><Text style={[styles.answerLabel, { color: colors.primary }]}>Bobble’s thoughts</Text></View>
      <Text style={[styles.body, { color: colors.text }]}>{turn.answer?.answer ?? turn.error}</Text>
      {turn.answer?.mode === 'fixture' || turn.answer?.mode === 'local-mock' ? <Text style={[styles.caption, { color: colors.textSecondary }]}>Local test answer</Text> : null}
      {turn.answer?.sources.length ? <Text style={[styles.sourceLabel, { color: colors.textSecondary }]}>From your Bobbles</Text> : null}
      {turn.answer?.sources.map((source) => (
        <Pressable key={source.id} accessibilityRole="button" accessibilityLabel={`Open Bobble: ${source.title}`} onPress={() => router.push({ pathname: '/bobble/[id]', params: { id: source.id } } as Href)} style={({ pressed }) => [styles.source, { borderColor: colors.border }, pressed && styles.pressed]}>
          <Text style={[styles.sourceTitle, { color: colors.primary }]}>{source.title}</Text><ChevronRight size={18} color={colors.primary} />
        </Pressable>
      ))}
      {turn.error || turn.answer?.status === 'indexing' ? <Pressable accessibilityRole="button" onPress={onRetry}><Text style={[styles.retry, { color: colors.primary }]}>Try again</Text></Pressable> : null}
    </Animated.View>
  );
}

export default function AskMapScreen() {
  const insets = useSafeAreaInsets();
  const colors = useBobbleColors();
  const isPro = useIsPro();
  const [query, setQuery] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [asking, setAsking] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const nextId = useRef(0);
  const busy = useRef(false);

  const submitQuestion = async (value: string, retryId?: number) => {
    const question = value.trim();
    if (!question || busy.current) return;
    const id = retryId ?? ++nextId.current;
    const previousQuestions = turns.filter((turn) => turn.id < id && turn.answer?.status === 'answered')
      .slice(-2).map((turn) => turn.question.slice(0, 300));
    busy.current = true; setAsking(true); setQuery('');
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setTurns((current) => retryId ? current.map((turn) => turn.id === retryId ? { id, question } : turn) : [...current, { id, question }]);
    try {
      const answer = await askMap(question, previousQuestions);
      setTurns((current) => current.map((turn) => turn.id === id ? { ...turn, answer } : turn));
    } catch {
      setTurns((current) => current.map((turn) => turn.id === id ? { ...turn, error: 'I couldn’t connect right now. Please try again.' } : turn));
    } finally { busy.current = false; setAsking(false); }
  };

  if (!isPro) return <View style={[styles.root, { paddingTop: insets.top + 8 }]}><CaptureHeader title="Ask the map" onBack={() => router.back()} safeTop={false} /><ProLockSheet visible reason="ask" onClose={() => router.back()} /></View>;
  return (
    <KeyboardAvoidingView style={[styles.root, { paddingTop: insets.top + 8 }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <CaptureHeader title="Ask the map" onBack={() => router.back()} safeTop={false} />
      <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} onContentSizeChange={() => { if (turns.length) scroll.current?.scrollToEnd({ animated: true }); }}>
        {!turns.length ? <Welcome onSelect={(question) => void submitQuestion(question)} /> : turns.map((turn) => (
          <View key={turn.id} style={styles.turn}>
            <View style={[styles.question, { backgroundColor: colors.primary }]}><Text style={styles.questionText}>{turn.question}</Text></View>
            {turn.answer || turn.error ? <AnswerCard turn={turn} onRetry={() => void submitQuestion(turn.question, turn.id)} /> : <Thinking />}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.composer, { backgroundColor: colors.surface, marginBottom: Math.max(insets.bottom, 12) }]}>
        <TextInput value={query} onChangeText={setQuery} placeholder="Ask about your Bobbles…" placeholderTextColor={colors.textSecondary} style={[styles.input, { color: colors.text }]} maxLength={1000} multiline accessibilityLabel="Your question" />
        <Pressable accessibilityRole="button" accessibilityLabel="Send question" disabled={!query.trim() || asking} onPress={() => void submitQuestion(query)} style={({ pressed }) => [styles.send, { backgroundColor: colors.primary }, (!query.trim() || asking) && styles.disabled, pressed && styles.pressed]}><ArrowUp color="#FFFFFF" size={22} /></Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 20 }, scroll: { flex: 1 }, scrollContent: { flexGrow: 1, paddingTop: 14, paddingBottom: 20 },
  welcome: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, paddingTop: 8 }, mascot: { width: 150, height: 150 },
  welcomeTitle: { ...Typography.heading, fontSize: 24, lineHeight: 32, textAlign: 'center' }, welcomeCopy: { ...Typography.body, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 300 },
  suggestions: { width: '100%', gap: 9, marginTop: 22 }, label: { ...Typography.body, fontSize: 14, marginLeft: 4, marginBottom: 1 },
  suggestion: { minHeight: 56, borderRadius: 19, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 11 }, suggestionText: { ...Typography.body, flex: 1, fontSize: 15, lineHeight: 20 },
  turn: { gap: 10, marginBottom: 18 }, question: { alignSelf: 'flex-end', borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 12, maxWidth: '88%' }, questionText: { ...Typography.body, color: '#FFFFFF', fontSize: 15, lineHeight: 22 },
  answerMascot: { width: 28, height: 32, marginTop: -4 },
  answerCard: { borderRadius: 22, padding: 17, gap: 10 }, answerHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, answerLabel: { ...Typography.button, fontSize: 14 }, body: { ...Typography.body, fontSize: 16, lineHeight: 24 }, caption: { ...Typography.caption, fontSize: 12 }, sourceLabel: { ...Typography.button, fontSize: 13, marginTop: 6 },
  source: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, sourceTitle: { ...Typography.button, flex: 1, fontSize: 14 }, retry: { ...Typography.button, fontSize: 14, paddingVertical: 4 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderRadius: 24, padding: 8, paddingLeft: 16 }, input: { ...Typography.input, flex: 1, fontSize: 16, lineHeight: 22, paddingVertical: 10, maxHeight: 110 }, send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: 0.4 }, pressed: { opacity: 0.7 },
});
