# wings-web 0.0.1

Wings helpers for permissions, request arguments and response envelopes.

`permits(verified, permission, now_ms)` checks an already authenticated `Principal` with a subject, expiry in Unix milliseconds and a JSON object of boolean permissions. Never trust a principal supplied by the request itself.

`arguments(input, names)` builds a positional JSON array in the requested order or returns `null` if a required field is missing. `response(status, data)` accepts 200 through 599 and returns a JSON object. It does not set transport status, headers or routes.

## HTTP starter

From this checkout run `wings init api --template ./templates/api`, then `wings run api -- --http 127.0.0.1:8080`. The [starter](templates/api/README.md) has no dependencies. Import the library separately when needed.

## Use with Wings 0.0.6

From an application, set `COMMIT` to a reviewed 40-character commit from this repository. See the [example](examples/check/main.wings) for imports.

```sh
wings fetch . --add web "https://github.com/wings-lang/wings-web/archive/$COMMIT.tar.gz"
wings fetch . --vendor
wings check . --frozen
```

To check this checkout locally, run the following from its root. Expect `{"reply":true}`.

```sh
wings check .
echo '{"message":"check","args":[]}' | wings run examples/check
```
