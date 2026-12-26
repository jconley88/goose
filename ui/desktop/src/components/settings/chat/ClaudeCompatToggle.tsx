import { useEffect, useState } from 'react';
import { Switch } from '../../ui/switch';
import { useConfig } from '../../ConfigContext';
import { defineMessages, useIntl } from '../../../i18n';

const CLAUDE_COMPAT_KEY = 'GOOSE_CLAUDE_COMPAT_ENABLED';

const i18n = defineMessages({
  title: {
    id: 'claudeCompatToggle.title',
    defaultMessage: 'Claude Code compatibility',
  },
  description: {
    id: 'claudeCompatToggle.description',
    defaultMessage:
      'Also load skills and agents from .claude directories. Applies to new sessions.',
  },
});

export const ClaudeCompatToggle = () => {
  const intl = useIntl();
  const { read, upsert } = useConfig();
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    read(CLAUDE_COMPAT_KEY, false).then((value) => setEnabled(value === true || value === 'true'));
  }, [read]);

  const handleToggle = async (checked: boolean) => {
    setEnabled(checked);
    await upsert(CLAUDE_COMPAT_KEY, checked, false);
  };

  return (
    <div className="flex items-center justify-between py-2 px-2 hover:bg-background-secondary rounded-lg transition-all">
      <div>
        <h3 className="text-text-primary">{intl.formatMessage(i18n.title)}</h3>
        <p className="text-xs text-text-secondary max-w-md mt-[2px]">
          {intl.formatMessage(i18n.description)}
        </p>
      </div>
      <div className="flex items-center">
        <Switch checked={enabled} onCheckedChange={handleToggle} variant="mono" />
      </div>
    </div>
  );
};
