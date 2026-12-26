import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '../../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../../ui/dropdown-menu';
import { useConfig } from '../../ConfigContext';
import { defineMessages, useIntl } from '../../../i18n';
import { ClaudeCompatPickerModal } from './ClaudeCompatPickerModal';

const MODE_KEY = 'GOOSE_CLAUDE_COMPAT';
const SELECTED_KEY = 'GOOSE_CLAUDE_COMPAT_SELECTED';

type ClaudeCompatMode = 'none' | 'all' | 'selected';
const modes: ClaudeCompatMode[] = ['none', 'all', 'selected'];

const i18n = defineMessages({
  title: {
    id: 'claudeCompatToggle.title',
    defaultMessage: 'Claude Code compatibility',
  },
  description: {
    id: 'claudeCompatToggle.description',
    defaultMessage:
      'Which skills and agents from .claude folders goose loads. Applies to new sessions.',
  },
  none: {
    id: 'claudeCompatToggle.none',
    defaultMessage: 'None',
  },
  all: {
    id: 'claudeCompatToggle.all',
    defaultMessage: 'All',
  },
  selected: {
    id: 'claudeCompatToggle.selected',
    defaultMessage: 'Selected',
  },
  choose: {
    id: 'claudeCompatToggle.choose',
    defaultMessage: 'Choose… ({count})',
  },
});

export const ClaudeCompatToggle = () => {
  const intl = useIntl();
  const { read, upsert } = useConfig();
  const [mode, setMode] = useState<ClaudeCompatMode>('none');
  const [selection, setSelection] = useState<string[]>([]);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  useEffect(() => {
    read(MODE_KEY, false).then((value) => {
      setMode(modes.includes(value as ClaudeCompatMode) ? (value as ClaudeCompatMode) : 'none');
    });
    read(SELECTED_KEY, false).then((value) => {
      setSelection(Array.isArray(value) ? value.map(String) : []);
    });
  }, [read]);

  const handleModeChange = async (value: string) => {
    const newMode = value as ClaudeCompatMode;
    setMode(newMode);
    await upsert(MODE_KEY, newMode, false);
    if (newMode === 'selected') {
      setIsPickerOpen(true);
    }
  };

  const handleSave = async (newSelection: string[]) => {
    setSelection(newSelection);
    setIsPickerOpen(false);
    await upsert(SELECTED_KEY, newSelection, false);
  };

  return (
    <>
      <div className="flex items-center justify-between py-2 px-2 hover:bg-background-secondary rounded-lg transition-all">
        <div>
          <h3 className="text-text-primary">{intl.formatMessage(i18n.title)}</h3>
          <p className="text-xs text-text-secondary max-w-md mt-[2px]">
            {intl.formatMessage(i18n.description)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {mode === 'selected' && (
            <Button variant="outline" size="sm" onClick={() => setIsPickerOpen(true)}>
              {intl.formatMessage(i18n.choose, { count: selection.length })}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 px-3 py-1.5 text-sm border border-border-primary rounded-md hover:border-border-primary transition-colors text-text-primary bg-background-primary">
              {intl.formatMessage(i18n[mode])}
              <ChevronDown className="w-4 h-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup value={mode} onValueChange={handleModeChange}>
                {modes.map((option) => (
                  <DropdownMenuRadioItem key={option} value={option}>
                    {intl.formatMessage(i18n[option])}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {isPickerOpen && (
        <ClaudeCompatPickerModal
          initialSelection={selection}
          onCancel={() => setIsPickerOpen(false)}
          onSave={handleSave}
        />
      )}
    </>
  );
};
