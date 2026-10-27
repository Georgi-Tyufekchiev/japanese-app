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

const { TamaBasket } = require('@/components/garden/Tama');
const { GiftIcon } = require('@/components/garden/Gifts');

const OUT = path.join(__dirname, '..', '..', 'targets', 'widget', 'art');
/** Drawn at @3x of the largest size the widget shows them. */
const TAMA_WIDTH = 3 * 120;
const YUKI_HEIGHT = 3 * 72;

/** The <svg> alone (TamaBasket wraps it in an Animated.View for the breathing). */
function svgOf(element) {
  const markup = renderToStaticMarkup(element);
  const svg = markup.slice(markup.indexOf('<svg'), markup.lastIndexOf('</svg>') + '</svg>'.length);
  if (!svg.startsWith('<svg')) throw new Error('No <svg> in the markup');
  return svg;
}

async function write(name, element) {
  for (const dark of [false, true]) {
    globalThis.__widgetArtDark = dark;
    const file = path.join(OUT, `${name}${dark ? '-dark' : ''}.png`);
    await sharp(Buffer.from(svgOf(element))).png({ compressionLevel: 9 }).toFile(file);
  }
}

test('widget art', async () => {
  // react-dom doesn't know the Animated.View around the <svg>; that part is cut away anyway.
  const error = console.error;
  jest.spyOn(console, 'error').mockImplementation((message, ...rest) => {
    if (!/<View \/>|`collapsable`/.test(String(message))) error(message, ...rest);
  });
  fs.mkdirSync(OUT, { recursive: true });
  for (const pose of ['asleep', 'waiting', 'back', 'away']) {
    await write(`tama-${pose}`, React.createElement(TamaBasket, { pose, width: TAMA_WIDTH }));
  }
  await write('yuki', React.createElement(GiftIcon, { gift: 'yuki', height: YUKI_HEIGHT }));
  expect(fs.readdirSync(OUT).filter((f) => f.endsWith('.png'))).toHaveLength(10);
}, 60_000);
