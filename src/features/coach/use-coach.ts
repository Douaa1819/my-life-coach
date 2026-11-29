import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSessionUser } from '@/features/auth/auth-provider';
import { tasksQueryKeys } from '@/features/tasks/use-tasks';

import {
  acceptSuggestion,
  deleteAllConversations,
  dismissSuggestion,
  getCoachSettings,
  getLatestConversation,
  listProposedSuggestions,
  saveCoachSettings,
  sendCoachMessage,
} from './coach.api';
import { type CoachSettings } from './coach.schema';

export const coachQueryKeys = {
  all: (userId: string) => ['coach', userId] as const,
  conversation: (userId: string) => ['coach', userId, 'conversation'] as const,
  suggestions: (userId: string) => ['coach', userId, 'suggestions'] as const,
  settings: (userId: string) => ['coach', userId, 'settings'] as const,
};

export function useCoachConversation() {
  const user = useSessionUser();
  return useQuery({
    queryKey: coachQueryKeys.conversation(user?.id ?? 'signed-out'),
    queryFn: user ? getLatestConversation : skipToken,
  });
}

export function useProposedSuggestions() {
  const user = useSessionUser();
  return useQuery({
    queryKey: coachQueryKeys.suggestions(user?.id ?? 'signed-out'),
    queryFn: user ? listProposedSuggestions : skipToken,
  });
}

export function useCoachSettings() {
  const user = useSessionUser();
  return useQuery({
    queryKey: coachQueryKeys.settings(user?.id ?? 'signed-out'),
    queryFn: user ? getCoachSettings : skipToken,
  });
}

export function useSaveCoachSettings() {
  const user = useSessionUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: CoachSettings) => {
      if (!user) throw new Error('Not signed in');
      return saveCoachSettings(settings);
    },
    onSuccess: (saved) => {
      if (!user) return;
      queryClient.setQueryData(coachQueryKeys.settings(user.id), saved);
    },
  });
}

export function useSendCoachMessage() {
  const user = useSessionUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { message: string; conversationId: string | null }) => {
      if (!user) throw new Error('Not signed in');
      return sendCoachMessage(input);
    },
    onSettled: () => {
      if (!user) return;
      void queryClient.invalidateQueries({ queryKey: coachQueryKeys.all(user.id) });
    },
  });
}

export function useDecideSuggestion() {
  const user = useSessionUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => {
      if (!user) throw new Error('Not signed in');
      return accept ? acceptSuggestion(id) : dismissSuggestion(id);
    },
    onSettled: () => {
      if (!user) return;
      void queryClient.invalidateQueries({ queryKey: coachQueryKeys.suggestions(user.id) });
      // An accepted suggestion becomes a step on Today.
      void queryClient.invalidateQueries({ queryKey: tasksQueryKeys.allDays(user.id) });
    },
  });
}

export function useDeleteConversations() {
  const user = useSessionUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!user) throw new Error('Not signed in');
      return deleteAllConversations();
    },
    onSuccess: () => {
      if (!user) return;
      void queryClient.invalidateQueries({ queryKey: coachQueryKeys.all(user.id) });
    },
  });
}
