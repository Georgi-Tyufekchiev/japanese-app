import { describe, expect, it } from 'vitest';

import { wearing } from '../wearing';

describe('what Tama and Yuki wear', () => {
  it('shows worn items, and nothing when nothing is worn', () => {
    expect(wearing({}, 'spring')).toEqual({});
    expect(wearing({ tamaNeck: 'tama-tenugui', tamaHead: 'tama-kasa', yukiNeck: 'yuki-collar' }, 'spring')).toEqual({
      tamaNeck: 'tama-tenugui',
      tamaHead: 'tama-kasa',
      yukiNeck: 'yuki-collar',
    });
  });

  it('draws the belly warmer only in winter, the normal look otherwise', () => {
    expect(wearing({ yukiNeck: 'yuki-haramaki' }, 'winter')).toEqual({ yukiNeck: 'yuki-haramaki' });
    expect(wearing({ yukiNeck: 'yuki-haramaki' }, 'summer')).toEqual({});
  });

  it('ignores an id this build does not know, or one in the wrong slot', () => {
    expect(wearing({ tamaNeck: 'future-hat' }, 'spring')).toEqual({});
    expect(wearing({ tamaHead: 'tama-tenugui' }, 'spring')).toEqual({});
  });

  it('puts a previewed item over what is worn, in any season', () => {
    expect(wearing({ tamaNeck: 'tama-tenugui' }, 'spring', { id: 'tama-bell' })).toEqual({ tamaNeck: 'tama-bell' });
    expect(wearing({}, 'summer', { id: 'yuki-haramaki' })).toEqual({ yukiNeck: 'yuki-haramaki' });
    // Not wear: no change.
    expect(wearing({ tamaNeck: 'tama-tenugui' }, 'spring', { id: 'theme-ai' })).toEqual({ tamaNeck: 'tama-tenugui' });
  });
});
