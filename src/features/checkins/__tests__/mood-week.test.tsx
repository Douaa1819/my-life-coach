import { screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/render';

import { MoodWeek } from '../components/mood-week';

let mockWeek: { data: unknown[] | undefined };

jest.mock('../use-checkins', () => ({ useWeekCheckins: () => mockWeek }));

const entry = (localDate: string, emotion: string | null, mood: number | null) => ({
  id: localDate,
  localDate,
  mood,
  emotion,
  energy: null,
  stress: null,
  sleepQuality: null,
  effortVsResults: null,
  note: null,
});

beforeEach(() => {
  mockWeek = { data: [] };
});

describe('MoodWeek', () => {
  test('shows nothing at all until there is a real check-in: no empty chart, no nagging', async () => {
    await renderWithProviders(<MoodWeek localDate="2026-11-28" />);
    expect(screen.queryByTestId('mood-week')).toBeNull();
    expect(screen.queryByText('Your week')).toBeNull();
  });

  test('while loading or failing it also shows nothing', async () => {
    mockWeek = { data: undefined };
    await renderWithProviders(<MoodWeek localDate="2026-11-28" />);
    expect(screen.queryByTestId('mood-week')).toBeNull();
  });

  test('shows seven days with only the faces that were really picked', async () => {
    mockWeek = { data: [entry('2026-11-26', 'happy', 4), entry('2026-11-28', 'calm', 4)] };
    await renderWithProviders(<MoodWeek localDate="2026-11-28" />);
    expect(screen.getByText('Your week')).toBeOnTheScreen();
    expect(screen.getAllByTestId('mood-week-day')).toHaveLength(7);
    expect(screen.getByText('😊')).toBeOnTheScreen();
    expect(screen.getByText('😌')).toBeOnTheScreen();
    expect(screen.queryByText('😍')).toBeNull();
  });

  test('every day is described for screen readers, including the days with no check-in', async () => {
    mockWeek = { data: [entry('2026-11-26', 'down', 2)] };
    await renderWithProviders(<MoodWeek localDate="2026-11-28" />);
    expect(screen.getByLabelText('Your week')).toBeOnTheScreen();
    expect(screen.getByLabelText('Thursday: Down')).toBeOnTheScreen();
    expect(screen.getByLabelText('Friday: no check-in')).toBeOnTheScreen();
    expect(screen.getByLabelText('Saturday: no check-in')).toBeOnTheScreen();
  });

  test('a mood saved before faces existed shows as a score, never as a made-up face', async () => {
    mockWeek = { data: [entry('2026-11-27', null, 4)] };
    await renderWithProviders(<MoodWeek localDate="2026-11-28" />);
    expect(screen.getByLabelText('Friday: mood 4 out of 5')).toBeOnTheScreen();
    for (const face of ['😍', '😊', '😌', '😐', '😔', '😫', '😡', '🥰']) {
      expect(screen.queryByText(face)).toBeNull();
    }
  });

  test('labels use the weekday of each real date', async () => {
    mockWeek = { data: [entry('2026-11-22', 'okay', 3)] };
    await renderWithProviders(<MoodWeek localDate="2026-11-28" />);
    expect(screen.getByLabelText('Sunday: Okay')).toBeOnTheScreen();
  });
});
