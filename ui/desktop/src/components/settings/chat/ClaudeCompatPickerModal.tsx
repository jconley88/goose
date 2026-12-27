import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../ui/dialog';
import { ScrollArea } from '../../ui/scroll-area';
import type {
  ClaudeCandidate,
  ClaudeCandidateKind,
  ClaudeCandidateLocation,
} from '@aaif/goose-acp-client';
import { listClaudeCandidates } from '../../../acp/sources';
import { getInitialWorkingDir } from '../../../utils/workingDir';
import { defineMessages, useIntl } from '../../../i18n';

const i18n = defineMessages({
  title: {
    id: 'claudeCompatPicker.title',
    defaultMessage: 'Choose Claude Code skills and agents',
  },
  description: {
    id: 'claudeCompatPicker.description',
    defaultMessage:
      'Found in ~/.claude and this project’s .claude folder. Only checked items load in goose.',
  },
  skills: {
    id: 'claudeCompatPicker.skills',
    defaultMessage: 'Skills',
  },
  agents: {
    id: 'claudeCompatPicker.agents',
    defaultMessage: 'Agents',
  },
  selectAll: {
    id: 'claudeCompatPicker.selectAll',
    defaultMessage: 'Select all',
  },
  selectNone: {
    id: 'claudeCompatPicker.selectNone',
    defaultMessage: 'Select none',
  },
  selectedCount: {
    id: 'claudeCompatPicker.selectedCount',
    defaultMessage: '{selected} of {total} selected',
  },
  locationHome: {
    id: 'claudeCompatPicker.locationHome',
    defaultMessage: 'Home',
  },
  locationProject: {
    id: 'claudeCompatPicker.locationProject',
    defaultMessage: 'Project',
  },
  locationBoth: {
    id: 'claudeCompatPicker.locationBoth',
    defaultMessage: 'Home + project',
  },
  empty: {
    id: 'claudeCompatPicker.empty',
    defaultMessage: 'Nothing found in .claude folders.',
  },
  cancel: {
    id: 'claudeCompatPicker.cancel',
    defaultMessage: 'Cancel',
  },
  save: {
    id: 'claudeCompatPicker.save',
    defaultMessage: 'Save',
  },
});

const locationLabels: Record<ClaudeCandidateLocation, keyof typeof i18n> = {
  home: 'locationHome',
  project: 'locationProject',
  both: 'locationBoth',
};

export const claudeCompatItemId = (kind: ClaudeCandidateKind, name: string) => `${kind}:${name}`;

interface ClaudeCompatPickerModalProps {
  initialSelection: string[];
  onCancel: () => void;
  onSave: (selection: string[]) => void;
}

export const ClaudeCompatPickerModal = ({
  initialSelection,
  onCancel,
  onSave,
}: ClaudeCompatPickerModalProps) => {
  const intl = useIntl();
  const [candidates, setCandidates] = useState<ClaudeCandidate[]>([]);
  const [selection, setSelection] = useState<Set<string>>(new Set(initialSelection));

  useEffect(() => {
    listClaudeCandidates(getInitialWorkingDir()).then(setCandidates);
  }, []);

  const groups = useMemo(
    () =>
      (['skill', 'agent'] as const)
        .map((kind) => ({ kind, items: candidates.filter((c) => c.kind === kind) }))
        .filter((group) => group.items.length > 0),
    [candidates]
  );

  const allIds = candidates.map((c) => claudeCompatItemId(c.kind, c.name));
  const selectedCount = allIds.filter((id) => selection.has(id)).length;

  const toggle = (id: string) => {
    setSelection((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{intl.formatMessage(i18n.title)}</DialogTitle>
          <DialogDescription>{intl.formatMessage(i18n.description)}</DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between">
          <span className="text-xs text-text-secondary">
            {intl.formatMessage(i18n.selectedCount, {
              selected: selectedCount,
              total: allIds.length,
            })}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelection((current) => new Set([...current, ...allIds]))}
            >
              {intl.formatMessage(i18n.selectAll)}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setSelection(
                  (current) => new Set([...current].filter((id) => !allIds.includes(id)))
                )
              }
            >
              {intl.formatMessage(i18n.selectNone)}
            </Button>
          </div>
        </div>

        <ScrollArea className="max-h-[50vh] -mx-2">
          {groups.length === 0 && (
            <p className="px-2 py-4 text-sm text-text-secondary">
              {intl.formatMessage(i18n.empty)}
            </p>
          )}
          {groups.map((group) => (
            <div key={group.kind} className="mb-3 px-2">
              <h4 className="text-xs font-medium uppercase tracking-wide text-text-secondary mb-1">
                {intl.formatMessage(group.kind === 'skill' ? i18n.skills : i18n.agents)}
              </h4>
              {group.items.map((item) => {
                const id = claudeCompatItemId(item.kind, item.name);
                return (
                  <label
                    key={id}
                    className="flex items-start gap-3 py-1.5 px-2 rounded-md hover:bg-background-secondary cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selection.has(id)}
                      onChange={() => toggle(id)}
                      className="mt-1 w-4 h-4 border-border-subtle rounded focus:ring-2 focus:ring-ring"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="text-sm text-text-primary">{item.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded border border-border-primary text-text-secondary">
                          {intl.formatMessage(i18n[locationLabels[item.location]])}
                        </span>
                      </span>
                      <span className="block text-xs text-text-secondary truncate">
                        {item.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          ))}
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {intl.formatMessage(i18n.cancel)}
          </Button>
          <Button onClick={() => onSave([...selection])}>{intl.formatMessage(i18n.save)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
