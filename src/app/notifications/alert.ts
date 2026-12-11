import { IconName } from '../icon';

/** Something to take care of; it goes away on its own once it is done. */
export interface Alert {
  icon: IconName;
  title: string;
  text: string;
  /** Where it is taken care of. */
  link: string;
}
