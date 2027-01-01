/** @internal Writes the VTIMEZONE lines for a zone once the zone rules are loaded. */
export const zoneBlocks: { write: (zone: string) => string[] } = { write: () => [] };
