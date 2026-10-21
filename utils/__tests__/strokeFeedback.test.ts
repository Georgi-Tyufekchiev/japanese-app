import { analyseStrokes, describeFeedback, resample } from '../strokeFeedback';
import type { Point } from '../strokeLabels';

// KanjiVG reference strokes.
const 十 = [
  'M11.88,50.98c3.18,0.89,6.62,0.61,9.87,0.35c19.92-1.58,45.23-4.76,63.38-5.82c3.85-0.23,7.23-0.07,11,0.56',
  'M52.22,11.63c1.4,1.4,2.2,3.96,2.2,6.26c0,1.13-0.03,51.22-0.19,73.41c-0.03,3.96-0.06,6.83-0.08,8.08',
];
const 川 = [
  'M27.22,25.68c0.91,1.57,1.18,3.45,1.19,5.37C28.5,43.5,28.5,69,17.39,84.15',
  'M53.75,23.63c0.94,0.94,1.41,2.37,1.41,3.9c0,0.58-0.01,28.48-0.08,41.71c-0.02,3.31-0.04,5.74-0.06,6.63',
  'M85.56,15.63c1.09,1.09,1.76,2.62,1.76,4.25c0,0.74,0.23,46.86,0.09,66.12c-0.03,4.31-0.06,7.61-0.09,8.63',
];
const 木 = [
  'M19.5,39.86c2.45,0.57,5.23,0.8,8.04,0.57C40.75,39.38,63,36.5,79.78,36.15c2.8-0.06,4.54,0.1,7.34,0.5',
  'M51.75,10.5c1.19,1.19,2,3,2,5c0,8.65,0,55.15-0.14,74.75c-0.03,4.19-0.07,7.15-0.11,8.25',
  'M50.75,39.5c0,1.12-0.61,2.44-1.42,3.95C41.75,57.5,26.7,73.93,15.75,80.25',
  'M54.5,39c4.62,6,23,25.75,31.76,34.61c2.27,2.29,4.61,4.39,7.49,5.64',
];

/** A hand-drawn-looking straight stroke with a little wobble. */
function line(from: Point, to: Point, wobble = 0.8): Point[] {
  return Array.from({ length: 12 }, (_, i) => {
    const t = i / 11;
    return [from[0] + (to[0] - from[0]) * t + Math.sin(i * 1.7) * wobble, from[1] + (to[1] - from[1]) * t + Math.cos(i * 2.3) * wobble] as Point;
  });
}

// A decent 十: horizontal then vertical, a little short, tilted and off-centre.
const goodHorizontal = line([20, 58], [88, 54]);
const goodVertical = line([56, 24], [55, 98]);

describe('resample', () => {
  it('spaces points evenly and keeps the ends', () => {
    const points = resample(
      [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      5,
    );
    expect(points).toHaveLength(5);
    expect(points[0]).toEqual([0, 0]);
    expect(points[2][0]).toBeCloseTo(10);
    expect(points[2][1]).toBeCloseTo(0);
    expect(points[4]).toEqual([10, 10]);
  });
});

describe('analyseStrokes', () => {
  it('accepts imperfect but correct writing: shorter, tilted, smaller and off-centre', () => {
    expect(analyseStrokes([goodHorizontal, goodVertical], 十).issues).toEqual([]);
    // Written small in a corner of the canvas.
    const small = [goodHorizontal, goodVertical].map((s) => s.map(([x, y]) => [x * 0.4 + 5, y * 0.4 + 60] as Point));
    expect(analyseStrokes(small, 十).issues).toEqual([]);
  });

  it('flags a stroke drawn backwards', () => {
    const feedback = analyseStrokes([[...goodHorizontal].reverse(), goodVertical], 十);
    expect(feedback.issues).toEqual([{ kind: 'reversed', drawn: 0, reference: 0 }]);
    expect(describeFeedback(feedback)).toEqual({ text: 'Stroke 1 looks backwards: it starts at the dot.', ok: false });
  });

  it('flags strokes written in a different order', () => {
    const feedback = analyseStrokes([goodVertical, goodHorizontal], 十);
    expect(feedback.issues.filter((i) => i.kind === 'order')).toEqual(
      expect.arrayContaining([{ kind: 'order', drawn: 0, reference: 1 }]),
    );
  });

  it('accepts a correct 川 and 木 drawn freehand', () => {
    const river = [line([28, 28], [19, 82]), line([54, 26], [54, 76]), line([86, 18], [86, 92])];
    expect(analyseStrokes(river, 川).issues).toEqual([]);
    const tree = [line([21, 41], [86, 37]), line([53, 13], [53, 96]), line([51, 42], [17, 79]), line([56, 41], [92, 78])];
    expect(analyseStrokes(tree, 木).issues).toEqual([]);
  });

  it('ignores direction for dots and only judges clear matches when counts differ', () => {
    // One stroke missing: no order check, but a clearly reversed stroke is still reported.
    const feedback = analyseStrokes([line([53, 96], [53, 13])], 木);
    expect(feedback.orderChecked).toBe(false);
    expect(feedback.issues).toEqual([{ kind: 'reversed', drawn: 0, reference: 1 }]);
  });

  it('gives one general hint when most strokes are out of order', () => {
    const tree = [line([56, 41], [92, 78]), line([51, 42], [17, 79]), line([53, 13], [53, 96]), line([21, 41], [86, 37])];
    const feedback = analyseStrokes(tree, 木);
    expect(feedback.orderLooksDifferent).toBe(true);
    expect(feedback.issues.every((i) => i.kind !== 'order')).toBe(true);
    expect(describeFeedback(feedback).text).toMatch(/order looks different/);
  });

  it('is quiet when there is nothing to compare', () => {
    expect(analyseStrokes([], 十).issues).toEqual([]);
    expect(describeFeedback(analyseStrokes([goodHorizontal, goodVertical], 十))).toEqual({
      text: 'Stroke order and directions look right.',
      ok: true,
    });
  });
});
