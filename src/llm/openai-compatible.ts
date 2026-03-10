/**
 * OpenAI-compatible LLM provider.
 * Works with OpenAI, Azure OpenAI, local models (Ollama, vLLM), and other compatible APIs.
 */

import { LLMProvider, LLMMessage, LLMCompletionOptions, LLMResponse } from './provider';

export interface OpenAICompatibleConfig {
  apiKey: string;
  baseUrl?: string;
  model?: string;
  defaultTemperature?: number;
  defaultMaxTokens?: number;
  headers?: Record<string, string>;
}

export class OpenAICompatibleProvider implements LLMProvider {
  private config: Required<OpenAICompatibleConfig>;

  constructor(config: OpenAICompatibleConfig) {
    this.config = {
      apiKey: config.apiKey,
      baseUrl: config.baseUrl ?? 'https://api.openai.com/v1',
      model: config.model ?? 'gpt-4',
      defaultTemperature: config.defaultTemperature ?? 0.3,
      defaultMaxTokens: config.defaultMaxTokens ?? 4096,
      headers: config.headers ?? {},
    };
  }

  async complete(messages: LLMMessage[], options?: LLMCompletionOptions): Promise<LLMResponse> {
    const url = `${this.config.baseUrl}/chat/completions`;

    const body = {
      model: this.config.model,
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      temperature: options?.temperature ?? this.config.defaultTemperature,
      max_tokens: options?.maxTokens ?? this.config.defaultMaxTokens,
      top_p: options?.topP,
      stop: options?.stop,
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`,
        ...this.config.headers,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`LLM API error (${response.status}): ${errorText}`);
    }

    const data = await response.json() as {
      choices: Array<{ message: { content: string }; finish_reason: string }>;
      usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
    };

    const choice = data.choices?.[0];
    if (!choice) {
      throw new Error('No response from LLM API');
    }

    return {
      content: choice.message.content,
      finishReason: choice.finish_reason,
      usage: data.usage ? {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens,
      } : undefined,
    };
  }

  getModelName(): string {
    return this.config.model;
  }
}
