import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, View } from 'react-native';
import { useAppStore } from '@/src/store/app-store';
import { WalkthroughContext } from './walkthrough-context';
import { WalkthroughOverlay } from './walkthrough-overlay';
import { WALKTHROUGH_STEPS, type SpotlightBounds } from './walkthrough-steps';

export function HomeWalkthrough({ children }: { children: ReactNode }) {
  const targets = useRef(new Map<string, View>()).current;
  const origin = useRef<View>(null);
  const focused = useIsFocused();
  const hydrated = useAppStore((state) => state.hasHydrated);
  const completed = useAppStore((state) => state.hasCompletedWalkthrough);
  const complete = useAppStore((state) => state.setHasCompletedWalkthrough);
  const [step, setStep] = useState(0);
  const [bounds, setBounds] = useState<SpotlightBounds | null>(null);
  const visible = focused && hydrated && !completed;
  useEffect(() => {
    if (!completed) setStep(0);
  }, [completed]);
  useEffect(() => {
    setBounds(null);
    if (!visible) return;
    let active = true;
    const measure = () =>
      origin.current?.measureInWindow((ox, oy) => {
        targets.get(WALKTHROUGH_STEPS[step].id)?.measureInWindow((x, y, width, height) => {
          if (!active || width <= 0 || height <= 0) return;
          setBounds((previous) => {
            const next = { x: x - ox, y: y - oy, width, height };
            return previous &&
              Object.keys(next).every(
                (key) =>
                  previous[key as keyof SpotlightBounds] === next[key as keyof SpotlightBounds]
              )
              ? previous
              : next;
          });
        });
      });
    const timer = setInterval(measure, 200);
    measure();
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [visible, step, targets]);
  const close = () => complete(true);
  return (
    <WalkthroughContext.Provider value={targets}>
      {children}
      <Modal
        visible={visible}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="fade"
        onRequestClose={close}
      >
        <View ref={origin} collapsable={false} style={{ flex: 1 }}>
          <WalkthroughOverlay
            bounds={bounds}
            step={step}
            onClose={close}
            onBack={() => setStep(step - 1)}
            onNext={() => (step === WALKTHROUGH_STEPS.length - 1 ? close() : setStep(step + 1))}
            onCalendar={() => {
              close();
              router.push('/settings/calendar-sync');
            }}
          />
        </View>
      </Modal>
    </WalkthroughContext.Provider>
  );
}
