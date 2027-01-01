# Dependent fields as data

2027-01-01

## Decision

A field may declare `when` it applies and how it `follows` one choice. A formula may declare a moving `headline` and a `solve` group. All four are plain data in the definition.

## Why

Authors were writing custom views to hide empty outputs, switch units, and move the headline. Those views helped only people on the site, left the form unchanged, and told agents nothing. Declared data reaches the form, validation, checks, and MCP schemas alike.

## Consequences

Conditions compare values for equality and a field follows a single input. Anything richer still needs separate fields or a custom view. Schemas for agents carry the widest bounds and explain the cases in words. An input that doesn't apply is ignored, so a form or link may keep stale values in hidden fields.
