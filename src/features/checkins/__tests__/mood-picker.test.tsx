import { fireEvent, screen, within } from '@testing-library/react-native';
import { useState } from 'react';

import { vibrate } from '@/lib/vibration/vibrate';
import { renderWithProviders } from '@/test/render';

import { MoodPicker } from '../components/mood-picker';
import { type MoodKey, moods } from '../moods';

let mockReduceMotion = false;

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: () => mockReduceMotion,
}));
jest.mock('@/lib/vibration/vibrate', () => ({ vibrate: jest.fn() }));

const hidden = { includeHiddenElements: true } as const;

function Harness({ initial = null }: { initial?: MoodKey | null }) {
  const [value, setValue] = useState<MoodKey | null>(initial);
  return <MoodPicker value={value} onChange={setValue} />;
}

const radio = (label: string) => screen.getByRole('radio', { name: label });

beforeEach(() => {
  jest.clearAllMocks();
  mockReduceMotion = false;
});

describe('MoodPicker', () => {
  test('offers eight expressive faces and starts with none chosen', async () => {
    await renderWithProviders(<Harness />);
    expect(screen.getAllByRole('radio')).toHaveLength(8);
    for (const emoji of ['😍', '😊', '😌', '😐', '😔', '😫', '😡', '🥰']) {
      expect(screen.getByText(emoji)).toBeOnTheScreen();
    }
    for (const mood of moods) {
      expect(radio(mood.label).props.accessibilityState.checked).toBe(false);
    }
    expect(screen.getByText(/Tap the face that fits best/)).toBeOnTheScreen();
    expect(screen.getByText('Optional. Pick the one closest to how you feel.')).toBeOnTheScreen();
  });

  test('choosing a face fills the scene with its label, a warm message and a popping emoji', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Happy'));
    expect(radio('Happy').props.accessibilityState.checked).toBe(true);
    expect(radio('Thrilled').props.accessibilityState.checked).toBe(false);
    expect(screen.getByText('Lovely to hear. A good day is worth noticing.')).toBeOnTheScreen();
    expect(screen.getByTestId('mood-emoji-bubble', hidden)).toBeOnTheScreen();
    expect(screen.getByTestId('mood-glow', hidden)).toBeOnTheScreen();
    expect(screen.queryByText(/Tap the face that fits best/)).toBeNull();
  });

  test('every emotion gets its own, different message', async () => {
    await renderWithProviders(<Harness />);
    const seen = new Set<string>();
    for (const mood of moods) {
      await fireEvent.press(radio(mood.label));
      const first = mood.messages[0];
      expect(screen.getByText(first)).toBeOnTheScreen();
      seen.add(first);
    }
    expect(seen.size).toBe(moods.length);
  });

  test('switching moods replaces the scene instead of stacking messages', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Calm'));
    await fireEvent.press(radio('Down'));
    expect(screen.queryByText(moods.find((m) => m.key === 'calm')!.messages[0])).toBeNull();
    expect(screen.getByText(moods.find((m) => m.key === 'down')!.messages[0])).toBeOnTheScreen();
    expect(screen.getAllByTestId('mood-emoji-bubble', hidden)).toHaveLength(1);
  });

  test('coming back to a mood shows a fresh message', async () => {
    await renderWithProviders(<Harness />);
    const happy = moods.find((m) => m.key === 'happy')!;
    await fireEvent.press(radio('Happy'));
    expect(screen.getByText(happy.messages[0])).toBeOnTheScreen();
    await fireEvent.press(radio('Calm'));
    await fireEvent.press(radio('Happy'));
    expect(screen.getByText(happy.messages[1])).toBeOnTheScreen();
    expect(screen.queryByText(happy.messages[0])).toBeNull();
  });

  test('tapping the chosen face again clears it, because choosing is optional', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Okay'));
    expect(
      screen.getByText('Tap the same face again if you would rather not say.'),
    ).toBeOnTheScreen();
    await fireEvent.press(radio('Okay'));
    expect(radio('Okay').props.accessibilityState.checked).toBe(false);
    expect(screen.getByText(/Tap the face that fits best/)).toBeOnTheScreen();
  });

  test('a face that was already saved starts chosen', async () => {
    await renderWithProviders(<Harness initial="overwhelmed" />);
    expect(radio('Overwhelmed').props.accessibilityState.checked).toBe(true);
    expect(
      screen.getByText(moods.find((m) => m.key === 'overwhelmed')!.messages[0]),
    ).toBeOnTheScreen();
  });

  test('choosing gives a soft haptic, clearing does not', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Loved'));
    expect(vibrate).toHaveBeenCalledWith('moodSelected');
    jest.mocked(vibrate).mockClear();
    await fireEvent.press(radio('Loved'));
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe('Pebble reacts to the mood', () => {
  test('thrilled: celebrating with a spark', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Thrilled'));
    expect(screen.getAllByTestId('pebble-eye-happy', hidden)).toHaveLength(2);
    expect(screen.getByTestId('pebble-spark', hidden)).toBeOnTheScreen();
  });

  test('overwhelmed: Pebble turns sleepy and slow, never frowns back', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Overwhelmed'));
    expect(screen.getAllByTestId('pebble-eye-sleepy', hidden)).toHaveLength(2);
  });

  test('calm: Pebble rests', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Calm'));
    expect(screen.getAllByTestId('pebble-eye-closed', hidden)).toHaveLength(2);
  });

  test('before a choice Pebble is just waiting, with open eyes', async () => {
    await renderWithProviders(<Harness />);
    expect(screen.getAllByTestId('pebble-eye', hidden)).toHaveLength(2);
  });
});

describe('Pebble smiles for warm moods only', () => {
  test.each(['Loved', 'Thrilled', 'Happy', 'Calm'])('%s: a small smile', async (label) => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio(label));
    expect(screen.getByTestId('pebble-smile', hidden)).toBeOnTheScreen();
  });

  test.each(['Okay', 'Down', 'Overwhelmed', 'Frustrated'])(
    '%s: gentle, no forced smile',
    async (label) => {
      await renderWithProviders(<Harness />);
      await fireEvent.press(radio(label));
      expect(screen.queryByTestId('pebble-smile', hidden)).toBeNull();
    },
  );
});

describe('motion and accessibility', () => {
  test('floating particles drift while motion is allowed and follow the chosen mood', async () => {
    await renderWithProviders(<Harness />);
    expect(screen.queryByTestId('mood-particles', hidden)).toBeNull();
    await fireEvent.press(radio('Loved'));
    expect(screen.getByTestId('mood-particles', hidden)).toBeOnTheScreen();
    expect(screen.getAllByTestId('mood-particle', hidden).length).toBeGreaterThan(0);
  });

  test('with reduced motion there are no particles, and everything still works', async () => {
    mockReduceMotion = true;
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Thrilled'));
    expect(screen.queryByTestId('mood-particles', hidden)).toBeNull();
    expect(radio('Thrilled').props.accessibilityState.checked).toBe(true);
    expect(
      screen.getByText(moods.find((m) => m.key === 'thrilled')!.messages[0]),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('mood-emoji-bubble', hidden)).toBeOnTheScreen();
  });

  test('each face is a labelled radio and the group has a name', async () => {
    await renderWithProviders(<Harness />);
    expect(screen.getByLabelText('How is your mood?', hidden)).toBeOnTheScreen();
    for (const mood of moods) {
      expect(screen.getByRole('radio', { name: mood.label })).toBeOnTheScreen();
    }
  });

  test('the label and message are announced politely; decoration is hidden', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Happy'));
    const message = screen.getByTestId('mood-message');
    expect(message.props.accessibilityLiveRegion).toBe('polite');
    expect(within(message).getByText('Happy')).toBeOnTheScreen();
    expect(screen.getByTestId('mood-particles', hidden).props['aria-hidden']).toBe(true);
  });

  test('leaving the screen while the scene is animating does not throw', async () => {
    const view = await renderWithProviders(<Harness initial="loved" />);
    await expect(view.unmount()).resolves.not.toThrow();
  });
});

describe('motion personality', () => {
  test('every emotion has its own resting motion and the set is varied', () => {
    for (const mood of moods) expect(mood.idle).toBeTruthy();
    expect(new Set(moods.map((mood) => mood.idle)).size).toBeGreaterThanOrEqual(6);
    expect(moods.find((m) => m.key === 'loved')!.idle).toBe('heartbeat');
    expect(moods.find((m) => m.key === 'thrilled')!.idle).toBe('bounce');
    expect(moods.find((m) => m.key === 'calm')!.idle).toBe('breathe');
  });

  test('only calm and overwhelmed offer a breathing cue, in plain non-clinical words', () => {
    const withHint = moods.filter((m) => m.breathingHint).map((m) => m.key);
    expect(withHint.sort()).toEqual(['calm', 'overwhelmed']);
    for (const mood of moods) {
      if (mood.breathingHint)
        expect(mood.breathingHint).not.toMatch(/treat|cure|therapy|anxiety|disorder|diagnos/i);
    }
  });

  test('calm: Pebble breathes and the cue is shown', async () => {
    await renderWithProviders(<Harness />);
    expect(screen.queryByTestId('pebble-breathing', hidden)).toBeNull();
    await fireEvent.press(radio('Calm'));
    expect(screen.getByTestId('pebble-breathing', hidden)).toBeOnTheScreen();
    expect(screen.getByText('Breathe in as Pebble grows, out as it settles.')).toBeOnTheScreen();
  });

  test('overwhelmed: the slow breath is offered, never a task', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Overwhelmed'));
    expect(screen.getByText(/One slow breath with Pebble/)).toBeOnTheScreen();
    expect(screen.getByTestId('pebble-breathing', hidden)).toBeOnTheScreen();
  });

  test('other moods do not breathe', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Happy'));
    expect(screen.queryByTestId('pebble-breathing', hidden)).toBeNull();
  });

  test('choosing a face releases a one-time burst; with reduced motion there is none', async () => {
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Loved'));
    expect(screen.getByTestId('mood-burst', hidden)).toBeOnTheScreen();
  });

  test('reduced motion: no burst and no breathing, but the cue text is still there', async () => {
    mockReduceMotion = true;
    await renderWithProviders(<Harness />);
    await fireEvent.press(radio('Calm'));
    expect(screen.queryByTestId('mood-burst', hidden)).toBeNull();
    expect(screen.getByText('Breathe in as Pebble grows, out as it settles.')).toBeOnTheScreen();
  });
});

describe('the emotions themselves', () => {
  /** The database maps emotions to a 1 to 5 mood with this same table. */
  const expected: Record<MoodKey, number> = {
    loved: 5,
    thrilled: 5,
    happy: 4,
    calm: 4,
    okay: 3,
    down: 2,
    frustrated: 2,
    overwhelmed: 1,
  };

  test('each emotion maps to the same 1 to 5 mood as the database', () => {
    expect(moods.map((m) => m.key).sort()).toEqual(Object.keys(expected).sort());
    for (const mood of moods) expect(mood.valence).toBe(expected[mood.key]);
  });

  test('the faces are the ones requested', () => {
    expect(moods.map((m) => m.emoji)).toEqual(['🥰', '😍', '😊', '😌', '😐', '😔', '😫', '😡']);
  });

  test('every emotion has three messages that are warm, never pressuring', () => {
    for (const mood of moods) {
      expect(mood.messages).toHaveLength(3);
      expect(new Set(mood.messages).size).toBe(3);
      for (const message of mood.messages) {
        expect(message).not.toMatch(
          /\bshould\b|\bmust\b|failed|failure|lazy|cheer up|get over|snap out|pathetic/i,
        );
        expect(message.length).toBeLessThan(120);
      }
    }
  });

  test('low moods are met with comfort, not with a task', () => {
    for (const key of ['down', 'overwhelmed', 'frustrated'] as const) {
      const mood = moods.find((m) => m.key === key)!;
      for (const message of mood.messages) {
        expect(message).not.toMatch(/goal|streak|habit|productive|achieve/i);
      }
    }
  });

  test('every emotion has a soft backdrop and an accent in both themes', () => {
    for (const mood of moods) {
      for (const scheme of ['light', 'dark'] as const) {
        expect(mood.gradient[scheme]).toHaveLength(2);
        expect(mood.gradient[scheme][0]).toMatch(/^#[0-9A-F]{6}$/i);
        expect(mood.accent[scheme]).toMatch(/^#[0-9A-F]{6}$/i);
      }
    }
  });
});
