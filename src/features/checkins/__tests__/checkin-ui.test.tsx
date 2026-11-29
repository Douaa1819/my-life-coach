import { fireEvent, screen, within } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/render';

import { CheckinCard } from '../components/checkin-card';
import { WeeklyReviewCard } from '../components/weekly-review-card';

const mockSave = jest.fn();
const mockRemove = jest.fn();
const mockDecide = jest.fn();

let mockToday: { data: unknown; isPending: boolean; isError: boolean };
let mockWeekly: { data: unknown };
let mockWeek: { data: unknown[] | undefined };

jest.mock('../use-checkins', () => ({
  useTodayCheckin: () => mockToday,
  useSaveCheckin: () => ({ mutate: mockSave, isPending: false, isError: false, reset: jest.fn() }),
  useDeleteCheckin: () => ({ mutate: mockRemove }),
  useWeeklyReview: () => mockWeekly,
  useWeekCheckins: () => mockWeek,
  useDecideAdjustment: () => ({ mutate: mockDecide, isPending: false, isError: false }),
}));

const saved = {
  id: 'c1',
  localDate: '2026-11-28',
  mood: 4,
  emotion: null,
  energy: 2,
  stress: null,
  sleepQuality: null,
  effortVsResults: null,
  note: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockToday = { data: null, isPending: false, isError: false };
  mockWeekly = { data: undefined };
  mockWeek = { data: [] };
});

describe('CheckinCard', () => {
  test('is a quiet, optional invitation; skipping it removes it', async () => {
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    expect(screen.getByText('How are you today?')).toBeOnTheScreen();
    expect(screen.getByText(/Totally optional/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Not today' }));
    expect(screen.queryByText('How are you today?')).toBeNull();
  });

  test('every question can be skipped; picking a face sends the emotion and the derived mood', async () => {
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Check in' }));
    expect(
      screen.getByText('Only for you. Answer what you like and skip the rest.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Happy' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save check-in' }));
    expect(mockSave).toHaveBeenCalledWith(
      {
        mood: 4,
        emotion: 'happy',
        energy: 0,
        stress: 0,
        sleepQuality: 0,
        effortVsResults: 0,
        note: '',
      },
      expect.any(Object),
    );
  });

  test('the other four questions are unchanged and still optional', async () => {
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Check in' }));
    for (const label of [
      'How is your energy?',
      'How stressed do you feel?',
      'How did you sleep?',
      'Is your effort paying off?',
    ]) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }
    await fireEvent.press(
      within(screen.getByLabelText('How is your energy?')).getByRole('radio', { name: 'Low' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save check-in' }));
    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({ mood: 0, emotion: null, energy: 2 }),
      expect.any(Object),
    );
  });

  test('changing a saved check-in opens it with the saved emotion chosen', async () => {
    mockToday = { data: { ...saved, mood: 2, emotion: 'down' }, isPending: false, isError: false };
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    expect(screen.getByText('😔 Down')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByRole('radio', { name: 'Down' }).props.accessibilityState.checked).toBe(true);
  });

  test('a mood saved before faces existed keeps its score unless a face is picked', async () => {
    mockToday = { data: { ...saved, mood: 4, emotion: null }, isPending: false, isError: false };
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByText(/Earlier today you rated your mood 4 out of 5/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Save check-in' }));
    expect(mockSave).toHaveBeenCalledWith(
      expect.objectContaining({ mood: 4, emotion: null }),
      expect.any(Object),
    );
  });

  test('saving nothing is not allowed, and says so kindly', async () => {
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Check in' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save check-in' }));
    expect(screen.getByText('Answer one question, or skip today.')).toBeOnTheScreen();
    expect(mockSave).not.toHaveBeenCalled();
  });

  test('after checking in it thanks the person and offers to change or delete', async () => {
    mockToday = { data: saved, isPending: false, isError: false };
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    expect(screen.getByText('Thanks for checking in.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(mockRemove).toHaveBeenCalledWith('c1');
  });

  test('the week strip appears under the card only when there are real check-ins', async () => {
    mockWeek = {
      data: [{ ...saved, id: 'w1', localDate: '2026-11-27', mood: 4, emotion: 'happy' }],
    };
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    expect(screen.getByText('Your week')).toBeOnTheScreen();
    expect(screen.getByText('😊')).toBeOnTheScreen();
  });

  test('without any saved check-in there is no week strip', async () => {
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    expect(screen.queryByText('Your week')).toBeNull();
  });

  test('a load problem hides the card instead of showing an error', async () => {
    mockToday = { data: undefined, isPending: false, isError: true };
    await renderWithProviders(<CheckinCard localDate="2026-11-28" />);
    expect(screen.queryByText('How are you today?')).toBeNull();
  });
});

describe('WeeklyReviewCard', () => {
  const review = { id: 'r1', planned: 10, completed: 5 };
  const adjustment = {
    id: 'a1',
    kind: 'reduce_15',
    percentChange: -15,
    reason: 'This week asked a lot of you. Planning about 15% less next week might feel lighter.',
    status: 'proposed',
  };

  test('shows last week in plain words with a suggestion to take or leave', async () => {
    mockWeekly = { data: { review, adjustment } };
    await renderWithProviders(<WeeklyReviewCard />);
    expect(screen.getByText('5 of 10 steps done.')).toBeOnTheScreen();
    expect(screen.getByText(/Planning about 15% less/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'No thanks' }));
    expect(mockDecide).toHaveBeenCalledWith({ id: 'a1', accept: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Sounds good' }));
    expect(mockDecide).toHaveBeenCalledWith({ id: 'a1', accept: true });
  });

  test('stays away when there is nothing to suggest or it was already answered', async () => {
    mockWeekly = { data: { review, adjustment: null } };
    const { unmount } = await renderWithProviders(<WeeklyReviewCard />);
    expect(screen.queryByText('Looking back at last week')).toBeNull();
    await unmount();

    mockWeekly = { data: { review, adjustment: { ...adjustment, status: 'declined' } } };
    await renderWithProviders(<WeeklyReviewCard />);
    expect(screen.queryByText('Looking back at last week')).toBeNull();
  });
});
