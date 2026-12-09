'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FileUpload,
  Input,
  Select,
  SkeletonCard,
  useToast,
} from '@/components';
import { selectAuth } from '@/store/authSlice';
import { applyServerValidationErrors, useZodForm } from '@/utils/form';
import { profileApi } from './api';
import {
  certificateSchema,
  experienceSchema,
  overviewSchema,
  qualificationSchema,
  skillSchema,
} from './schemas';

const SKILL_LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

export function ProfileBuilderPage() {
  const { user } = useSelector(selectAuth);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [avatarFiles, setAvatarFiles] = useState([]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => profileApi.getMe(),
  });

  const profile = data?.data;
  const completeness = profile?.completeness ?? 0;

  const invalidateProfile = () => {
    queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
  };

  const overviewForm = useZodForm(overviewSchema);
  useEffect(() => {
    if (profile) {
      overviewForm.reset({
        headline: profile.headline || '',
        bio: profile.bio || '',
        location: profile.location || '',
        interestsText: Array.isArray(profile.interests) ? profile.interests.join(', ') : '',
      });
    }
  }, [profile, overviewForm]);

  const qualForm = useZodForm(qualificationSchema);
  const expForm = useZodForm(experienceSchema);
  const skillForm = useZodForm(skillSchema, { defaultValues: { level: 'beginner' } });
  const certForm = useZodForm(certificateSchema);

  const saveOverviewMutation = useMutation({
    mutationFn: values =>
      profileApi.replaceMe({
        headline: values.headline,
        bio: values.bio,
        location: values.location,
        interests: (values.interestsText || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      toast.success('Profile saved', 'Your profile overview was updated.');
      invalidateProfile();
    },
    onError: err => {
      toast.error('Save failed', applyServerValidationErrors(err, overviewForm.setError));
    },
  });

  const avatarMutation = useMutation({
    mutationFn: file => profileApi.uploadAvatar(file),
    onSuccess: () => {
      setAvatarFiles([]);
      toast.success('Avatar updated');
      invalidateProfile();
    },
    onError: err => {
      toast.error('Upload failed', err?.response?.data?.error?.message || 'Try a valid image.');
    },
  });

  const addItemMutation = useMutation({
    mutationFn: ({ section, payload }) => profileApi.addItem(section, payload),
    onSuccess: (_res, { section }) => {
      toast.success('Added', `Updated ${section}.`);
      invalidateProfile();
    },
    onError: err => {
      toast.error('Save failed', err?.response?.data?.error?.message || 'Check your input.');
    },
  });

  const removeItemMutation = useMutation({
    mutationFn: ({ section, itemId }) => profileApi.removeItem(section, itemId),
    onSuccess: () => {
      toast.info('Removed item');
      invalidateProfile();
    },
  });

  if (isLoading) return <SkeletonCard />;

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
      >
        Failed to load profile.{' '}
        <button type="button" onClick={() => refetch()} className="font-semibold underline">
          Retry
        </button>
      </div>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'qualifications', label: `Qualifications (${profile?.qualifications?.length || 0})` },
    { id: 'experience', label: `Experience (${profile?.experience?.length || 0})` },
    { id: 'skills', label: `Skills (${profile?.skills?.length || 0})` },
    ...(user?.role !== 'admin'
      ? [{ id: 'certificates', label: `Certificates (${profile?.certificates?.length || 0})` }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">My Profile</h1>
          <p className="text-sm text-ink-muted">
            Build your professional profile, skills, and credentials.
          </p>
        </div>
        <Badge variant={completeness >= 80 ? 'success' : 'primary'}>{completeness}% complete</Badge>
      </div>

      <Card>
        <CardContent className="pt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>Profile completeness</span>
            <span>{completeness}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Profile completeness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completeness}
            className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
          >
            <div
              className="h-full rounded-full bg-primary-600 transition-all"
              style={{ width: `${completeness}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <div
        role="tablist"
        aria-label="Profile sections"
        className="flex flex-wrap gap-2 border-b border-surface-border pb-3"
      >
        {tabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-control px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-primary-600 text-white'
                : 'bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Overview &amp; Bio</CardTitle>
              <CardDescription>Displayed on your profile and trainer directory.</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={overviewForm.handleSubmit(vals => saveOverviewMutation.mutate(vals))}
                className="space-y-4"
                noValidate
              >
                <Input
                  label="Headline"
                  placeholder="e.g. Senior Data Analyst"
                  error={overviewForm.formState.errors.headline?.message}
                  {...overviewForm.register('headline')}
                />
                <Input
                  label="Location"
                  placeholder="e.g. Pune"
                  error={overviewForm.formState.errors.location?.message}
                  {...overviewForm.register('location')}
                />
                <div className="w-full">
                  <label
                    htmlFor="profile-bio"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    Bio
                  </label>
                  <textarea
                    id="profile-bio"
                    rows={4}
                    className="block w-full rounded-control border border-surface-border bg-surface p-3 text-sm text-ink focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    {...overviewForm.register('bio')}
                  />
                </div>
                <Input
                  label="Interests (comma-separated)"
                  placeholder="python, analytics, leadership"
                  error={overviewForm.formState.errors.interestsText?.message}
                  {...overviewForm.register('interestsText')}
                />
                <Button type="submit" loading={saveOverviewMutation.isPending}>
                  Save overview
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Profile Photo</CardTitle>
              <CardDescription>PNG, JPEG, or WebP up to 5 MB.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {profile?.avatarUrl && (
                <Image
                  src={profile.avatarUrl}
                  alt="Profile avatar"
                  width={80}
                  height={80}
                  unoptimized
                  loading="lazy"
                  className="h-20 w-20 rounded-full border border-surface-border object-cover"
                />
              )}
              <FileUpload
                label="Upload avatar"
                accept=".png,.jpg,.jpeg,.webp"
                maxSizeBytes={5 * 1024 * 1024}
                helperText="PNG, JPG, WebP (max 5 MB)"
                files={avatarFiles}
                onFilesSelected={files => {
                  setAvatarFiles(files);
                  if (files[0]) avatarMutation.mutate(files[0]);
                }}
                onRemove={() => setAvatarFiles([])}
                disabled={avatarMutation.isPending}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'qualifications' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Add Qualification</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={qualForm.handleSubmit(vals => {
                  const payload = { ...vals };
                  if (!payload.year) delete payload.year;
                  addItemMutation.mutate(
                    { section: 'qualifications', payload },
                    { onSuccess: () => qualForm.reset() }
                  );
                })}
                className="space-y-3"
                noValidate
              >
                <Input
                  label="Degree"
                  required
                  error={qualForm.formState.errors.degree?.message}
                  {...qualForm.register('degree')}
                />
                <Input
                  label="Institution"
                  required
                  error={qualForm.formState.errors.institution?.message}
                  {...qualForm.register('institution')}
                />
                <Input label="Field of study" {...qualForm.register('fieldOfStudy')} />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Year"
                    type="number"
                    error={qualForm.formState.errors.year?.message}
                    {...qualForm.register('year')}
                  />
                  <Input label="Grade" {...qualForm.register('grade')} />
                </div>
                <Button type="submit" loading={addItemMutation.isPending}>
                  Add qualification
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Saved Qualifications</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!profile?.qualifications?.length ? (
                <EmptyState
                  title="No qualifications yet"
                  description="Add your academic credentials."
                />
              ) : (
                profile.qualifications.map(item => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-control border border-surface-border p-3"
                  >
                    <div>
                      <p className="font-medium text-ink">{item.degree}</p>
                      <p className="text-xs text-ink-muted">
                        {item.institution}
                        {item.year ? ` · ${item.year}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.degree}`}
                      onClick={() =>
                        removeItemMutation.mutate({ section: 'qualifications', itemId: item.id })
                      }
                      className="text-ink-muted hover:text-danger-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'experience' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Add Experience</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={expForm.handleSubmit(vals => {
                  const payload = { ...vals, to: vals.to || null };
                  addItemMutation.mutate(
                    { section: 'experience', payload },
                    { onSuccess: () => expForm.reset() }
                  );
                })}
                className="space-y-3"
                noValidate
              >
                <Input
                  label="Role / Title"
                  required
                  error={expForm.formState.errors.title?.message}
                  {...expForm.register('title')}
                />
                <Input
                  label="Organization"
                  required
                  error={expForm.formState.errors.organization?.message}
                  {...expForm.register('organization')}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="From"
                    type="date"
                    required
                    error={expForm.formState.errors.from?.message}
                    {...expForm.register('from')}
                  />
                  <Input
                    label="To (optional)"
                    type="date"
                    error={expForm.formState.errors.to?.message}
                    {...expForm.register('to')}
                  />
                </div>
                <Input label="Description" {...expForm.register('description')} />
                <Button type="submit" loading={addItemMutation.isPending}>
                  Add experience
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Work History</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!profile?.experience?.length ? (
                <EmptyState
                  title="No experience added"
                  description="Share your relevant work history."
                />
              ) : (
                profile.experience.map(item => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-control border border-surface-border p-3"
                  >
                    <div>
                      <p className="font-medium text-ink">{item.title}</p>
                      <p className="text-xs text-ink-muted">{item.organization}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.title}`}
                      onClick={() =>
                        removeItemMutation.mutate({ section: 'experience', itemId: item.id })
                      }
                      className="text-ink-muted hover:text-danger-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'skills' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Add Skill</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={skillForm.handleSubmit(vals =>
                  addItemMutation.mutate(
                    { section: 'skills', payload: vals },
                    { onSuccess: () => skillForm.reset({ name: '', level: 'beginner' }) }
                  )
                )}
                className="space-y-3"
                noValidate
              >
                <Input
                  label="Skill name"
                  required
                  error={skillForm.formState.errors.name?.message}
                  {...skillForm.register('name')}
                />
                <Select
                  label="Proficiency"
                  options={SKILL_LEVEL_OPTIONS}
                  placeholder=""
                  {...skillForm.register('level')}
                />
                <Button type="submit" loading={addItemMutation.isPending}>
                  Add skill
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Skills</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {!profile?.skills?.length ? (
                <EmptyState
                  title="No skills added"
                  description="Add skills to improve recommendations."
                />
              ) : (
                profile.skills.map(item => (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-2 rounded-full border border-surface-border bg-surface-subtle px-3 py-1 text-sm"
                  >
                    <span className="font-medium text-ink">{item.name}</span>
                    <Badge variant="neutral" className="capitalize">
                      {item.level}
                    </Badge>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() =>
                        removeItemMutation.mutate({ section: 'skills', itemId: item.id })
                      }
                      className="text-ink-muted hover:text-danger-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'certificates' && user?.role !== 'admin' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Add External Certificate</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={certForm.handleSubmit(vals =>
                  addItemMutation.mutate(
                    { section: 'certificates', payload: vals },
                    { onSuccess: () => certForm.reset() }
                  )
                )}
                className="space-y-3"
                noValidate
              >
                <Input
                  label="Certificate title"
                  required
                  error={certForm.formState.errors.title?.message}
                  {...certForm.register('title')}
                />
                <Input label="Issuer" {...certForm.register('issuer')} />
                <Input label="Credential ID" {...certForm.register('credentialId')} />
                <Input
                  label="Certificate URL"
                  placeholder="https://..."
                  error={certForm.formState.errors.fileUrl?.message}
                  {...certForm.register('fileUrl')}
                />
                <Button type="submit" loading={addItemMutation.isPending}>
                  Add certificate
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>External Certificates</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!profile?.certificates?.length ? (
                <EmptyState
                  title="No certificates yet"
                  description="Add external certifications you hold."
                />
              ) : (
                profile.certificates.map(item => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-control border border-surface-border p-3"
                  >
                    <div>
                      <p className="font-medium text-ink">{item.title}</p>
                      <p className="text-xs text-ink-muted">{item.issuer || 'External issuer'}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.title}`}
                      onClick={() =>
                        removeItemMutation.mutate({ section: 'certificates', itemId: item.id })
                      }
                      className="text-ink-muted hover:text-danger-700"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default ProfileBuilderPage;
