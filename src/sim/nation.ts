import { region } from './terrain';

/** Whose flag an aircraft of ours carries. */
export type Nation = 'ukraine' | 'sweden' | 'norway' | 'finland';
/** Your own Gripens: Ukrainian over Ukraine, Swedish everywhere else. Norway, Finland and Latvia fly none. */
export const home = (): Nation => region.war ? 'ukraine' : 'sweden';
/** F-35s that nobody has named: those of the country below. */
export const host = (): Nation => region.id === 'lapland' ? 'finland' : 'norway';
