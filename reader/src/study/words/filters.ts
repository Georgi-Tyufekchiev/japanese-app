import type { Query } from './WordsView';

/** Whether anything but the mode narrows the table: then an empty one offers to clear it. */
export const isFiltered = (query: Query): boolean =>
  query.text.trim() !== '' || query.group !== 'all' || query.jlpt !== 'all' || query.state !== 'all' || query.list !== 'all';

export const NO_FILTERS: Omit<Query, 'scope'> = { text: '', group: 'all', jlpt: 'all', state: 'all', list: 'all' };
