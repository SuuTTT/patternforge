import type { ScoreLayer, ScoreProject } from "./index";

export type EngineCapabilities = {
  engine: ScoreLayer["engine"];
  canCompile: boolean;
  canParse: boolean;
  canEvaluate: boolean;
  supportsVelocity: boolean;
  supportsGain: boolean;
};

export type PartialScore = {
  layers: ScoreLayer[];
  warnings: string[];
};

export type ParseError = {
  ok: false;
  message: string;
  line?: number;
};

export type ParseSuccess = {
  ok: true;
  score: PartialScore;
};

export type EngineParseResult = ParseSuccess | ParseError;

export type EngineEvaluation = {
  status: "running" | "stopped";
  engine: ScoreLayer["engine"];
  codeHash: string;
  evaluatedAt: string;
  warnings: string[];
};

export type EngineAdapter = {
  readonly id: ScoreLayer["engine"];
  readonly capabilities: EngineCapabilities;
  compile(project: ScoreProject, layerIds?: string[]): { engine: ScoreLayer["engine"]; code: string; warnings: string[] };
  parse(code: string): EngineParseResult;
  evaluate(code: string): EngineEvaluation;
  stop(): EngineEvaluation;
};
