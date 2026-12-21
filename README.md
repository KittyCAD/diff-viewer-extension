# Zoo Diff Viewer

Review CAD changes directly on GitHub. Open a model in a repository, inspect a commit, or compare revisions in a pull request’s **Files changed** tab. The extension supports both the new and classic GitHub diff layouts.

## Install in Chrome

Open [Zoo Diff Viewer on the Chrome Web Store][store] and select **Add to Chrome**.

### Manual installation from a ZIP

1. Open [GitHub Releases](https://github.com/KittyCAD/diff-viewer-extension/releases/latest) and download the `zoo-diff-viewer-extension_*.zip` asset. The source archives do not contain a built extension.
2. Extract the ZIP to a folder you can keep on your computer.
3. Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose the folder containing `manifest.json`.

For an unpacked update, replace the files in that folder, click **Reload** on the extension card, and refresh GitHub.

## Connect GitHub and Zoo

Open **Zoo Diff Viewer** from Chrome’s Extensions menu. Save each token separately.

- **GitHub** — Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) for the repositories you want to review. Give it read access to [Contents](https://docs.github.com/en/rest/repos/contents#get-repository-content) and [Pull requests](https://docs.github.com/en/rest/pulls/pulls#list-pull-requests-files).
- **Zoo** — Create an API token in [Zoo Developer Settings](https://zoo.dev/account/developer).

Chrome stores the tokens in the extension’s local storage. When a preview loads, the extension downloads the model from GitHub. It reads OBJ files locally and sends other supported models to the Zoo API for conversion or comparison. This also applies to private repositories. Only enable access for models you can share with Zoo.

## Compare models

Try the [sample pull request](https://github.com/KittyCAD/diff-samples/pull/2/files). Scroll to a changed STEP, OBJ, or STL file. Use the package and code icons to switch between the 3D preview and GitHub’s source diff.

### 2-up

Compare the previous revision on the left with the new revision on the right. Rotate or zoom each model independently. Select **Recenter** to reset both views.

![Two revisions of a model shown side by side](public/diff-viewer-2-up.jpg)

### Combined (experimental)

Select **Combined** to see both revisions in one view. For modified STEP files, toggle **Old** (red), **Unchanged** (gray), and **New** (green) to isolate surface patches. These show where the model boundary changed. They do not measure added or removed volume.

Both views use one Zoo comparison when the revisions have matching units and the multipart request fits within 25 MB. Switching views or toggling groups makes no additional requests.

![Combined view highlighting added and removed geometry](public/diff-viewer-combined.jpg)

For other formats or when comparison is unsupported, Combined compares meshes in a background worker. Toggle **Additions**, **Deletions**, and **Unchanged** to isolate changes. Complex models can time out or show artifacts. Switch back to **2-up** to cancel the comparison. For assemblies, the preview may show only the first mesh. Check the complete model in your CAD tool.

The extension recognizes `.step`, `.stp`, `.obj`, `.stl`, `.sldprt`, `.fbx`, `.gltf`, and `.ply`.

## Develop locally

Use the Node version in `.nvmrc` and the repository’s pinned Yarn 3 release.

```sh
yarn install --immutable
yarn build
```

Load the `build` directory as an unpacked extension. Use `yarn start` for development, `yarn test --run` for unit tests, and `yarn e2e` to build and run the Chromium tests. Authenticated tests read `GITHUB_TOKEN` and `KITTYCAD_TOKEN` (the Zoo API token) from the environment.

## Release a new version

1. Start from an up-to-date `main` on a new branch. Replace `x.y.z` with the next semantic version, without the `v` prefix.

   ```sh
   VERSION=x.y.z npm run bump
   ```

2. Commit the changes to `package.json` and `manifest.json` in a pull request. Confirm both versions match, wait for CI, and merge the PR.
3. Create and publish a GitHub release with both the tag and release title set to `vx.y.z`. Target the merged version bump commit.
4. Check that the [release workflow](.github/workflows/ci.yml) built and tested the extension, attached the ZIP to the GitHub release, and submitted it to the Chrome Web Store. Verify the version on the [store listing][store] before announcing availability.

[store]: https://chromewebstore.google.com/detail/zoo-diff-viewer/fcpnjngbbmebhdnjjdamccmllkocabgb
