# Bundled fonts

Latin subsets, retrieved 2026-12-23 from the @fontsource-variable packages on npm and otherwise
unmodified. Each family is under the SIL OFL 1.1; see licenses/. Text in other scripts falls back
to the system font.

| File | Used for | Bytes | SHA-256 |
| --- | --- | --- | --- |
| bricolage-grotesque.woff2 | headings, buttons and big room text | 77836 | `c85c2f55d133d94342abacbf91eaff0c57422b626e2f62c34bdd45b3c19c16a5` |
| geist.woff2 | all other text | 29400 | `19f9c92546aa300c312235e3125af1b81394d8db9a4bc4a425cd5b641d2d54e1` |
| geist-mono.woff2 | codes and tokens | 23128 | `684ad5b531f81d43c1e8c7038262d5db7cdc1f68006e04d6c7769efa8d33c8cc` |

A page transfers at most these three files, 130,364 bytes, from this instance; the build never
asks Google Fonts. `e2e/screens.e2e.ts` checks the sizes and that all three load.

## Updating

1. `npm pack @fontsource-variable/<family>` in an empty directory and unpack it.
2. Copy `files/<family>-latin-wght-normal.woff2` here under the name above, unchanged, and its
   `LICENSE` to `licenses/<family>-OFL.txt`.
3. Update this table (`sha256sum *.woff2`, `wc -c *.woff2`), the weight range in
   `src/app/layout.tsx` and the sizes in the test, then run `pnpm build` and the test.
