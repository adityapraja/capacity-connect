import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  FileUpload,
  Input,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Table,
  ToastProvider,
  useToast,
} from '../index.js';
import { ComponentDemoPage } from '../../features/demo/ComponentDemoPage.jsx';
import { AmbientCanvas } from '../AmbientCanvas.jsx';

function ToastTester() {
  const toast = useToast();
  return <Button onClick={() => toast.success('Saved', 'Item stored')}>Show Toast</Button>;
}

describe('UI Component Library', () => {
  test('Button handles clicks and loading state', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Submit</Button>);

    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button loading onClick={onClick}>
        Submit
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Submit' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  test('Input and Select render labels, options, and validation errors', () => {
    render(
      <div>
        <Input label="Email" error="Invalid email" required />
        <Select
          label="Role"
          options={[
            { value: 'trainee', label: 'Trainee' },
            { value: 'trainer', label: 'Trainer' },
          ]}
        />
      </div>
    );

    const input = screen.getByLabelText(/Email/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid email');
    expect(screen.getByLabelText('Role')).toBeInTheDocument();
  });

  test('Modal renders when open, moves focus inside, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal isOpen title="Edit Subject" onClose={onClose}>
        <p>Modal content</p>
      </Modal>
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close modal' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('Table renders data, empty state, and loading skeleton', () => {
    const columns = [{ key: 'name', header: 'Name', sortable: true }];
    const { rerender } = render(
      <Table columns={columns} data={[{ id: '1', name: 'Analytics' }]} />
    );
    expect(screen.getByText('Analytics')).toBeInTheDocument();

    rerender(<Table columns={columns} data={[]} emptyTitle="Nothing here" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();

    rerender(<Table columns={columns} data={[]} loading />);
    expect(screen.queryByText('Nothing here')).not.toBeInTheDocument();
  });

  test('Pagination triggers page changes', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <Pagination page={2} totalPages={5} total={100} limit={20} onPageChange={onPageChange} />
    );

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  test('ToastProvider displays and dismisses notifications', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Show Toast' }));
    expect(screen.getByText('Saved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  test('Card, Badge, Skeleton, EmptyState, and FileUpload render cleanly', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <Badge variant="success">Active</Badge>
          <Skeleton className="h-4 w-20" />
          <EmptyState title="Empty" />
          <FileUpload label="Attachment" files={[{ name: 'notes.pdf', size: 1024 }]} />
        </CardContent>
      </Card>
    );

    expect(screen.getByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('notes.pdf')).toBeInTheDocument();
  });

  test('ComponentDemoPage supports table filtering and form validation recovery', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ComponentDemoPage />
      </ToastProvider>
    );

    expect(screen.getByText('Capacity Connect — UI Component Library')).toBeInTheDocument();

    // Filter table to empty and recover
    await user.type(screen.getByLabelText('Search courses'), 'nonexistent-course');
    expect(screen.getByText('No matching courses')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(screen.getByText('Data Analytics 101')).toBeInTheDocument();

    // Form validation -> error -> recovery -> success
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));
    expect(screen.getByText('Course title must be at least 3 characters.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Course Title/)).toHaveAttribute('aria-invalid', 'true');

    await user.type(screen.getByLabelText(/Course Title/), 'Policy Design 101');
    expect(
      screen.queryByText('Course title must be at least 3 characters.')
    ).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/Subject Taxonomy/), 'DATA101');
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));
    expect(screen.getByText('Draft saved')).toBeInTheDocument();
  });

  test('AmbientCanvas mounts #bg-canvas safely when WebGL is unavailable', () => {
    const { container } = render(<AmbientCanvas />);
    const canvas = container.querySelector('#bg-canvas');
    expect(canvas).toBeInTheDocument();
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
  });
});
