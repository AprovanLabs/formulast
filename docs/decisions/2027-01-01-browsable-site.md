# A browsable site with one shared look

2027-01-01.

## Decision

The site and every widget take their colors and type from `packages/kit/src/ui/tokens.css`: deep blue and yellow on warm paper, set in Bricolage Grotesque. This replaces the earlier rule of plain white pages with hairline rules.

The home page explains the site, offers a live calculator, and groups categories into a few subjects. Hand-picked formulas live in `packages/kit/src/runtime/curation.ts`. Everything else is derived: topics inside a category come from shared tags, and the build stores the leading result of each formula's first example in the index as a preview.

## Why

A visitor should see at once what the site does and be able to try it. Hundreds of formulas need more structure than one long list, and a worked result says more about a formula than its title alone.

## Consequences

Curation never touches formula folders, and picks that a catalog lacks are filled automatically, so adding or removing a formula needs no edit elsewhere. A new category must be given a subject. Previews make the index about a fifth larger. Widget results stay on white so existing custom views keep their contrast.
