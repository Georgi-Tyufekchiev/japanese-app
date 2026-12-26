import { FANCAMS } from '../fancams';
import { assignFootage, assignOwn, clipFrame, hasFootage, isTall, MAX_FAILED, workingClip, workingOwn, type ShownClip } from '../footage';
import { isYouTubeId } from '../youtubeId';

const twice = { artist: 'TWICE', title: 'Fanfare' };
const many = (song: { artist: string; title: string }, n: number) => Array.from({ length: n }, () => song);

describe('the clip list', () => {
  it('has real, distinct ids, and most of all Sana, Momo and Mina', () => {
    expect(FANCAMS.every((c) => isYouTubeId(c.id))).toBe(true);
    expect(new Set(FANCAMS.map((c) => c.id)).size).toBe(FANCAMS.length);
    const of = (who: string) => FANCAMS.filter((c) => c.who === who).length;
    for (const other of ['nayeon', 'jeongyeon', 'jihyo', 'dahyun', 'chaeyoung', 'tzuyu']) {
      expect(of(other)).toBeGreaterThan(0);
      for (const bias of ['sana', 'momo', 'mina']) expect(of(bias)).toBeGreaterThan(of(other));
    }
  });
});

describe('assignFootage', () => {
  it('gives every card a clip, none again within twelve cards, never the same member twice running', () => {
    const got = assignFootage(many(twice, 80), FANCAMS, 7);
    got.forEach((clip, i) => {
      expect(clip).not.toBeNull();
      expect(got.slice(Math.max(0, i - 12), i).map((c) => c?.id)).not.toContain(clip?.id);
      if (i > 0) expect(got[i - 1]?.who).not.toBe(clip?.who);
    });
  });

  it('shows the favourites about half of the time or more', () => {
    const got = assignFootage(many(twice, 600), FANCAMS, 3).map((c) => c?.who);
    const share = (who: string) => got.filter((w) => w === who).length / got.length;
    for (const bias of ['sana', 'momo', 'mina']) {
      expect(share(bias)).toBeGreaterThan(0.13);
      expect(share(bias)).toBeGreaterThan(2 * share('nayeon'));
    }
    expect(share('sana') + share('momo') + share('mina') + share('misamo')).toBeGreaterThan(0.55);
  });

  it('a card keeps its clip when cards are added after it', () => {
    const songs = many(twice, 20);
    expect(assignFootage([...songs, ...songs], FANCAMS, 5).slice(0, 20)).toEqual(assignFootage(songs, FANCAMS, 5));
  });

  it('a clip filmed to the very song comes first, whenever it was not just on', () => {
    const own = FANCAMS.filter((c) => c.song === 'Marshmallow').map((c) => c.id);
    for (let seed = 1; seed < 12; seed++) {
      expect(own).toContain(assignFootage([{ artist: 'MISAMO', title: 'MISAMO - Marshmallow' }], FANCAMS, seed)[0]?.id);
    }
  });

  it('a card of a song with a picture of its own takes no clip, and the others go on as if it was not there', () => {
    const mixed = assignFootage([twice, null, twice, null], FANCAMS, 4);
    expect(mixed[1]).toBeNull();
    expect(mixed[3]).toBeNull();
    expect(mixed[0]).not.toBeNull();
    expect(mixed[2]?.who).not.toBe(mixed[0]?.who);
  });

  it('a song gets the clips filmed to it more often, a MISAMO song only its own members', () => {
    const own = assignFootage(many({ artist: 'MISAMO', title: 'MISAMO - Marshmallow' }, 60), FANCAMS, 9);
    expect(own.filter((c) => c?.song === 'Marshmallow').length).toBeGreaterThan(15);
    expect(own.every((c) => ['sana', 'momo', 'mina', 'misamo'].includes(c?.who ?? ''))).toBe(true);
    // a member's solo: "Mirage (SANA)" is the clip's "Mirage"
    expect(assignFootage(many({ artist: 'MISAMO', title: 'Mirage (SANA)' }, 30), FANCAMS, 2).some((c) => c?.song === 'Mirage')).toBe(true);
  });

  it('no clips at all: none', () => {
    expect(assignFootage([twice], [], 1)).toEqual([null]);
  });
});

describe('workingClip', () => {
  const [a, b, c] = [{ id: 'aaaaaaaaaaa', who: 'sana' }, { id: 'bbbbbbbbbbb', who: 'momo' }, { id: 'ccccccccccc', who: 'sana' }] as const;
  it('is the clip itself, else another of the same member, else any, else none', () => {
    expect(workingClip(a, [a, b, c], [])).toBe(a);
    expect(workingClip(a, [a, b, c], [a.id])).toBe(c);
    expect(workingClip(a, [a, b, c], [a.id, c.id])).toBe(b);
    expect(workingClip(a, [a, b, c], [a.id, b.id, c.id])).toBeNull();
    expect(workingClip(null, [a], [])).toBeNull();
  });
  it('gives up after a few that will not play', () => {
    expect(workingClip(a, [a, b, c], Array<string>(MAX_FAILED).fill('x'))).toBeNull();
  });
});

describe('clipFrame', () => {
  it('is the whole vertical picture, as wide as the phone and never wider or cut', () => {
    expect(clipFrame({ width: 402, height: 874 })).toEqual({ x: 0, y: 0, width: 402, height: 715 });
    expect(clipFrame({ width: 375, height: 667 })).toEqual({ x: 0, y: 0, width: 375, height: 667 });
    const wide = clipFrame({ width: 820, height: 1180 });
    expect(wide.height).toBeLessThanOrEqual(1181);
    expect(wide.width / wide.height).toBeCloseTo(9 / 16, 2);
  });
});

it('hasFootage: TWICE and MISAMO only', () => {
  expect(['TWICE', 'MISAMO', 'twice ', 'Yuki', ''].map((artist) => hasFootage({ artist }))).toEqual([true, true, true, false, false]);
});

describe("the learner's own clips", () => {
  const file = (id: string): ShownClip => ({ id, file: `file:///${id}.mp4` });
  const mine = [file('a'), file('b'), { id: 'dQw4w9WgXcQ' }];

  it('take turns, only on their song, and stay when cards are added', () => {
    const cards = [mine, null, mine, mine, null, mine];
    const got = assignOwn(cards, 11);
    expect(got[1]).toBeNull();
    const [one, two, three, four] = got.filter((c) => c !== null);
    expect(new Set([one, two, three]).size).toBe(3);
    expect(four).toBe(one);
    expect(assignOwn([...cards, mine, mine], 11).slice(0, 6)).toEqual(got);
  });

  it('a file plays on when YouTube does not', () => {
    const offline = Array.from({ length: MAX_FAILED }, (_, i) => `yt${i}`);
    expect(workingOwn(mine[2], mine, offline)).toBe(mine[0]);
    expect(workingOwn(mine[0], mine, offline)).toBe(mine[0]);
    expect(workingOwn(mine[2], [mine[2]], offline)).toBeNull();
    expect(workingOwn(mine[0], mine, ['a'])).toBe(mine[1]);
  });
});

describe('where a clip of any shape stands', () => {
  const screens = [{ width: 393, height: 852 }, { width: 375, height: 667 }, { width: 440, height: 956 }];
  const shapes = [[1080, 1920], [1179, 2556], [1080, 1350], [1080, 1080], [1440, 1080], [1920, 1080], [2560, 1080]];
  it.each(shapes)('%i x %i: whole, on the screen, in its own shape', (width, height) => {
    for (const screen of screens) {
      for (const on of ['line', 'question'] as const) {
        const at = clipFrame(screen, { size: { width, height } }, 110, on);
        expect(at.x).toBeGreaterThanOrEqual(0);
        expect(at.x + at.width).toBeLessThanOrEqual(screen.width);
        expect(at.y).toBeGreaterThanOrEqual(0);
        expect(at.y + at.height).toBeLessThanOrEqual(screen.height);
        expect(Math.abs(at.width / at.height / (width / height) - 1)).toBeLessThan(0.02);
        if (!isTall({ size: { width, height } })) expect(at.y).toBeGreaterThanOrEqual(110);
      }
    }
  });

  it('fills the screen only when the learner says so', () => {
    expect(clipFrame(screens[0], { size: { width: 1920, height: 1080 }, fill: true }, 110)).toEqual({ x: 0, y: 0, ...screens[0] });
  });
});
