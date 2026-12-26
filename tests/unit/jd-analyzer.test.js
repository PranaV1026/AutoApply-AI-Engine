'use strict';

// ---------------------------------------------------------------------------
// Mock OpenAI before requiring the module under test
// ---------------------------------------------------------------------------
jest.mock('openai', () => {
  const mockCreate = jest.fn();

  const MockOpenAI = jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: mockCreate
      }
    }
  }));

  MockOpenAI._mockCreate = mockCreate;
  return MockOpenAI;
});

const OpenAI = require('openai');
const mockCreate = OpenAI._mockCreate;

const { analyzeJobDescription } = require('../../services/jd-analyzer/src/analyzeJobDescription');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const VALID_JD = `
  We are looking for a senior Node.js backend engineer with experience in
  PostgreSQL, Redis, and AWS. You will design REST APIs and lead a team of
  three engineers.
`;

function makeSuccessResponse(overrides = {}) {
  const content = JSON.stringify({
    skills: ['API design', 'system design', 'team leadership'],
    tools: ['Node.js', 'PostgreSQL', 'Redis', 'AWS'],
    experienceLevel: 'senior',
    keywords: ['backend', 'REST', 'Node.js', 'PostgreSQL'],
    ...overrides
  });

  return {
    choices: [
      {
        message: { content }
      }
    ]
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('analyzeJobDescription', () => {
  beforeEach(() => {
    mockCreate.mockReset();
    process.env.OPENAI_API_KEY = 'sk-test-key';
  });

  afterEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  test('returns structured output for a valid job description', async () => {
    mockCreate.mockResolvedValueOnce(makeSuccessResponse());

    const result = await analyzeJobDescription(VALID_JD);

    expect(result).toHaveProperty('skills');
    expect(result).toHaveProperty('tools');
    expect(result).toHaveProperty('experienceLevel');
    expect(result).toHaveProperty('keywords');
    expect(Array.isArray(result.skills)).toBe(true);
    expect(Array.isArray(result.tools)).toBe(true);
    expect(Array.isArray(result.keywords)).toBe(true);
    expect(typeof result.experienceLevel).toBe('string');
  });

  test('throws when jobDescription is an empty string', async () => {
    await expect(analyzeJobDescription('')).rejects.toThrow(
      'jobDescription must be a non-empty string'
    );
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test('throws when jobDescription is null', async () => {
    await expect(analyzeJobDescription(null)).rejects.toThrow(
      'jobDescription must be a non-empty string'
    );
  });

  test('validates that skills is a string[]', async () => {
    mockCreate.mockResolvedValueOnce(
      makeSuccessResponse({ skills: [42, true] })
    );

    await expect(analyzeJobDescription(VALID_JD)).rejects.toThrow(/Invalid output/);
  });

  test('validates that tools is a string[]', async () => {
    mockCreate.mockResolvedValueOnce(
      makeSuccessResponse({ tools: [{}] })
    );

    await expect(analyzeJobDescription(VALID_JD)).rejects.toThrow(/Invalid output/);
  });

  test('validates that experienceLevel is a string', async () => {
    mockCreate.mockResolvedValueOnce(
      makeSuccessResponse({ experienceLevel: 123 })
    );

    await expect(analyzeJobDescription(VALID_JD)).rejects.toThrow(/Invalid output/);
  });

  test('handles OpenAI API error (with status code)', async () => {
    const apiError = new Error('Rate limit exceeded');
    apiError.status = 429;
    mockCreate.mockRejectedValueOnce(apiError);

    await expect(analyzeJobDescription(VALID_JD)).rejects.toThrow(/OpenAI API error \(429\)/);
  });

  test('handles malformed JSON in model response', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: 'not valid json {{{}' } }]
    });

    await expect(analyzeJobDescription(VALID_JD)).rejects.toThrow(
      /Failed to parse model JSON output/
    );
  });

  test('throws when response has no content', async () => {
    mockCreate.mockResolvedValueOnce({ choices: [{ message: { content: null } }] });
    await expect(analyzeJobDescription(VALID_JD)).rejects.toThrow(
      /did not include message content/
    );
  });

  test('passes apiKey and model options to OpenAI', async () => {
    mockCreate.mockResolvedValueOnce(makeSuccessResponse());

    await analyzeJobDescription(VALID_JD, {
      apiKey: 'sk-custom-key',
      model: 'gpt-4o'
    });

    expect(OpenAI).toHaveBeenCalledWith({ apiKey: 'sk-custom-key', timeout: 25000, maxRetries: 0 });
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gpt-4o' })
    );
  });

  test('de-duplicates and trims skills in output', async () => {
    mockCreate.mockResolvedValueOnce(
      makeSuccessResponse({ skills: ['  Node.js  ', 'Node.js', 'REST API'] })
    );

    const result = await analyzeJobDescription(VALID_JD);
    const unique = [...new Set(result.skills)];
    expect(result.skills).toEqual(unique);
    expect(result.skills.every((s) => s === s.trim())).toBe(true);
  });
});
