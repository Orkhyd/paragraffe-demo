import { resolve } from "node:path";
import { MAX_PARAGRAPH_WORDS } from "../shared/scoring";
import type { ConfigResponse } from "../shared/types";
import { LLM_PROVIDERS, type LlmConfig, type LlmProvider } from "./coaching/llm";
import { type AstraConfig, DEFAULT_ASTRA_MODEL } from "./speech/astra";
import type { AzureCredentials } from "./speech/azure";

export type Environment = Record<string, string | undefined>;

export interface ServerConfig {
  azure: AzureCredentials | null;
  astra: AstraConfig | null;
  llm: LlmConfig | null;
  dataDir: string;
  publicConfig: ConfigResponse;
}

const KEY_NAMES: Readonly<Record<LlmProvider, string>> = {
  anthropic: "ANTHROPIC_API_KEY",
  gemini: "GEMINI_API_KEY",
  openai: "OPENAI_API_KEY",
};

function read(env: Environment, name: string): string {
  return env[name]?.trim() ?? "";
}

function readAzure(env: Environment): AzureCredentials | null {
  const key = read(env, "AZURE_SPEECH_KEY");
  const region = read(env, "AZURE_SPEECH_REGION")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  const isForcedDemo = read(env, "PARAGRAFFE_ENGINE").toLowerCase() === "demo";
  return key && region && !isForcedDemo ? { key, region } : null;
}

function readLlm(env: Environment): LlmConfig | null {
  const preferred = read(env, "LLM_PROVIDER").toLowerCase();
  const provider = LLM_PROVIDERS.toSorted(
    (left, right) => Number(right === preferred) - Number(left === preferred),
  ).find((name) => read(env, KEY_NAMES[name]));
  if (!provider) return null;
  return {
    provider,
    apiKey: read(env, KEY_NAMES[provider]),
    model: read(env, "LLM_MODEL") || undefined,
  };
}

function readAstra(env: Environment): AstraConfig | null {
  const apiKey = read(env, "OPENAI_API_KEY");
  if (!apiKey) return null;
  return {
    apiKey,
    model: read(env, "ASTRA_MODEL") || DEFAULT_ASTRA_MODEL,
  };
}

export function readConfig(env: Environment, dataDir?: string): ServerConfig {
  const azure = readAzure(env);
  const astra = readAstra(env);
  const llm = readLlm(env);
  return {
    azure,
    astra,
    llm,
    dataDir: resolve(dataDir ?? (read(env, "DATA_DIR") || "./data")),
    publicConfig: {
      engine: azure ? "azure" : "demo",
      azureConfigured: azure !== null,
      llmConfigured: llm !== null,
      astraConfigured: astra !== null,
      maxWords: MAX_PARAGRAPH_WORDS,
      defaultAccent: "en-US",
    },
  };
}
