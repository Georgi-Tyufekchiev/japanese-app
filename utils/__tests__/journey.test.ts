import { catState, earnedStations, stationsReached, tamaLine, tamaStatus, type JourneyFacts } from '../journey';

const facts = (f: Partial<JourneyFacts>): JourneyFacts => ({
  studyDaysBefore: 0,
  studiedYesterday: false,
  studiedToday: false,
  leftToday: 0,
  ...f,
});

describe('stationsReached', () => {
  it('is one station per earlier study day, ending at 京都', () => {
    expect(stationsReached(0)).toBe(0);
    expect(stationsReached(4)).toBe(4);
    expect(stationsReached(54)).toBe(54);
    expect(stationsReached(200)).toBe(54);
  });
});

describe('catState', () => {
  it('naps at 日本橋 before the first study day', () => {
    expect(catState(facts({}))).toMatchObject({ kind: 'home', station: { name: '日本橋' } });
  });

  it('is back with a postcard the day after a study day', () => {
    expect(catState(facts({ studyDaysBefore: 4, studiedYesterday: true }))).toMatchObject({
      kind: 'back',
      station: { name: '保土ヶ谷' },
    });
  });

  it('naps at home after a break, last back from the station reached; nothing is lost', () => {
    expect(catState(facts({ studyDaysBefore: 4 }))).toMatchObject({ kind: 'home', station: { name: '保土ヶ谷' } });
  });

  it('gets ready once today’s study starts and sets off when the set is done', () => {
    expect(catState(facts({ studyDaysBefore: 4, studiedYesterday: true, studiedToday: true, leftToday: 3 }))).toMatchObject(
      { kind: 'ready', next: { name: '戸塚' } },
    );
    expect(catState(facts({ studyDaysBefore: 4, studiedToday: true, leftToday: 0 }))).toMatchObject({
      kind: 'away',
      next: { name: '戸塚' },
    });
  });

  it('comes back from 京都 once, then rests there however much is studied', () => {
    expect(catState(facts({ studyDaysBefore: 54, studiedYesterday: true }))).toMatchObject({
      kind: 'back',
      station: { name: '京都' },
    });
    expect(catState(facts({ studyDaysBefore: 54, studiedYesterday: true, studiedToday: true }))).toMatchObject({
      kind: 'back',
      station: { name: '京都' },
    });
    expect(catState(facts({ studyDaysBefore: 55, studiedYesterday: true, studiedToday: true }))).toMatchObject({
      kind: 'kyoto',
    });
    expect(catState(facts({ studyDaysBefore: 80 }))).toMatchObject({ kind: 'kyoto' });
  });
});

describe('tamaStatus', () => {
  it('says where Tama is and what sends Tama off next', () => {
    expect(tamaStatus(catState(facts({})), 0).detail).toContain('品川 (Shinagawa)');
    expect(tamaStatus(catState(facts({ studyDaysBefore: 4, studiedYesterday: true })), 0)).toEqual({
      title: 'ただいま！ Tama is back',
      detail: 'With a postcard from 保土ヶ谷 (Hodogaya).',
    });
    expect(tamaStatus(catState(facts({ studyDaysBefore: 4 })), 0).detail).toBe(
      'Back from 保土ヶ谷 (Hodogaya). Study today and Tama sets off for 戸塚.',
    );
    expect(tamaStatus(catState(facts({ studyDaysBefore: 4, studiedToday: true, leftToday: 1 })), 1).detail).toBe(
      '1 more review and Tama sets off for 戸塚 (Totsuka).',
    );
    expect(tamaStatus(catState(facts({ studyDaysBefore: 80 })), 0).title).toBe('Tama made it to Kyoto');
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
  });
});

describe('earnedStations', () => {
  it('starts with 日本橋 and adds every station reached', () => {
    expect(earnedStations(0).map((s) => s.name)).toEqual(['日本橋']);
    expect(earnedStations(2).map((s) => s.name)).toEqual(['日本橋', '品川', '川崎']);
    expect(earnedStations(99)).toHaveLength(55);
  });
});
