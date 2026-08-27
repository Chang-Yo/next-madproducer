export const translationWorkerStatus = "not-implemented" as const;

if (import.meta.url === `file://${process.argv[1]}`) {
  console.info("Translation worker scaffold is ready; provider integration is not implemented.");
}
