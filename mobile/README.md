# Recipe Box for iPhone

An [Expo](https://docs.expo.dev) app that shows the same books and recipes as the
website. It signs in with the same account and reads from `/api/mobile` on the site.

Scaling, gram conversion and step amounts come straight from the website's code in
`../src/lib` (imported as `@/lib/…`), so both always give the same answers. The app's
own code is in `src/` (imported as `~/…`). Keep anything it imports from `@/lib` free
of server code.

## Run it on a Mac

Needs Xcode. From this folder:

```
npm install
npm run ios                  # simulator
npm run ios -- --device      # a connected iPhone
```

It talks to the live site. To use a local one, start the website with `npm run dev` in
the main folder and set `EXPO_PUBLIC_SITE_URL=http://localhost:3000`. Google sign-in
needs that address among the Google client's redirect links.

## Put it on TestFlight

Needs an Expo account and an Apple Developer membership. Expo builds and signs it.

```
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

## Tests

`npm test` starts the app against a pretend site and uses it like a person would. It needs
no Mac, simulator or connection. Tests named `KNOWN BUG` describe what should happen and
are expected to fail; once you fix one, change its `it.failing` to `it`.

## Good to know

- Recipes you've opened are saved on the phone and still show without a connection.
- `/api/mobile` has to keep working for copies of the app already installed. Add to its
  answers, but don't rename or remove anything (see `../src/lib/app-api-types.ts`).
- `npm run web` previews the screens in a browser. Requests to the site are blocked
  there unless the browser's cross-origin checks are off.
