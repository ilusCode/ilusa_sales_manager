// Only the version is taken: the rest of package.json does not go into the app.
import { version } from '../../package.json';

/** The version of the app, as in package.json. */
export const VERSION = version;
