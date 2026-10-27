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

/** Light and dark, for the Home Screen. */
async function write(name, element) {
  for (const dark of [false, true]) {
    globalThis.__widgetArtDark = dark;
    const file = path.join(OUT, `${name}${dark ? '-dark' : ''}.png`);
    await sharp(Buffer.from(svgOf(element))).png({ compressionLevel: 9 }).toFile(file);
  }
}

/**
 * For the Lock Screen, which tints everything one colour: white with the drawing's lightness in its alpha, so the
 * white fur is solid and bright and the ink (eyes, outlines) shows as gaps, as a white cat looks on a dark screen.
 * Mid tones are lifted a little (the calico patches, Yuki's coat) and dark fills never vanish (the bundle).
 * The widget shows it as a template image.
 */
async function writeMono(name, element) {
  globalThis.__widgetArtDark = false;
  const { data, info } = await sharp(Buffer.from(svgOf(element))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    data[i + 3] = Math.round(data[i + 3] * Math.max(0.28, lum ** 0.8));
    data[i] = data[i + 1] = data[i + 2] = 255;
  }
  await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile(path.join(OUT, `lock-${name}.png`));
}

const ROAD_TAMA = { Figure: TamaTraveller, box: [-40, -70, 90, 72], height: ROAD_HEIGHT };
const ROAD_YUKI = { Figure: YukiTrotting, box: [-32, -52, 72, 54], height: Math.round((ROAD_HEIGHT * 54) / 72) };
const SLEEPING_YUKI = { Figure: YukiAsleep, box: [-24, -26, 48, 28], height: Math.round(YUKI_HEIGHT * 0.45) };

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
    await writeMono(`tama-${pose}`, basket);
  }
  const yuki = React.createElement(GiftIcon, { gift: 'yuki', height: YUKI_HEIGHT });
  await write('yuki', yuki);
  await writeMono('yuki', yuki);
  await write('tama-road', React.createElement(Drawing, ROAD_TAMA));
  await write('yuki-road', React.createElement(Drawing, ROAD_YUKI));
  await writeMono('tama-road', React.createElement(Drawing, ROAD_TAMA));
  await writeMono('yuki-road', React.createElement(Drawing, ROAD_YUKI));
  await writeMono('yuki-asleep', React.createElement(Drawing, SLEEPING_YUKI));
  expect(fs.readdirSync(OUT).filter((f) => f.endsWith('.png'))).toHaveLength(19);
}, 60_000);
