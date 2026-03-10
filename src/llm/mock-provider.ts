/**
 * Mock LLM provider for testing.
 * Returns configurable responses or echoes input with markers.
 */

import { LLMProvider, LLMMessage, LLMCompletionOptions, LLMResponse } from './provider';

export class MockLLMProvider implements LLMProvider {
  private responses: Map<string, string> = new Map();
  private defaultResponse: string;
  public callHistory: { messages: LLMMessage[]; options?: LLMCompletionOptions }[] = [];

  constructor(defaultResponse?: string) {
    this.defaultResponse = defaultResponse ?? '[Mock LLM response]';
  }

  /**
   * Register a canned response for a given trigger keyword.
   * When a user message contains the keyword, the canned response is returned.
   */
  registerResponse(keyword: string, response: string): void {
    this.responses.set(keyword.toLowerCase(), response);
  }

  /**
   * Register a response handler that transforms the last user message.
   */
  setDefaultResponse(response: string): void {
    this.defaultResponse = response;
  }

  async complete(messages: LLMMessage[], options?: LLMCompletionOptions): Promise<LLMResponse> {
    this.callHistory.push({ messages, options });

    const lastUserMessage = messages.filter(m => m.role === 'user').pop();
    const userContent = lastUserMessage?.content ?? '';

    // Check for keyword matches
    for (const [keyword, response] of this.responses) {
      if (userContent.toLowerCase().includes(keyword)) {
        return {
          content: response,
          finishReason: 'stop',
          usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
        };
      }
    }

    return {
      content: this.defaultResponse,
      finishReason: 'stop',
      usage: { promptTokens: 100, completionTokens: 50, totalTokens: 150 },
    };
  }

  getModelName(): string {
    return 'mock-model';
  }

  getCallCount(): number {
    return this.callHistory.length;
  }

  getLastCall(): { messages: LLMMessage[]; options?: LLMCompletionOptions } | undefined {
    return this.callHistory[this.callHistory.length - 1];
  }

  reset(): void {
    this.callHistory = [];
    this.responses.clear();
  }
}
