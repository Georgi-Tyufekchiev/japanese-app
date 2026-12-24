import { workbook } from '../workbook';
import { lessonBook, lessonHeading } from '../lessonHeadings';

describe('lesson headings', () => {
  it('names every lesson the workbook covers and no other', () => {
    const last = Math.max(...workbook.map((e) => e.lesson));
    for (let n = 1; n <= last; n += 1) expect(lessonHeading(n)).toMatch(/^[A-Z]/);
    expect([lessonHeading(0), lessonHeading(last + 1), lessonHeading(50)]).toEqual([null, null, null]);
    expect(lessonHeading(11)).toBe('Counting & time');
  });

  it('knows the volume', () => {
    expect([lessonBook(1), lessonBook(25), lessonBook(26), lessonBook(50)]).toEqual([
      'Minna no Nihongo I', 'Minna no Nihongo I', 'Minna no Nihongo II', 'Minna no Nihongo II',
    ]);
  });
});
