/**
 * Renders Tama's basket poses and Yuki for the widget (docs/widgets.md) from the app's own drawings
 * (components/garden/Tama.tsx, Gifts.tsx) to PNGs in targets/widget/art/, light and dark.
 * Run with `npm run widget:art` after changing those drawings; not part of `npm test`.
 */
const fs = require('fs');
const path = require('path');

const React = require('react');

// react-native-svg's elements as plain SVG, so react-dom can write them out.
jest.mock('react-native-svg', () => {
  const React = require('react');
  const element = (tag) =>
    function SvgElement({ children, accessibilityLabel, accessible, ...props }) {
      return React.createElement(tag, props, children);
    };
  const Svg = ({ children, accessibilityLabel, accessible, ...props }) =>
    React.createElement('svg', { xmlns: 'http://www.w3.org/2000/svg', ...props }, children);
  return {
    __esModule: true,
    default: Svg,
    Circle: element('circle'),
    Ellipse: element('ellipse'),
    G: element('g'),
    Path: element('path'),
    Rect: element('rect'),
    Text: element('text'),
  };
});

jest.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ isDark: globalThis.__widgetArtDark === true }) }));

const { renderToStaticMarkup } = require('react-dom/server');
const sharp = require('sharp');

const { gardenColors } = require('@/constants/theme');
const { useTheme } = require('@/hooks/useTheme');
const { GiftIcon } = require('@/components/garden/Gifts');
const { TamaBasket } = require('@/components/garden/Tama');
const { TamaTraveller, YukiAsleep, YukiTrotting } = require('@/components/garden/Traveller');
const Svg = require('react-native-svg').default;

const OUT = path.join(__dirname, '..', '..', 'targets', 'widget', 'art');
/** Drawn at @3x of the largest size the widget shows them. */
const TAMA_WIDTH = 3 * 120;
const YUKI_HEIGHT = 3 * 72;
const ROAD_HEIGHT = 3 * 64;

/** One of the Traveller drawings in its box ([x, y, width, height]), `height` pixels tall. */
function Drawing({ Figure, box, height }) {
  const p = gardenColors(useTheme().isDark);
  const [x, y, w, h] = box;
  return React.createElement(
    Svg,
    { width: Math.round((height * w) / h), height, viewBox: `${x} ${y} ${w} ${h}` },
    React.createElement(Figure, { p }),
  );
}

/** The <svg> alone (TamaBasket wraps it in an Animated.View for the breathing). */
function svgOf(element) {
  const markup = renderToStaticMarkup(element);
  const svg = markup.slice(markup.indexOf('<svg'), markup.lastIndexOf('</svg>') + '</svg>'.length);
  if (!svg.startsWith('<svg')) throw new Error('No <svg> in the markup');
  return svg;
}

/** The Home Screen picture: the garden's bright daytime colours, in dark mode too (the learner's choice). */
async function write(name, element) {
  globalThis.__widgetArtDark = false;
  await sharp(Buffer.from(svgOf(element))).png({ compressionLevel: 9 }).toFile(path.join(OUT, `${name}.png`));
}

/** A drawing as a PNG, in the garden's daytime colours. */
function png(element) {
  globalThis.__widgetArtDark = false;
  return sharp(Buffer.from(svgOf(element))).ensureAlpha().png().toBuffer();
}

/**
 * Yuki with an ink outline `radius` pixels wide, like Tama's. Yuki is drawn without one, which is fine in colour,
 * but as a Lock Screen mask an orange dog with no outline is a shapeless grey blob.
 */
async function outlined(element, radius) {
  const drawing = await png(element);
  const silhouette = await sharp(drawing).extractChannel('alpha').threshold(8).dilate(radius).png().toBuffer();
  const { width, height } = await sharp(drawing).metadata();
  const ink = gardenColors(false).catInk;
  const ring = await sharp({ create: { width, height, channels: 3, background: ink } }).joinChannel(silhouette).png().toBuffer();
  return sharp(ring).composite([{ input: drawing }]).png().toBuffer();
}

/**
 * Tama's basket with Yuki curled up against it (asleep) or sitting beside it, as one picture: the Lock Screen's
 * rectangle has no room for two pictures side by side, and a mask can't overlap another one cleanly.
 */
async function homeWithYuki(pose) {
  const basket = await png(React.createElement(TamaBasket, { pose, width: TAMA_WIDTH }));
  const { width, height } = await sharp(basket).metadata();
  const asleep = pose === 'asleep';
  const yuki = asleep
    ? React.createElement(Drawing, { ...SLEEPING_YUKI, height: Math.round(height * 0.42) })
    : React.createElement(GiftIcon, { gift: 'yuki', height: Math.round(height * 0.74) });
  const dog = await outlined(yuki, 6);
  const size = await sharp(dog).metadata();
  // Asleep, Yuki lies against the front of the basket; awake, Yuki sits just beside it.
  const left = width - Math.round(size.width * (asleep ? 0.45 : 0.12));
  return sharp({
    create: { width: left + size.width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: basket, left: 0, top: 0 },
      { input: dog, left, top: height - size.height },
    ])
    .png()
    .toBuffer();
}

/**
 * For the Lock Screen, which tints everything one colour: white with the drawing's lightness in its alpha, so the
 * white fur is solid and bright and the ink (eyes, outlines) shows as gaps, as a white cat looks on a dark screen.
 * Mid tones are lifted a little (the calico patches, Yuki's coat) and dark fills never vanish (the bundle).
 * The widget shows it as a template image.
 */
async function writeMono(name, image) {
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    data[i + 3] = Math.round(data[i + 3] * Math.max(0.28, lum ** 0.8));
    data[i] = data[i + 1] = data[i + 2] = 255;
  }
  await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile(path.join(OUT, `lock-${name}.png`));
}

const ROAD_TAMA = { Figure: TamaTraveller, box: [-40, -70, 90, 72], height: ROAD_HEIGHT };
const ROAD_YUKI = { Figure: YukiTrotting, box: [-32, -52, 72, 54], height: Math.round((ROAD_HEIGHT * 54) / 72) };
// Room around the drawing for the outline.
const SLEEPING_YUKI = { Figure: YukiAsleep, box: [-31, -29, 64, 31] };

test('widget art', async () => {
  // react-dom doesn't know the Animated.View around the <svg>; that part is cut away anyway.
  const error = console.error;
  jest.spyOn(console, 'error').mockImplementation((message, ...rest) => {
    if (!/incorrect casing|non-boolean attribute/.test(String(message))) error(message, ...rest);
  });
  fs.mkdirSync(OUT, { recursive: true });
  // While Tama is away the widgets show the road, not the basket with the note.
  for (const pose of ['asleep', 'waiting', 'back']) {
    const basket = React.createElement(TamaBasket, { pose, width: TAMA_WIDTH });
    await write(`tama-${pose}`, basket);
    await writeMono(`tama-${pose}`, await png(basket));
    await writeMono(`home-${pose}`, await homeWithYuki(pose));
  }
  await write('yuki', React.createElement(GiftIcon, { gift: 'yuki', height: YUKI_HEIGHT }));
  await write('tama-road', React.createElement(Drawing, ROAD_TAMA));
  await write('yuki-road', React.createElement(Drawing, ROAD_YUKI));
  await writeMono('tama-road', await png(React.createElement(Drawing, ROAD_TAMA)));
  await writeMono('yuki-road', await outlined(React.createElement(Drawing, ROAD_YUKI), 5));
  for (const old of ['lock-yuki.png', 'lock-yuki-asleep.png']) fs.rmSync(path.join(OUT, old), { force: true });
  expect(fs.readdirSync(OUT).filter((f) => f.endsWith('.png'))).toHaveLength(14);
}, 60_000);
