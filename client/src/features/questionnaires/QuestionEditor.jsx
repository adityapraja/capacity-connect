'use client';

import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Button,
  Input,
  Badge,
  Modal,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components';
import { Plus, Trash2, Save, X } from 'lucide-react';

const optionSchema = z.object({
  id: z
    .string()
    .length(1)
    .regex(/^[a-f]$/),
  text: z.string().min(1, 'Option text is required').max(500),
});

const questionSchema = z.object({
  text: z.string().min(1, 'Question text is required').max(5000),
  options: z
    .array(optionSchema)
    .min(2, 'At least 2 options required')
    .max(6, 'Maximum 6 options allowed'),
  correctOptionIds: z
    .array(
      z
        .string()
        .length(1)
        .regex(/^[a-f]$/)
    )
    .min(1, 'At least one correct option required'),
  marks: z.coerce.number().min(0).default(1),
  negativeMarks: z.coerce.number().min(0).default(0),
  explanation: z.string().max(5000).optional(),
});

const QUESTION_DEFAULTS = {
  text: '',
  options: [
    { id: 'a', text: '' },
    { id: 'b', text: '' },
    { id: 'c', text: '' },
    { id: 'd', text: '' },
  ],
  correctOptionIds: ['a'],
  marks: 1,
  negativeMarks: 0,
  explanation: '',
};

export function QuestionEditor({ question, onSave, onCancel, isEditing = false, index = 0 }) {
  const {
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(questionSchema),
    defaultValues: QUESTION_DEFAULTS,
    mode: 'onSubmit',
  });

  const options = watch('options');
  const correctOptionIds = watch('correctOptionIds');

  useEffect(() => {
    if (question) {
      const parsedCorrect =
        typeof question.correctOptionIds === 'string'
          ? question.correctOptionIds.split('|').filter(Boolean)
          : question.correctOptionIds || ['a'];
      reset({
        text: question.text || '',
        options: question.options?.length ? question.options : QUESTION_DEFAULTS.options,
        correctOptionIds: parsedCorrect,
        marks: question.marks ?? 1,
        negativeMarks: question.negativeMarks ?? 0,
        explanation: question.explanation || '',
      });
    } else {
      reset(QUESTION_DEFAULTS);
    }
  }, [question, reset]);

  const addOption = () => {
    if (options.length < 6) {
      const nextId = String.fromCharCode(97 + options.length);
      setValue('options', [...options, { id: nextId, text: '' }]);
    }
  };

  const removeOption = idxToRemove => {
    if (options.length <= 2) return;
    const removedId = options[idxToRemove].id;
    const remaining = options.filter((_, i) => i !== idxToRemove);
    const idMap = new Map();
    const reindexed = remaining.map((opt, i) => {
      const newId = String.fromCharCode(97 + i);
      idMap.set(opt.id, newId);
      return { ...opt, id: newId };
    });
    const nextCorrect = correctOptionIds
      .filter(id => id !== removedId)
      .map(id => idMap.get(id))
      .filter(Boolean);

    setValue('options', reindexed);
    setValue('correctOptionIds', nextCorrect.length ? nextCorrect : [reindexed[0].id], {
      shouldValidate: true,
    });
  };

  const onSubmit = data => {
    onSave({
      ...data,
      order: isEditing ? question?.order : index + 1,
    });
  };

  return (
    <Modal
      isOpen
      title={isEditing ? `Edit Question ${index + 1}` : 'Add Question'}
      onClose={onCancel}
      size="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>Question Text</CardTitle>
          </CardHeader>
          <CardContent>
            <Controller
              name="text"
              control={control}
              render={({ field }) => (
                <div>
                  <label htmlFor="question-text" className="sr-only">
                    Question text
                  </label>
                  <textarea
                    {...field}
                    id="question-text"
                    rows={3}
                    placeholder="Enter question text..."
                    aria-invalid={Boolean(errors.text)}
                    className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </div>
              )}
            />
            {errors.text && (
              <p className="mt-1 text-xs font-medium text-danger-700" role="alert">
                {errors.text.message}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Options</CardTitle>
            <Badge variant="neutral">{options.length}/6</Badge>
          </CardHeader>
          <CardContent>
            <div className="space-y-3" role="list" aria-label="Question options">
              {options.map((option, idx) => (
                <div key={option.id} className="flex flex-wrap items-center gap-2" role="listitem">
                  <span className="w-7 h-7 flex items-center justify-center rounded-control border border-surface-border bg-surface-subtle font-medium text-xs uppercase">
                    {option.id}
                  </span>
                  <Controller
                    name={`options.${idx}.text`}
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        aria-label={`Option ${option.id.toUpperCase()} text`}
                        placeholder={`Option ${option.id.toUpperCase()}`}
                        containerClassName="flex-1 min-w-[160px]"
                        error={errors.options?.[idx]?.text?.message}
                      />
                    )}
                  />
                  <label className="flex items-center gap-1.5 cursor-pointer min-h-[40px] px-2">
                    <input
                      type="checkbox"
                      checked={correctOptionIds.includes(option.id)}
                      onChange={e => {
                        if (e.target.checked) {
                          setValue('correctOptionIds', [...correctOptionIds, option.id], {
                            shouldValidate: true,
                          });
                        } else {
                          setValue(
                            'correctOptionIds',
                            correctOptionIds.filter(id => id !== option.id),
                            { shouldValidate: true }
                          );
                        }
                      }}
                      className="h-4 w-4 rounded border-surface-border text-primary-700 focus:ring-primary-600"
                    />
                    <span className="text-xs font-medium text-ink">Correct</span>
                  </label>
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeOption(idx)}
                      className="p-2 text-ink-muted hover:text-danger-700 transition-colors"
                      aria-label={`Remove option ${option.id.toUpperCase()}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              {errors.options?.message && (
                <p className="text-xs font-medium text-danger-700" role="alert">
                  {errors.options.message}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={addOption}
                  disabled={options.length >= 6}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Add Option
                </Button>
                {errors.correctOptionIds && (
                  <p className="text-xs font-medium text-danger-700" role="alert">
                    {errors.correctOptionIds.message}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Scoring</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Controller
              name="marks"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="Marks"
                  type="number"
                  min={0}
                  error={errors.marks?.message}
                />
              )}
            />
            <Controller
              name="negativeMarks"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="Negative Marks"
                  type="number"
                  min={0}
                  error={errors.negativeMarks?.message}
                />
              )}
            />
            <div className="sm:col-span-2">
              <label
                htmlFor="question-explanation"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Explanation (optional)
              </label>
              <Controller
                name="explanation"
                control={control}
                render={({ field }) => (
                  <textarea
                    {...field}
                    id="question-explanation"
                    rows={2}
                    placeholder="Why is this answer correct?"
                    className="block w-full rounded-control border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                )}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-surface-border">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            leftIcon={<X className="h-4 w-4" />}
            className="w-full sm:w-auto min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting}
            leftIcon={<Save className="h-4 w-4" />}
            className="w-full sm:w-auto min-h-[44px]"
          >
            {isEditing ? 'Save Changes' : 'Add Question'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default QuestionEditor;
