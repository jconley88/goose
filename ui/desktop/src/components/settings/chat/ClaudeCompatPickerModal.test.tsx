import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClaudeCandidate } from '@aaif/goose-acp-client';
import { ClaudeCompatPickerModal } from './ClaudeCompatPickerModal';
import { IntlTestWrapper } from '../../../i18n/test-utils';
import { listClaudeCandidates } from '../../../acp/sources';

vi.mock('../../../acp/sources', () => ({
  listClaudeCandidates: vi.fn(),
}));

vi.mock('../../../utils/workingDir', () => ({
  getInitialWorkingDir: () => '/project',
}));

// The Radix scroll area needs ResizeObserver, which jsdom lacks.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const candidates: ClaudeCandidate[] = [
  { kind: 'skill', name: 'explain-diff', description: 'Explain a diff', location: 'home' },
  { kind: 'skill', name: 'fix-tests', description: 'Fix failing tests', location: 'both' },
  { kind: 'agent', name: 'code-explorer', description: 'Map the code', location: 'project' },
];

const otherProjectSelection = 'skill:other-project-skill';

function renderPicker(initialSelection: string[]) {
  const onSave = vi.fn();
  render(
    <ClaudeCompatPickerModal
      initialSelection={initialSelection}
      onCancel={vi.fn()}
      onSave={onSave}
    />,
    { wrapper: IntlTestWrapper }
  );
  return { onSave, user: userEvent.setup() };
}

describe('ClaudeCompatPickerModal', () => {
  beforeEach(() => {
    vi.mocked(listClaudeCandidates).mockResolvedValue(candidates);
  });

  it('lists skills and agents with their location and the selected count', async () => {
    renderPicker(['skill:fix-tests', otherProjectSelection]);

    expect(await screen.findByRole('checkbox', { name: /explain-diff/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /fix-tests/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /code-explorer/ })).not.toBeChecked();
    expect(screen.getByText('Skills')).toBeInTheDocument();
    expect(screen.getByText('Agents')).toBeInTheDocument();
    expect(screen.getByText('Home + project')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 selected')).toBeInTheDocument();
    expect(listClaudeCandidates).toHaveBeenCalledWith('/project');
  });

  it('keeps selections for items not found here when saving', async () => {
    const { onSave, user } = renderPicker([otherProjectSelection]);

    await user.click(await screen.findByRole('checkbox', { name: /explain-diff/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith(
      expect.arrayContaining([otherProjectSelection, 'skill:explain-diff'])
    );
    expect(onSave.mock.calls[0][0]).toHaveLength(2);
  });

  it('selects every listed item without dropping unlisted selections', async () => {
    const { onSave, user } = renderPicker([otherProjectSelection]);

    await screen.findByRole('checkbox', { name: /explain-diff/ });
    await user.click(screen.getByRole('button', { name: 'Select all' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave.mock.calls[0][0].sort()).toEqual(
      [otherProjectSelection, 'skill:explain-diff', 'skill:fix-tests', 'agent:code-explorer'].sort()
    );
  });

  it('clears only the listed items when selecting none', async () => {
    const { onSave, user } = renderPicker([
      otherProjectSelection,
      'skill:fix-tests',
      'agent:code-explorer',
    ]);

    await screen.findByRole('checkbox', { name: /explain-diff/ });
    await user.click(screen.getByRole('button', { name: 'Select none' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith([otherProjectSelection]);
  });

  it('says so when no .claude folder has anything', async () => {
    vi.mocked(listClaudeCandidates).mockResolvedValue([]);
    renderPicker([]);

    expect(await screen.findByText('Nothing found in .claude folders.')).toBeInTheDocument();
  });
});
