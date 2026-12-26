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

const { generateCoverLetter } = require('../../services/cover-letter-generator/src/generateCoverLetter');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const VALID_JD = `
  We need a full-stack engineer with React and Node.js experience to build
  scalable web applications for our fintech platform.
`;

const VALID_RESUME = {
  name: 'Jane Doe',
  experience: [
    { company: 'TechCorp', role: 'Full Stack Engineer', duration: '2 years' }
  ],
  skills: ['React', 'Node.js', 'PostgreSQL']
};

function makeCoverLetterResponse(overrides = {}) {
  const content = JSON.stringify({
    subject: 'Application for Full Stack Engineer Role',
    greeting: 'Dear Hiring Manager,',
    opening: 'I am excited to apply for the Full Stack Engineer role at your fintech platform.',
    body: 'My two years at TechCorp building React and Node.js applications directly align with your needs.',
    closing: 'I look forward to discussing how I can contribute. Sincerely, Jane Doe',
    fullText: 'Dear Hiring Manager,\n\nI am excited...\n\nMy two years...\n\nSincerely, Jane Doe',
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
describe('generateCoverLetter', () => {
  beforeEach(() => {
    mockCreate.mockReset();
    process.env.OPENAI_API_KEY = 'sk-test-key';
  });

  afterEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  test('returns a cover letter structure for valid inputs', async () => {
    mockCreate.mockResolvedValueOnce(makeCoverLetterResponse());

    const result = await generateCoverLetter(VALID_JD, VALID_RESUME);

    expect(result).toHaveProperty('subject');
    expect(result).toHaveProperty('greeting');
    expect(result).toHaveProperty('opening');
    expect(result).toHaveProperty('body');
    expect(result).toHaveProperty('closing');
    expect(result).toHaveProperty('fullText');

    expect(typeof result.subject).toBe('string');
    expect(typeof result.fullText).toBe('string');
    expect(result.subject.length).toBeGreaterThan(0);
    expect(result.fullText.length).toBeGreaterThan(0);
  });

  test('throws when jobDescription is missing', async () => {
    await expect(generateCoverLetter('', VALID_RESUME)).rejects.toThrow(
      'jobDescription must be a non-empty string'
    );
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test('throws when jobDescription is null', async () => {
    await expect(generateCoverLetter(null, VALID_RESUME)).rejects.toThrow(
      'jobDescription must be a non-empty string'
    );
  });

  test('throws when masterResumeJson is null', async () => {
    await expect(generateCoverLetter(VALID_JD, null)).rejects.toThrow(
      'masterResumeJson must be a non-null object'
    );
  });

  test('throws when masterResumeJson is an array', async () => {
    await expect(generateCoverLetter(VALID_JD, [])).rejects.toThrow(
      'masterResumeJson must be a non-null object'
    );
  });

  test('throws when OPENAI_API_KEY is not set', async () => {
    delete process.env.OPENAI_API_KEY;
    await expect(generateCoverLetter(VALID_JD, VALID_RESUME)).rejects.toThrow(
      /Missing OpenAI API key/
    );
  });

  test('fullText is assembled from parts if model fullText is too short', async () => {
    mockCreate.mockResolvedValueOnce(
      makeCoverLetterResponse({
        fullText: 'Short.'  // too short compared to assembled text
      })
    );

    const result = await generateCoverLetter(VALID_JD, VALID_RESUME);
    // Should reassemble from greeting + opening + body + closing
    expect(result.fullText).toContain(result.greeting.trim());
    expect(result.fullText.length).toBeGreaterThan('Short.'.length);
  });

  test('throws on invalid output — missing required field', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: JSON.stringify({
              subject: 'Test',
              greeting: 'Hello,',
              // opening is missing
              body: 'Body text here.',
              closing: 'Regards,',
              fullText: 'Hello,\n\nBody text here.\n\nRegards,'
            })
          }
        }
      ]
    });

    await expect(generateCoverLetter(VALID_JD, VALID_RESUME)).rejects.toThrow(/Invalid output/);
  });

  test('passes options (company, role, tone, applicantName) to the prompt', async () => {
    mockCreate.mockResolvedValueOnce(makeCoverLetterResponse());

    await generateCoverLetter(VALID_JD, VALID_RESUME, {
      applicantName: 'Jane Doe',
      company: 'FinTech Inc',
      role: 'Full Stack Engineer',
      tone: 'professional'
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: expect.arrayContaining([
          expect.objectContaining({
            role: 'user',
            content: expect.stringContaining('FinTech Inc')
          })
        ])
      })
    );
  });

  test('handles OpenAI API error', async () => {
    const apiError = new Error('Internal Server Error');
    apiError.status = 500;
    mockCreate.mockRejectedValueOnce(apiError);

    await expect(generateCoverLetter(VALID_JD, VALID_RESUME)).rejects.toThrow(
      /OpenAI API error \(500\)/
    );
  });

  test('handles malformed JSON response', async () => {
    mockCreate.mockResolvedValueOnce({
      choices: [{ message: { content: 'not { valid } json' } }]
    });

    await expect(generateCoverLetter(VALID_JD, VALID_RESUME)).rejects.toThrow(
      /Failed to parse model JSON output/
    );
  });
});
