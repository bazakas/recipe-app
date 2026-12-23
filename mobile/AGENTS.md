# Expo changes every release

Read the docs for the SDK version in `package.json` before writing Expo code:
`https://docs.expo.dev/versions/v<major>.0.0/`. Install packages with
`npx expo install <package>`, which picks versions that fit the SDK.

`ios/` is generated from `app.json`; never edit it. Before finishing, run
`npm run typecheck` and `npm run lint` here.
