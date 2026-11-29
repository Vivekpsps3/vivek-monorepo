# Leaflet DOM adaptation

`leaflet.mjs` is the vendored Leaflet ES module. Its license ships with the source.
 The SVG capability probe and radio controls
construct elements directly. Labels, string popup content, scale text, and icon
strings use `textContent`; rich popup/icon content must be supplied as DOM elements.
The application renders attribution and zoom buttons as Angular templates.

Keep rendering compatible with Trusted Types and use DOM nodes for rich content.
The map smoke test must exercise tiles, zero coordinates, markers, popup labels,
keyboard zoom, attribution, failed tiles, retry, and route teardown under the real
suite Content Security Policy.
