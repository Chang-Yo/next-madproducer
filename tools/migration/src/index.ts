export const migrationToolStatus = "not-implemented" as const;

if (import.meta.url === `file://${process.argv[1]}`) {
  console.info("Migration tool scaffold is ready; no legacy data has been read or written.");
}
