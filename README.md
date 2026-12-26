# wings-web 0.0.2

Wings library for server-side web applications across full-page SSR (Mode B), htmx/SSE fragments (Mode B+), and stateful LiveViews (Mode C).

## Exports

- `@web` (`src/lib.wings`): `Principal`, `permits`, `arguments`, `response`.
- `@web/html` (`src/html.wings`): `Html` type separated from raw `str`, context-aware `escape_text` / `escape_attr`, `safe_url` scheme validation, composable `el` / `void_el` / `text` / `fragment` / `link` / `document` builders.
- `@web/http` (`src/http.wings`): bounded incremental HTTP/1.1 request parser (`MAX_HEADER_BYTES = 8192`, `MAX_BODY_BYTES = 4096`, rejects `Transfer-Encoding`), form/cookie/path helpers, `is_htmx_request`, and response builders (`html_response`, `redirect_303`, `sse_headers`, `ws_upgrade_response`, `js_response`, `text_response`).
- `@web/session` (`src/session.wings`): independent `SessionStore` actor, `check_csrf`, `check_origin`, `session_cookie_header`.
- `@web/sse` (`src/sse.wings`): `format_event`, `comment_frame`, and bounded single-slot latest-snapshot coalescing (`SsePending`, `sse_enqueue`, `sse_on_written`).
- `@web/ws` (`src/ws.wings`): pure Wings RFC 6455 handshake (`sha1`, `accept_key`) and masked/unmasked frame codec (`decode_client_frame`, `encode_text`, `encode_pong`, `encode_close`).
- `@web/live` (`src/live.wings`): component-level patch encoding (`replace`, `append`, `remove`, `reset`) and declared browser event parsing (`parse_event`).
- `client/wings-live.js`: lightweight browser client with SSE instance/version guards and LiveView patch/reconnect handling.

## HTTP starter

From this checkout run `wings init api --template ./templates/api`, then `wings run api -- --http 127.0.0.1:8080`. The [starter](templates/api/README.md) has no dependencies. Import the library separately when needed.

## Verify locally

```sh
wings check .
wings test examples/check/ssr_tests.wings
echo '{"message":"check","args":[]}' | wings run examples/check
node client/wings-live.test.mjs
```
