# Publishing & releases

## One-time repo checklist

- `manifest.json` at the repo root is accurate (the directory reads it from the default
  branch HEAD). `id` matches everywhere; `version` is SemVer; `description` is ≤ 250
  characters, ends with a period, contains no emoji and does **not** contain the word
  "Obsidian"; `isDesktopOnly` is `false` (this plugin uses no Node/Electron APIs).
- `versions.json` maps each plugin version to the minimum app version.
- `LICENSE` is present (MIT) and the README explains purpose + usage.

## Cutting a release

The release tag must equal the `version` in `manifest.json` exactly — **no `v` prefix**
(e.g. `0.1.0`, not `v0.1.0`). The release must carry `main.js`, `manifest.json`, and
`styles.css` as individual binary assets (not only inside the source zip).

### Automated (recommended)

`.github/workflows/release.yml` builds and attaches the assets when you push a tag:

```bash
# bump "version" in manifest.json and versions.json first, then:
git commit -am "Release 0.1.0"
git tag 0.1.0
git push origin main --tags
```

### Manual

```bash
npm install
npm run build                       # produces main.js
gh release create 0.1.0 \
  --title "0.1.0" --notes "Initial release" \
  main.js manifest.json styles.css
```

## Submitting to the community directory

The directory uses a developer dashboard (it replaced the old pull request to
`obsidianmd/obsidian-releases`):

1. Make sure a GitHub release exists with a tag equal to the manifest version.
2. Go to `community.obsidian.md`, sign in, and link your GitHub account.
3. Plugins → New plugin → enter the repository URL, agree to the developer policies,
   and submit.
4. The automated review usually completes within minutes; once it passes, the plugin is
   searchable and installable within ~24 hours. Fix any flagged issues by pushing a new
   release with an incremented version.

Future versions are picked up automatically from new GitHub releases — no second
submission needed.
