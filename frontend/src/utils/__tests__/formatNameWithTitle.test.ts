import { formatNameWithTitle } from '../formatNameWithTitle';

describe('formatNameWithTitle', () => {
  it('formats prefix, suffix and missing titles', () => {
    expect(formatNameWithTitle('Jane Doe', 'Dr.', 'prefix')).toBe('Dr. Jane Doe');
    expect(formatNameWithTitle('Jane Doe', 'M.Sc.', 'suffix')).toBe('Jane Doe, M.Sc.');
    expect(formatNameWithTitle('Jane Doe', null, null)).toBe('Jane Doe');
    expect(formatNameWithTitle('Jane Doe', '', 'prefix')).toBe('Jane Doe');
  });
});
