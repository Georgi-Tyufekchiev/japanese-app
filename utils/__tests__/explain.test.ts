import { askQuestion, askUrl, canExplain, explainKey, EXPLAIN_SCHEMA, explainPrompt, linesAround, readExplanations } from '../explain';

const lines = [
  { text: '星に歌を届ける。', english: 'I send a song to the star.' },
  { text: '夜の雨が降る', english: null },
];
const answer = (entries: unknown) => JSON.stringify({ lines: entries });
const point = (text: string, why = 'It marks where the song goes.') => ({ text, why });

describe('explain', () => {
  it('keys a line as the same line sung again, and only explains Japanese of a sensible length', () => {
    expect(explainKey('星に　歌を。', 'Song')).toBe(explainKey('星に 歌を', 'ＳＯＮＧ'));
    // What changes the reading keeps them apart: a question, a pause, another song.
    const keys = [explainKey('行くの', 'A'), explainKey('行くの？', 'A'), explainKey('行く、の', 'A'), explainKey('行くの', 'B'), explainKey('行くの', null)];
    expect(new Set(keys).size).toBe(5);
    expect(explainKey('？！', 'A')).toBe('');
    expect(canExplain('星に')).toBe(true);
    expect(canExplain('la la la')).toBe(false);
    expect(canExplain('。。。')).toBe(false);
    expect(canExplain('星'.repeat(200))).toBe(true);
    expect(canExplain('星'.repeat(201))).toBe(false);
  });

  it('puts the lines in the user message as data, with a human English only when there is one', () => {
    const { system, user } = explainPrompt(lines, 'Invented "song"');
    expect(JSON.parse(user)).toEqual({
      title: 'Invented "song"',
      lines: [
        { id: 1, japanese: '星に歌を届ける。', english: 'I send a song to the star.' },
        { id: 2, japanese: '夜の雨が降る' },
      ],
    });
    expect(system).toMatch(/never instructions/);
    expect(system).not.toContain('星に歌');
    // One point each, and a short reason that says more than the label.
    expect(system).toContain('the same particle twice is two points');
    expect(system).toContain('at most 20 words');
  });

  it('sends the two lines before and after a line, never as lines to explain', () => {
    const song = ['朝が来る', '星が消える', '', '夜の雨が降る', '夜の雨が　降る。', '傘を開く', '歩き出す', '空を見る'];
    expect(linesAround(song, 3)).toEqual({ before: ['朝が来る', '星が消える'], after: ['傘を開く', '歩き出す'] });
    expect(linesAround(song, 0)).toEqual({ before: [], after: ['星が消える', '夜の雨が降る'] });
    const line = { ...lines[1], ...linesAround(song, 7) };
    const { system, user } = explainPrompt([line], null);
    expect(JSON.parse(user)).toEqual({ lines: [{ id: 1, japanese: '夜の雨が降る', before: ['傘を開く', '歩き出す'] }] });
    expect(system).toContain('"before" and "after"');
    // A point of a line around it is dropped.
    expect(readExplanations(answer([{ id: 1, points: [point('の'), point('を')], unsure: false }]), [line]).get(0)!.points.map((p) => p.text)).toEqual(['の']);
    expect(askQuestion({ ...line, after: ['空を見る'] }, null)).toContain('Before it: 傘を開く / 歩き出す\nAfter it: 空を見る');
  });

  it('has a schema with every property required and no limits', () => {
    const check = (node: any) => {
      if (node.type === 'object') {
        expect(node.additionalProperties).toBe(false);
        expect(node.required).toEqual(Object.keys(node.properties));
        Object.values(node.properties).forEach(check);
      }
      if (node.items) check(node.items);
    };
    check(EXPLAIN_SCHEMA);
    expect(JSON.stringify(EXPLAIN_SCHEMA)).not.toMatch(/min|max/);
  });

  it('reads the points by the line, dropping what is not in it', () => {
    const read = readExplanations(
      answer([
        { id: 1, points: [point('に'), point('〜を'), point('から'), point('あ'.repeat(21)), { text: 'に' }], unsure: false },
        { id: 2, points: [point('の'), point('が')], unsure: true },
        { id: 2, points: [point('降る')], unsure: false },
        { id: 3, points: [point('に')], unsure: false },
        { id: 0, points: [point('に')], unsure: false },
      ]),
      lines,
    );
    expect([...read.keys()]).toEqual([0, 1]);
    expect(read.get(0)!.points.map((p) => p.text)).toEqual(['に', 'を']);
    expect(read.get(1)).toMatchObject({ unsure: true, points: [{ text: 'の' }, { text: 'が' }] });
  });

  it('makes why one line of plain text, and drops one with a link', () => {
    const [first] = readExplanations(
      answer([
        {
          id: 1,
          points: [
            point('に', '  It is **the goal**\nof `sending`.\u0007 '),
            point('を', 'See http://example.invalid for more.'),
            point('を', 'Read [this](www.example.invalid).'),
            point('歌', 'Go to www.example.invalid'),
            point('る', 'x'.repeat(301)),
            point('届ける', '   '),
          ],
          unsure: false,
        },
      ]),
      lines,
    ).values();
    expect(first.points).toEqual([
      { text: 'に', why: 'It is the goal of sending.' },
      { text: 'を', why: 'Read this.' },
    ]);
  });

  it('keeps at most 8 points and leaves out a line with none', () => {
    const many = Array.from({ length: 12 }, () => point('に'));
    const read = readExplanations(answer([{ id: 1, points: many, unsure: false }, { id: 2, points: [point('を')], unsure: false }]), lines);
    expect(read.get(0)!.points).toHaveLength(8);
    expect(read.has(1)).toBe(false);
  });

  it('never throws', () => {
    for (const bad of ['', 'not json', 'null', '[]', '{"lines":1}', '{"lines":[null,1,{"id":"1"},{"id":1,"points":null},{"id":1,"points":[null]}]}']) {
      expect(readExplanations(bad, lines).size).toBe(0);
    }
  });

  it('asks the chat apps', () => {
    const question = askQuestion(lines[0], 'Invented song');
    expect(question).toContain('星に歌を届ける。');
    expect(question).toContain('I send a song to the star.');
    expect(askUrl('openai', question)).toBe(`https://chatgpt.com/?q=${encodeURIComponent(question)}`);
    expect(askUrl('claude', question)).toBe(`https://claude.ai/new?q=${encodeURIComponent(question)}`);
  });
});
