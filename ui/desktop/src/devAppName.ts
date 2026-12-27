import { app } from 'electron';
import path from 'node:path';

// Imported first in main.ts: other modules read app.getPath('userData') at load time.
// A separate userData dir also gives dev builds their own single-instance lock, so they
// can run alongside an installed Goose.
if (!app.isPackaged) {
  const devName = 'goose-dev';
  app.setName(devName);
  app.setPath('userData', path.join(app.getPath('appData'), devName));
}
