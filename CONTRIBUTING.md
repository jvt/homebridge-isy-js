# Contributing

## Testing

Use Node 22, 24 or 26 (`nvm install` picks up 22 from `.nvmrc`), then run `npm ci` and `npm test`. That tests against Homebridge 2. Run `npm run test:homebridge-1` to test the same build against Homebridge 1, and `npm run lint` to check the code with ESLint.

The tests run the built plugin with the real Homebridge and isy-nodejs packages against a simulated ISY on 5.x firmware. HTTP and websocket connections to the ISY are stubbed, so networking is not covered. Skipped tests give the reason in their title.

## Releasing

Publishing a GitHub Release runs `.github/workflows/publish.yml`, which tests the package and publishes it to npm. Prerelease versions such as `0.7.0-beta.1` get the `beta` dist-tag, and stable versions get `latest`.

### For each release

1. Set the new version with `npm version 0.6.1 --no-git-tag-version`, update `CHANGELOG.md`, and merge both to `main`.
2. Publish a GitHub Release from `main` with the tag `v0.6.1`. The workflow fails if the tag is not `v` plus the version in `package.json`.

### Initial setup

1. Create an npm account with two-factor authentication turned on.
2. npm only accepts a trusted publisher for a package that already exists, so publish the first version by hand. Use Node 22, 24 or 26 in a fresh clone of `main`, and do not create a GitHub Release for this version:

   ```sh
   npm ci
   npm test
   npm login
   npm publish
   ```

3. When the next release is ready, open the package settings on npmjs.com and add a [trusted publisher](https://docs.npmjs.com/trusted-publishers) for GitHub Actions: user `jvt`, repository `homebridge-isy-plus`, workflow `publish.yml`, no environment, and `npm publish` allowed. Publish that release within 2 days, or the trusted publisher expires and has to be added again.
4. After that release succeeds, set the package's publishing access to require two-factor authentication and disallow tokens.
