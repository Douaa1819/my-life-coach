import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/render';

import { CoachScreen } from '../screens/coach-screen';
import { CoachError, DEFAULT_COACH_SETTINGS } from '../coach.schema';

const mockSend = jest.fn();
const mockDecide = jest.fn();
const mockSaveSettings = jest.fn();
const mockDelete = jest.fn();

let mockConversation: { data: unknown; isPending: boolean; isError: boolean };
let mockSuggestions: { data: unknown[] };
let mockSettings: { data: unknown };
let mockSendState: { isPending: boolean; isError: boolean; error: unknown };

jest.mock('../use-coach', () => ({
  useCoachConversation: () => ({ ...mockConversation, isRefetching: false, refetch: jest.fn() }),
  useProposedSuggestions: () => mockSuggestions,
  useCoachSettings: () => mockSettings,
  useSaveCoachSettings: () => ({ mutate: mockSaveSettings, isError: false }),
  useSendCoachMessage: () => ({ mutate: mockSend, ...mockSendState }),
  useDecideSuggestion: () => ({ mutate: mockDecide, isPending: false, isError: false }),
  useDeleteConversations: () => ({ mutate: mockDelete, isPending: false }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockConversation = {
    data: { conversationId: null, messages: [] },
    isPending: false,
    isError: false,
  };
  mockSuggestions = { data: [] };
  mockSettings = { data: DEFAULT_COACH_SETTINGS };
  mockSendState = { isPending: false, isError: false, error: null };
});

const message = (role: 'user' | 'assistant', content: string, id = content) => ({
  id,
  conversationId: 'c1',
  role,
  content,
  safetyFlag: null,
  createdAt: '2026-11-28T10:00:00.000Z',
});

describe('CoachScreen', () => {
  test('starts with a warm welcome, starter ideas and a clear AI disclaimer', async () => {
    await renderWithProviders(<CoachScreen />);
    expect(screen.getByText("Hi, I'm Pebble.")).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'I am feeling unmotivated today' }),
    ).toBeOnTheScreen();
    expect(screen.getByText(/not a therapist or a doctor/)).toBeOnTheScreen();
  });

  test('by default the coach sees nothing, and the screen says so', async () => {
    await renderWithProviders(<CoachScreen />);
    expect(
      screen.getByText("Your coach can't see your goals, routines or check-ins."),
    ).toBeOnTheScreen();
  });

  test('the sharing switches are off and each one explains itself', async () => {
    await renderWithProviders(<CoachScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByText('Averages from the last week. Never your notes.')).toBeOnTheScreen();
    expect(
      screen.getByText('Nothing is shared unless you switch it on. You can change this any time.'),
    ).toBeOnTheScreen();
    await fireEvent(screen.getByRole('switch', { name: 'Routines' }), 'valueChange', true);
    expect(mockSaveSettings).toHaveBeenCalledWith({ ...DEFAULT_COACH_SETTINGS, shareHabits: true });
  });

  test('when something is shared the summary names exactly what', async () => {
    mockSettings = { data: { ...DEFAULT_COACH_SETTINGS, shareGoals: true, shareCheckins: true } };
    await renderWithProviders(<CoachScreen />);
    expect(
      screen.getByText("Your coach can see: goals and today's steps, check-in averages."),
    ).toBeOnTheScreen();
  });

  test('conversations can be deleted, after a plain confirmation', async () => {
    await renderWithProviders(<CoachScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete my conversations' }));
    expect(screen.getByText(/can't be undone/)).toBeOnTheScreen();
    expect(mockDelete).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete everything' }));
    expect(mockDelete).toHaveBeenCalled();
  });

  test('tapping a starter sends it as a message', async () => {
    await renderWithProviders(<CoachScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Help me plan a small step' }));
    expect(mockSend).toHaveBeenCalledWith(
      { message: 'Help me plan a small step', conversationId: null },
      expect.any(Object),
    );
  });

  test('typing and sending uses the current conversation', async () => {
    mockConversation = {
      data: { conversationId: 'c1', messages: [message('assistant', 'How can I help?')] },
      isPending: false,
      isError: false,
    };
    await renderWithProviders(<CoachScreen />);
    expect(screen.getByLabelText('Coach: How can I help?')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Message your coach'), '  Hello  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(mockSend).toHaveBeenCalledWith(
      { message: 'Hello', conversationId: 'c1' },
      expect.any(Object),
    );
  });

  test('an empty message cannot be sent', async () => {
    await renderWithProviders(<CoachScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(mockSend).not.toHaveBeenCalled();
  });

  test("shows the whole conversation, yours and the coach's", async () => {
    mockConversation = {
      data: {
        conversationId: 'c1',
        messages: [message('user', 'I feel stuck'), message('assistant', 'That sounds hard.')],
      },
      isPending: false,
      isError: false,
    };
    await renderWithProviders(<CoachScreen />);
    expect(screen.getByLabelText('You: I feel stuck')).toBeOnTheScreen();
    expect(screen.getByLabelText('Coach: That sounds hard.')).toBeOnTheScreen();
    expect(screen.queryByText("Hi, I'm Pebble.")).toBeNull();
  });

  test('suggestions are ideas: add to today or not now, nothing happens by itself', async () => {
    mockSuggestions = {
      data: [
        {
          id: 's1',
          title: 'Walk for ten minutes',
          durationMinutes: 10,
          effort: 1,
          status: 'proposed',
        },
      ],
    };
    await renderWithProviders(<CoachScreen />);
    expect(screen.getByText('Ideas for today')).toBeOnTheScreen();
    expect(screen.getByText('10 min · Easy')).toBeOnTheScreen();
    expect(mockDecide).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to today' }));
    expect(mockDecide).toHaveBeenCalledWith({ id: 's1', accept: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(mockDecide).toHaveBeenCalledWith({ id: 's1', accept: false });
  });

  test('a failed send is explained kindly and never shows technical text', async () => {
    mockSendState = { isPending: false, isError: true, error: new CoachError('rate_limited') };
    await renderWithProviders(<CoachScreen />);
    expect(
      screen.getByText("Let's slow down for a moment. Please try again in a minute."),
    ).toBeOnTheScreen();
  });

  test('a conversation that cannot load is calm', async () => {
    mockConversation = { data: undefined, isPending: false, isError: true };
    await renderWithProviders(<CoachScreen />);
    expect(screen.getByText(/Your messages are safe/)).toBeOnTheScreen();
  });

  test('a failing send puts the words back in the box so nothing is lost', async () => {
    mockSend.mockImplementation((_input: unknown, options: { onError: () => void }) =>
      options.onError(),
    );
    await renderWithProviders(<CoachScreen />);
    await fireEvent.changeText(screen.getByLabelText('Message your coach'), 'Please help');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Message your coach').props.value).toBe('Please help'),
    );
  });
});
