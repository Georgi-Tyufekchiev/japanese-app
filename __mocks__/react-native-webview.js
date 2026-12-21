// Jest stand-in for react-native-webview: a host element that keeps its props, and a ref whose injectJavaScript is
// one shared jest.fn on globalThis.__webViewInject (a module import and jest.requireMock give different copies).
const React = require('react');

if (!globalThis.__webViewInject) globalThis.__webViewInject = jest.fn();

const WebView = React.forwardRef(function MockWebView(props, ref) {
  React.useImperativeHandle(ref, () => ({ injectJavaScript: globalThis.__webViewInject }), []);
  return React.createElement('WebView', props);
});

module.exports = { __esModule: true, WebView, default: WebView };
