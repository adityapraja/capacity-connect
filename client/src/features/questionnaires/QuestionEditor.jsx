import { useState, useEffect } from 'react';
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
  Label,
} from '../../components/index.js';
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
  marks: z.number().int().min(0).default(1),
  negativeMarks: z.number().int().min(0).default(0),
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

export function QuestionEditor({ question, onSave, onCancel, isEditing = false, index }) {
  const [localQuestion, setLocalQuestion] = useState(QUESTION_DEFAULTS);
  const [showValidation, setShowValidation] = useState(false);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(questionSchema),
    defaultValues: localQuestion,
    mode: 'onChange',
  });

  const options = watch('options');
  const correctOptionIds = watch('correctOptionIds');

  useEffect(() => {
    if (question) {
      const q = { ...question };
      if (typeof q.correctOptionIds === 'string') {
        q.correctOptionIds = q.correctOptionIds.split('|');
      }
      setLocalQuestion(q);
      setValue('text', q.text || '');
      setValue('options', q.options || QUESTION_DEFAULTS.options);
      setValue('correctOptionIds', q.correctOptionIds || ['a']);
      setValue('marks', q.marks || 1);
      setValue('negativeMarks', q.negativeMarks || 0);
      setValue('explanation', q.explanation || '');
    }
  }, [question, setValue]);

  const addOption = () => {
    const currentOptions = watch('options');
    if (currentOptions.length < 6) {
      const nextId = String.fromCharCode(97 + currentOptions.length);
      setValue('options', [...currentOptions, { id: nextId, text: '' }]);
    }
  };

  const removeOption = index => {
    const currentOptions = watch('options');
    if (currentOptions.length > 2) {
      const newOptions = currentOptions.filter((_, i) => i !== index);
      const reindexed = newOptions.map((opt, i) => ({ ...opt, id: String.fromCharCode(97 + i) }));
      setValue('options', reindexed);
      setValue(
        'correctOptionIds',
        correctOptionIds
          .filter(id => currentOptions.some((o, i) => i !== index && o.id === id))
          .map((id, i) => String.fromCharCode(97 + i))
      );
    }
  };

  const onSubmit = data => {
    setShowValidation(true);
    if (errors.text || errors.options) return;

    const payload = {
      ...data,
      correctOptionIds: data.correctOptionIds.join('|'),
      order: isEditing ? undefined : index + 1,
    };
    onSave(payload);
    setShowValidation(false);
  };

  return (
    <Modal
      isOpen
      title={isEditing ? `Edit Question ${index + 1}` : 'Add Question'}
      onClose={onCancel}
      size="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Question Text</CardTitle>
          </CardHeader>
          <CardContent>
            <Controller
              name="text"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  as="textarea"
                  rows={3}
                  placeholder="Enter question text..."
                  error={showValidation && errors.text?.message}
                  aria-invalid={showValidation && !!errors.text}
                />
              )}
            />
            {showValidation && errors.text && (
              <p className="mt-1 text-sm text-danger" role="alert">
                {errors.text.message}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Options</CardTitle>
            <Badge variant="secondary">{options.length}/6</Badge>
          </CardHeader>
          <CardContent>
            <div className="space-y-3" role="list" aria-label="Question options">
              {options.map((option, idx) => (
                <div key={option.id} className="flex items-center gap-2" role="listitem">
                  <span className="w-6 h-6 flex items-center justify-center rounded border border-border bg-surface-subtle font-medium text-sm">
                    {option.id.toUpperCase()}
                  </span>
                  <Controller
                    name={`options.${idx}.text`}
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        placeholder={`Option ${option.id.toUpperCase()}`}
                        className="flex-1"
                        error={showValidation && errors.options?.[idx]?.text?.message}
                      />
                    )}
                  />
                  <label className="flex items-center gap-1.5 cursor-pointer">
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
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                    />
                    <span className="text-sm">Correct</span>
                  </label>
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeOption(idx)}
                      disabled={options.length <= 2}
                      className="p-1 text-muted-foreground hover:text-danger transition-colors"
                      aria-label="Remove option"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              {showValidation && errors.options && (
                <p className="text-sm text-danger" role="alert">
                  {errors.options.message}
                </p>
              )}
              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={addOption}
                  disabled={options.length >= 6}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Add Option
                </Button>
                {showValidation && errors.correctOptionIds && (
                  <p className="text-sm text-danger" role="alert">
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
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="marks">Marks</Label>
              <Controller
                name="marks"
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    type="number"
                    min={0}
                    className="mt-1"
                    error={showValidation && errors.marks?.message}
                  />
                )}
              />
            </div>
            <div>
              <Label htmlFor="negativeMarks">Negative Marks</Label>
              <Controller
                name="negativeMarks"
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    type="number"
                    min={0}
                    className="mt-1"
                    error={showValidation && errors.negativeMarks?.message}
                  />
                )}
              />
            </div>
            <div className="md:col-span-3">
              <Label htmlFor="explanation">
                Explanation (shown based on questionnaire settings)
              </Label>
              <Controller
                name="explanation"
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    as="textarea"
                    rows={2}
                    placeholder="Why is this answer correct?"
                    className="mt-1"
                    error={showValidation && errors.explanation?.message}
                  />
                )}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <Button type="button" variant="outline" onClick={onCancel}>
            <X className="h-4 w-4 mr-1" />
            Cancel
          </Button>
          <Button type="submit" disabled={isEditing ? false : false}>
            <Save className="h-4 w-4 mr-1" />
            {isEditing ? 'Save Changes' : 'Add Question'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default QuestionEditor;
