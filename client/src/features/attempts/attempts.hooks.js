'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components';
import { attemptsApi } from './attempts.api';
import { useAttemptTimer } from './useAttemptTimer';

const useStartAttempt = questionnaireId => {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: () => attemptsApi.start(questionnaireId),
    onSuccess: _response => {
      toast.success('Started', 'Assessment started successfully');
      queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    },
    onError: err => {
      toast.error('Failed', err.response?.data?.error?.message || 'Could not start attempt');
    },
  });
};

const useAutosave = attemptId => {
  const toast = useToast();

  return useMutation({
    mutationFn: answers => attemptsApi.autosave(attemptId, answers),
    onError: err => {
      toast.error(
        'Autosave failed',
        err.response?.data?.error?.message || 'Could not save answers'
      );
    },
  });
};

const useSubmitAttempt = attemptId => {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: () => attemptsApi.submit(attemptId),
    onSuccess: response => {
      const payload = response?.data?.data ?? response?.data ?? {};
      const attempt = payload.attempt ?? payload;
      const passed = attempt?.passed;
      const percentage = attempt?.percentage;
      const scoreText =
        typeof percentage === 'number' ? `Score: ${percentage.toFixed(1)}%` : 'Attempt recorded.';
      toast.success(passed ? 'Passed!' : 'Submitted', scoreText);
    },
    onError: err => {
      toast.error('Failed', err.response?.data?.error?.message || 'Could not submit attempt');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['my-attempts'] });
    },
  });
};

const useAttempt = (attemptId, enabled = true) => {
  return useQuery({
    queryKey: ['attempt', attemptId],
    queryFn: () => attemptsApi.get(attemptId),
    enabled: enabled && !!attemptId,
    staleTime: 0,
    gcTime: 0,
  });
};

const useMyAttempts = (params = {}) => {
  return useQuery({
    queryKey: ['my-attempts', params],
    queryFn: () => attemptsApi.listMy(params),
  });
};

const useQuestionnaireAttempts = (questionnaireId, params = {}) => {
  return useQuery({
    queryKey: ['questionnaire-attempts', questionnaireId, params],
    queryFn: () => attemptsApi.listQuestionnaireAttempts(questionnaireId, params),
    enabled: !!questionnaireId,
  });
};

export {
  useStartAttempt,
  useAutosave,
  useSubmitAttempt,
  useAttempt,
  useAttemptTimer,
  useMyAttempts,
  useQuestionnaireAttempts,
};
