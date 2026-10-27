import { catState, legsWalked, tamaLine, tamaStatus, type JourneyFacts } from '../journey';
import { TOTAL_LEGS } from '../roads';

const facts = (f: Partial<JourneyFacts>): JourneyFacts => ({
  studyDaysBefore: 0,
  studiedYesterday: false,
  studiedToday: false,
  postcardSeen: false,
  leftToday: 0,
  ...f,
});

describe('legsWalked', () => {
  it('is one leg per earlier study day, until every road is walked', () => {
    expect(legsWalked(0)).toBe(0);
    expect(legsWalked(4)).toBe(4);
    expect(legsWalked(TOTAL_LEGS)).toBe(TOTAL_LEGS);
    expect(legsWalked(TOTAL_LEGS + 100)).toBe(TOTAL_LEGS);
  });
});

describe('catState', () => {
  it('naps at 日本橋 before the first study day', () => {
    expect(catState(facts({}))).toMatchObject({ kind: 'home', place: { station: { name: '日本橋' } } });
  });

  it('is back with a postcard the day after a study day', () => {
    expect(catState(facts({ studyDaysBefore: 4, studiedYesterday: true }))).toMatchObject({
      kind: 'back',
      place: { road: { id: 'tokaido' }, station: { name: '保土ヶ谷' }, leg: 4 },
    });
  });

  it('naps again once the postcard has been opened', () => {
    expect(catState(facts({ studyDaysBefore: 4, studiedYesterday: true, postcardSeen: true }))).toMatchObject({
      kind: 'home',
      place: { station: { name: '保土ヶ谷' } },
    });
  });

  it('naps at home after a break, last back from the place reached; nothing is lost', () => {
    expect(catState(facts({ studyDaysBefore: 4 }))).toMatchObject({ kind: 'home', place: { station: { name: '保土ヶ谷' } } });
  });

  it('gets ready once today’s study starts and sets off when the set is done', () => {
    expect(catState(facts({ studyDaysBefore: 4, studiedYesterday: true, studiedToday: true, leftToday: 3 }))).toMatchObject({
      kind: 'ready',
      next: { station: { name: '戸塚' } },
    });
    expect(catState(facts({ studyDaysBefore: 4, studiedToday: true, leftToday: 0 }))).toMatchObject({
      kind: 'away',
      next: { station: { name: '戸塚' } },
    });
  });

  it('comes back from the last station once, then rests there however much is studied', () => {
    expect(catState(facts({ studyDaysBefore: TOTAL_LEGS, studiedYesterday: true }))).toMatchObject({
      kind: 'back',
      place: { leg: TOTAL_LEGS },
    });
    expect(catState(facts({ studyDaysBefore: TOTAL_LEGS, studiedYesterday: true, studiedToday: true }))).toMatchObject({
      kind: 'back',
    });
    expect(catState(facts({ studyDaysBefore: TOTAL_LEGS + 1, studiedYesterday: true, studiedToday: true }))).toMatchObject({
      kind: 'rest',
    });
    expect(catState(facts({ studyDaysBefore: TOTAL_LEGS + 30 }))).toMatchObject({ kind: 'rest' });
  });
});

describe('tamaStatus', () => {
  it('says where Tama is and what sends Tama off next', () => {
    expect(tamaStatus(catState(facts({})), 0).detail).toContain('品川 (Shinagawa)');
    expect(tamaStatus(catState(facts({})), 0).detail).toContain('Tōkaidō');
    expect(tamaStatus(catState(facts({ studyDaysBefore: 4, studiedYesterday: true })), 0)).toEqual({
      title: 'ただいま！ Tama is back',
      detail: 'With a postcard from 保土ヶ谷 (Hodogaya).',
    });
    expect(tamaStatus(catState(facts({ studyDaysBefore: 3, studiedYesterday: true })), 0).detail).toContain('ユキ');
    expect(tamaStatus(catState(facts({ studyDaysBefore: 4 })), 0).detail).toBe(
      'Back from 保土ヶ谷 (Hodogaya). Study today and Tama sets off for 戸塚.',
    );
    expect(tamaStatus(catState(facts({ studyDaysBefore: 4, studiedToday: true, leftToday: 1 })), 1).detail).toBe(
      '1 more review and Tama sets off for 戸塚 (Totsuka).',
    );
    expect(tamaStatus(catState(facts({ studyDaysBefore: TOTAL_LEGS + 5 })), 0).title).toBe('Tama walked the Tōkaidō');
  });
});

describe('tamaLine', () => {
  it('fits Tama’s state in one line, with the thirsty plants while napping', () => {
    expect(tamaLine(catState(facts({ studyDaysBefore: 4 })), 0, 10)).toBe('Tama is napping. 10 plants are thirsty in your garden.');
    expect(tamaLine(catState(facts({ studyDaysBefore: 4 })), 0, 0)).toBe('Tama is napping. Study today and Tama sets off for 戸塚.');
    expect(tamaLine(catState(facts({ studyDaysBefore: 2, studiedYesterday: true })), 0, 3)).toBe(
      'ただいま！ A postcard and a gift from 川崎.',
    );
    expect(tamaLine(catState(facts({ studyDaysBefore: 4, studiedToday: true, leftToday: 21 })), 21, 3)).toBe(
      '21 more reviews and Tama sets off for 戸塚.',
    );
    expect(tamaLine(catState(facts({ studyDaysBefore: 4, studiedToday: true })), 0, 0)).toBe(
      'A note in the basket: “Off to 戸塚! Back tomorrow.”',
    );
    expect(tamaLine(catState(facts({ studyDaysBefore: TOTAL_LEGS + 5 })), 0, 0)).toBe('Tama is resting in 京都.');
  });
});
