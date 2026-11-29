import { withNa } from '@/components/RubyWord';

describe('withNa', () => {
  it('adds な to a な-adjective and の to a の-adjective, nothing to other words', () => {
    expect(withNa('静か', 'adj-na')).toBe('静かな');
    expect(withNa('普通', 'adj-no')).toBe('普通の');
    expect(withNa('心配', 'vs')).toBe('心配');
    expect(withNa('高い', 'adj-i')).toBe('高い');
    expect(withNa('本', null)).toBe('本');
  });
});
