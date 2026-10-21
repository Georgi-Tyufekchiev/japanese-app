import { gridObstacles, placeStrokeLabels, samplePath, type Point } from '../strokeLabels';

function minDistance(point: Point, others: Point[]): number {
  return Math.min(...others.map((p) => Math.hypot(p[0] - point[0], p[1] - point[1])));
}

describe('samplePath', () => {
  it('follows relative cubics from the moveto', () => {
    const points = samplePath('M10,20c0,0,10,0,10,0c0,0,0,10,0,10');
    expect(points[0]).toEqual([10, 20]);
    expect(points[points.length - 1][0]).toBeCloseTo(20);
    expect(points[points.length - 1][1]).toBeCloseTo(30);
  });

  it('handles negative numbers without separators and the S shorthand', () => {
    const points = samplePath('M50,50c-5-5-10-5-10,0s5,10,10,10');
    const last = points[points.length - 1];
    expect(last[0]).toBeCloseTo(50);
    expect(last[1]).toBeCloseTo(60);
  });

  it('handles absolute lines and implicit linetos after a moveto', () => {
    expect(samplePath('M0,0 10,0 L10,10')).toEqual([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
  });
});

describe('placeStrokeLabels', () => {
  // 書's first five strokes: four stacked horizontals crowd their start points.
  const paths = [
    'M30.74,20.63c2.01,0.49,3.84,0.58,5.91,0.39c9.45-0.89,28.54-2.97,37.54-3.64c2.92-0.22,4.18,1.24,3.66,3.55c-0.4,1.76-2.56,9.62-3.88,16.56',
    'M11.89,32.34c3.17,0.66,5.87,0.47,9.58,0.19c20.16-1.52,48.41-3.9,67.91-4.64c4.08-0.16,7.07,0.26,8.91,0.59',
    'M29.86,41.38c1.64,0.49,3.39,0.52,4.84,0.44c9.67-0.57,27.55-2.07,37.43-2.85c1.93-0.15,3.14-0.08,4.59,0.07',
    'M52.69,9.52c0.89,0.89,1.42,2.23,1.42,3.48c0,9.75-0.02,46.12-0.03,51.75',
  ];
  const starts: Point[] = [
    [30.74, 20.63],
    [11.89, 32.34],
    [29.86, 41.38],
    [52.69, 9.52],
  ];
  const labels = placeStrokeLabels(paths, starts, { box: 109, obstacles: gridObstacles(109) }) as Point[];
  const ink = paths.flatMap(samplePath);

  it('keeps every label near its stroke start and inside the box', () => {
    labels.forEach((label, index) => {
      expect(minDistance(label, [starts[index]])).toBeLessThanOrEqual(11.01);
      expect(label[0]).toBeGreaterThanOrEqual(5);
      expect(label[1]).toBeGreaterThanOrEqual(5);
      expect(label[0]).toBeLessThanOrEqual(104);
      expect(label[1]).toBeLessThanOrEqual(104);
    });
  });

  it('keeps labels off the strokes and apart from each other', () => {
    labels.forEach((label, index) => {
      expect(minDistance(label, ink)).toBeGreaterThan(3);
      const others = labels.filter((_, j) => j !== index);
      expect(minDistance(label, others)).toBeGreaterThan(6);
    });
  });

  it('returns null where there is no start and no path', () => {
    expect(placeStrokeLabels([''], [null], { box: 109 })).toEqual([null]);
  });
});
