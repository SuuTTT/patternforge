export function glicolCapabilities() {
  return {
    engine: "glicol" as const,
    canCompilePercussion: true,
    canParseBackToScore: false,
    canRunAudioInThisMvp: false,
    summary: "stubbed graph compiler; parse and real audio runtime are deferred"
  };
}
