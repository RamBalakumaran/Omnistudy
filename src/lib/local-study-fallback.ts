type OCRLoggerMessage = {
  progress: number;
};

type OCRWorker = {
  recognize: (
    image: string,
    options?: {
      rotateAuto?: boolean;
    },
  ) => Promise<{
    data: {
      text: string;
    };
  }>;
  setParameters?: (params: Record<string, string>) => Promise<unknown>;
};

type OCRModule = {
  createWorker: (
    langs?: string,
    oem?: number,
    options?: {
      logger?: (message: OCRLoggerMessage) => void;
    },
  ) => Promise<OCRWorker>;
};

type ExtractedImageContext = {
  quality: 'low' | 'medium' | 'high';
  text: string;
  usedPreprocessing: boolean;
};

type CodingTemplate = {
  aliases?: string[];
  explanation: string;
  javaCode: string;
  keywords: string[];
  title: string;
};

export type LocalFallbackRequest = {
  prompt?: string;
  imageBase64?: string | null;
  imageSource?: 'camera' | 'upload' | null;
  voiceTranscript?: string | null;
};

let ocrWorkerPromise: Promise<OCRWorker> | null = null;
let progressListener: ((pct: number) => void) | null = null;

const spellingCorrections: Record<string, string> = {
  fibanacci: 'fibonacci',
  fibanocci: 'fibonacci',
  fibbonacci: 'fibonacci',
  fibonnaci: 'fibonacci',
  fibonnacci: 'fibonacci',
  palindrom: 'palindrome',
};

const codingTemplates: CodingTemplate[] = [
  {
    title: 'Fibonacci series',
    keywords: ['fibonacci'],
    aliases: ['fib', 'fibanacci', 'fibanocci', 'fibbonacci', 'fibonnaci', 'fibonnacci'],
    explanation:
      'The Fibonacci series starts with 0 and 1. Every next term is the sum of the previous two terms.',
    javaCode: [
      'import java.util.Scanner;',
      '',
      'public class Main {',
      '  public static void main(String[] args) {',
      '    Scanner scanner = new Scanner(System.in);',
      '    int n = scanner.nextInt();',
      '    int first = 0;',
      '    int second = 1;',
      '',
      '    for (int index = 0; index < n; index++) {',
      '      System.out.print(first + (index + 1 < n ? " " : ""));',
      '      int next = first + second;',
      '      first = second;',
      '      second = next;',
      '    }',
      '  }',
      '}',
    ].join('\n'),
  },
  {
    title: 'Factorial',
    keywords: ['factorial'],
    aliases: ['fact', 'factorials'],
    explanation:
      'The factorial of n is the product of every positive integer from 1 to n.',
    javaCode: [
      'import java.util.Scanner;',
      '',
      'public class Main {',
      '  public static void main(String[] args) {',
      '    Scanner scanner = new Scanner(System.in);',
      '    int n = scanner.nextInt();',
      '    long factorial = 1;',
      '',
      '    for (int value = 2; value <= n; value++) {',
      '      factorial *= value;',
      '    }',
      '',
      '    System.out.println(factorial);',
      '  }',
      '}',
    ].join('\n'),
  },
  {
    title: 'Prime number',
    keywords: ['prime'],
    aliases: ['primes', 'primecheck', 'primechecking'],
    explanation:
      'A prime number has exactly two positive divisors: 1 and itself.',
    javaCode: [
      'import java.util.Scanner;',
      '',
      'public class Main {',
      '  public static void main(String[] args) {',
      '    Scanner scanner = new Scanner(System.in);',
      '    int n = scanner.nextInt();',
      '',
      '    if (n < 2) {',
      '      System.out.println("Not Prime");',
      '      return;',
      '    }',
      '',
      '    for (int divisor = 2; divisor * divisor <= n; divisor++) {',
      '      if (n % divisor == 0) {',
      '        System.out.println("Not Prime");',
      '        return;',
      '      }',
      '    }',
      '',
      '    System.out.println("Prime");',
      '  }',
      '}',
    ].join('\n'),
  },
  {
    title: 'Palindrome',
    keywords: ['palindrome'],
    aliases: ['palindrom', 'palindromic'],
    explanation:
      'A palindrome reads the same forward and backward.',
    javaCode: [
      'import java.util.Scanner;',
      '',
      'public class Main {',
      '  public static void main(String[] args) {',
      '    Scanner scanner = new Scanner(System.in);',
      '    String text = scanner.nextLine();',
      '    String reversed = new StringBuilder(text).reverse().toString();',
      '    System.out.println(text.equals(reversed) ? "Palindrome" : "Not Palindrome");',
      '  }',
      '}',
    ].join('\n'),
  },
  {
    title: 'Reverse a string',
    keywords: ['reverse', 'string'],
    aliases: ['reversed', 'reversing', 'reverse string'],
    explanation:
      'This solution reads a string and prints the characters in reverse order.',
    javaCode: [
      'import java.util.Scanner;',
      '',
      'public class Main {',
      '  public static void main(String[] args) {',
      '    Scanner scanner = new Scanner(System.in);',
      '    String text = scanner.nextLine();',
      '    System.out.println(new StringBuilder(text).reverse());',
      '  }',
      '}',
    ].join('\n'),
  },
  {
    title: 'Sum of array elements',
    keywords: ['sum', 'array'],
    aliases: ['array sum', 'sum array', 'sum of elements'],
    explanation:
      'Read the array values one by one and accumulate the running total.',
    javaCode: [
      'import java.util.Scanner;',
      '',
      'public class Main {',
      '  public static void main(String[] args) {',
      '    Scanner scanner = new Scanner(System.in);',
      '    int n = scanner.nextInt();',
      '    long sum = 0;',
      '',
      '    for (int index = 0; index < n; index++) {',
      '      sum += scanner.nextInt();',
      '    }',
      '',
      '    System.out.println(sum);',
      '  }',
      '}',
    ].join('\n'),
  },
  {
    title: 'Maximum element in an array',
    keywords: ['maximum', 'array'],
    aliases: ['max', 'largest', 'largest element', 'max element'],
    explanation:
      'Track the largest value seen so far while iterating through the array.',
    javaCode: [
      'import java.util.Scanner;',
      '',
      'public class Main {',
      '  public static void main(String[] args) {',
      '    Scanner scanner = new Scanner(System.in);',
      '    int n = scanner.nextInt();',
      '    int maxValue = Integer.MIN_VALUE;',
      '',
      '    for (int index = 0; index < n; index++) {',
      '      maxValue = Math.max(maxValue, scanner.nextInt());',
      '    }',
      '',
      '    System.out.println(maxValue);',
      '  }',
      '}',
    ].join('\n'),
  },
];

const normalizeWhitespace = (value: string) =>
  value.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

const normalizeForMatching = (value: string) =>
  normalizeWhitespace(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => spellingCorrections[word] ?? word)
    .join(' ')
    .trim();

const tokenizeForMatching = (value: string) =>
  normalizeForMatching(value)
    .split(' ')
    .map((word) => word.trim())
    .filter(Boolean);

const levenshteinDistance = (left: string, right: string) => {
  if (left === right) {
    return 0;
  }

  if (!left.length) {
    return right.length;
  }

  if (!right.length) {
    return left.length;
  }

  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  const current = new Array<number>(right.length + 1).fill(0);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    current[0] = leftIndex;

    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitutionCost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + substitutionCost,
      );
    }

    for (let index = 0; index < current.length; index += 1) {
      previous[index] = current[index];
    }
  }

  return previous[right.length];
};

const isCloseKeywordMatch = (searchableText: string, searchableWords: string[], keyword: string) => {
  if (searchableText.includes(keyword)) {
    return true;
  }

  if (keyword.length < 5) {
    return false;
  }

  return searchableWords.some((word) => {
    if (Math.abs(word.length - keyword.length) > 1) {
      return false;
    }

    return levenshteinDistance(word, keyword) <= 1;
  });
};

const normalizeMathText = (value: string) =>
  normalizeWhitespace(value)
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/\u00D7/g, '*')
    .replace(/\u00F7/g, '/')
    .replace(/\u00B2/g, '^2')
    .replace(/\u00B3/g, '^3')
    .replace(/=/g, ' = ')
    .replace(/\s+/g, ' ')
    .trim();

const clampProgress = (value: number) => Math.min(100, Math.max(0, value));

const formatNumber = (value: number) => {
  if (Number.isInteger(value)) {
    return value.toString();
  }

  return value.toFixed(4).replace(/\.?0+$/, '');
};

const parseCoefficient = (raw: string, fallback: number) => {
  const normalized = raw.replace(/\s+/g, '');

  if (normalized === '' || normalized === '+') {
    return fallback;
  }

  if (normalized === '-') {
    return -fallback;
  }

  return Number(normalized);
};

const safeEvaluateExpression = (expression: string) => {
  const sanitized = expression.replace(/\s+/g, '');

  if (!/^[\d+\-*/().]+$/.test(sanitized)) {
    return null;
  }

  try {
    const result = Function(`"use strict"; return (${sanitized});`)();

    if (typeof result !== 'number' || !Number.isFinite(result)) {
      return null;
    }

    return result;
  } catch {
    return null;
  }
};

const summarizeText = (value: string, maxLines = 5) => {
  const lines = value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return 'I could not extract readable text from the image.';
  }

  return lines.slice(0, maxLines).join('\n');
};

const loadOCRModule = async (): Promise<OCRModule> =>
  (await import('tesseract.js')) as unknown as OCRModule;

const getOCRWorker = async () => {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const { createWorker } = await loadOCRModule();
      const worker = await createWorker('eng', 1, {
        logger: ({ progress }: OCRLoggerMessage) => {
          progressListener?.(clampProgress(Math.round(progress * 100)));
        },
      });

      await worker.setParameters?.({
        preserve_interword_spaces: '1',
        user_defined_dpi: '300',
      });

      return worker;
    })();
  }

  return ocrWorkerPromise;
};

const loadImage = (source: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unable to preprocess image for OCR.'));
    image.src = source;
  });

const preprocessImageForOCR = async (imageBase64: string) => {
  const image = await loadImage(imageBase64);
  const scale = Math.max(2, Math.min(3, 2200 / Math.max(image.width, image.height, 1)));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  if (!context) {
    return imageBase64;
  }

  canvas.width = width;
  canvas.height = height;
  context.drawImage(image, 0, 0, width, height);

  const imageData = context.getImageData(0, 0, width, height);
  const { data } = imageData;

  for (let index = 0; index < data.length; index += 4) {
    const grayscale = (data[index] * 0.299) + (data[index + 1] * 0.587) + (data[index + 2] * 0.114);
    const boosted = grayscale > 170 ? 255 : grayscale < 110 ? 0 : Math.min(255, Math.max(0, ((grayscale - 128) * 1.8) + 128));

    data[index] = boosted;
    data[index + 1] = boosted;
    data[index + 2] = boosted;
  }

  context.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
};

const scoreExtractedText = (value: string) => {
  const normalized = normalizeWhitespace(value);
  const meaningfulWords = normalized.match(/\b[a-zA-Z][a-zA-Z0-9]{2,}\b/g)?.length ?? 0;
  const digits = normalized.match(/\d/g)?.length ?? 0;
  const weirdSymbols = normalized.match(/[^a-zA-Z0-9\s.,:;!?()[\]{}<>=+\-*/'"_]/g)?.length ?? 0;

  return (meaningfulWords * 6) + digits - (weirdSymbols * 4);
};

const classifyOCRQuality = (score: number): ExtractedImageContext['quality'] => {
  if (score >= 55) {
    return 'high';
  }

  if (score >= 28) {
    return 'medium';
  }

  return 'low';
};

const extractTextFromImage = async (imageBase64: string): Promise<ExtractedImageContext> => {
  const worker = await getOCRWorker();
  const processedImageBase64 = await preprocessImageForOCR(imageBase64).catch(() => imageBase64);
  const candidates = [
    {
      image: imageBase64,
      usedPreprocessing: false,
    },
    {
      image: processedImageBase64,
      usedPreprocessing: processedImageBase64 !== imageBase64,
    },
  ];

  let bestCandidate = {
    quality: 'low' as const,
    score: Number.NEGATIVE_INFINITY,
    text: '',
    usedPreprocessing: false,
  };

  for (const candidate of candidates) {
    const result = await worker.recognize(candidate.image, { rotateAuto: true });
    const text = normalizeWhitespace(result.data.text);
    const score = scoreExtractedText(text);

    if (score > bestCandidate.score) {
      bestCandidate = {
        quality: classifyOCRQuality(score),
        score,
        text,
        usedPreprocessing: candidate.usedPreprocessing,
      };
    }
  }

  return {
    quality: bestCandidate.quality,
    text: bestCandidate.text,
    usedPreprocessing: bestCandidate.usedPreprocessing,
  };
};

const extractMathSolution = (value: string) => {
  const normalized = normalizeMathText(value);

  const quadraticMatch =
    normalized.match(/([+-]?\d*\.?\d*)\s*x\^2\s*([+-]\s*\d*\.?\d*)\s*x\s*([+-]\s*\d*\.?\d*)\s*=\s*0/i) ??
    normalized.match(/([+-]?\d*\.?\d*)\s*x\^2\s*([+-]\s*\d*\.?\d*)\s*x\s*=\s*([+-]?\d*\.?\d*)/i);

  if (quadraticMatch) {
    const a = parseCoefficient(quadraticMatch[1], 1);
    const b = parseCoefficient(quadraticMatch[2], 1);
    const c = quadraticMatch[0].includes('= 0')
      ? parseCoefficient(quadraticMatch[3], 1)
      : -parseCoefficient(quadraticMatch[3], 1);

    if (a !== 0) {
      const discriminant = (b * b) - (4 * a * c);

      if (discriminant >= 0) {
        const rootPart = Math.sqrt(discriminant);
        const x1 = (-b + rootPart) / (2 * a);
        const x2 = (-b - rootPart) / (2 * a);

        return [
          'Quadratic equation detected.',
          `Equation: ${formatNumber(a)}x^2 + ${formatNumber(b)}x + ${formatNumber(c)} = 0`,
          `Discriminant: ${formatNumber(discriminant)}`,
          `x = ${formatNumber(x1)} or x = ${formatNumber(x2)}`,
        ].join('\n');
      }

      return [
        'Quadratic equation detected.',
        `Equation: ${formatNumber(a)}x^2 + ${formatNumber(b)}x + ${formatNumber(c)} = 0`,
        `Discriminant: ${formatNumber(discriminant)}`,
        'The roots are complex because the discriminant is negative.',
      ].join('\n');
    }
  }

  const linearMatch = normalized.match(/([+-]?\d*\.?\d*)\s*x\s*([+-]\s*\d*\.?\d*)?\s*=\s*([+-]?\d*\.?\d*)/i);

  if (linearMatch) {
    const a = parseCoefficient(linearMatch[1], 1);
    const b = parseCoefficient(linearMatch[2] ?? '0', 0);
    const c = Number(linearMatch[3].replace(/\s+/g, ''));

    if (a !== 0) {
      const solved = (c - b) / a;

      return [
        'Linear equation detected.',
        `Equation: ${formatNumber(a)}x + ${formatNumber(b)} = ${formatNumber(c)}`,
        `x = ${formatNumber(solved)}`,
      ].join('\n');
    }
  }

  const expressionMatch = normalized.match(/(-?\d+(?:\.\d+)?(?:\s*[-+*/]\s*-?\d+(?:\.\d+)?)+)/);

  if (expressionMatch) {
    const result = safeEvaluateExpression(expressionMatch[1]);

    if (result !== null) {
      return [
        'Arithmetic expression detected.',
        `Expression: ${expressionMatch[1].trim()}`,
        `Result: ${formatNumber(result)}`,
      ].join('\n');
    }
  }

  return null;
};

const isJavaRequest = (value: string) => /\bjava\b/i.test(value);
const wantsCodeOnly = (value: string) => /\b(code|program|implementation|solution|write|generate)\b/i.test(value);

const findCodingTemplate = (value: string) => {
  const searchableText = normalizeForMatching(value);
  const searchableWords = tokenizeForMatching(value);
  let bestTemplate: CodingTemplate | null = null;
  let bestScore = 0;

  for (const template of codingTemplates) {
    let score = 0;

    for (const keyword of template.keywords) {
      if (searchableText.includes(keyword)) {
        score += 4;
      } else if (isCloseKeywordMatch(searchableText, searchableWords, keyword)) {
        score += 2;
      }
    }

    for (const alias of template.aliases ?? []) {
      if (searchableText.includes(alias)) {
        score += 2;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestTemplate = template;
    }
  }

  return bestScore >= 2 ? bestTemplate : null;
};

const buildCodingResponse = (request: {
  extractedImageContext: ExtractedImageContext | null;
  prompt: string;
  sourceText: string;
}) => {
  const { extractedImageContext, prompt, sourceText } = request;
  const template = findCodingTemplate(sourceText);

  if (!template) {
    return null;
  }

  const wantsJava = isJavaRequest(prompt) || isJavaRequest(sourceText) || Boolean(extractedImageContext);
  const codeOnly = wantsCodeOnly(prompt) || wantsCodeOnly(sourceText);
  const sections = [
    template.title,
  ];

  if (wantsJava) {
    sections.push(`Java solution:\n${template.javaCode}`);
  }

  if (!codeOnly) {
    sections.push(template.explanation);
  }

  if (extractedImageContext?.quality === 'low') {
    sections.push(
      'The image text was only partly readable, so this answer is based on the strongest keywords I could detect. Paste the full question text for a more exact answer.',
    );
  }

  return sections.join('\n\n');
};

const looksLikeSummaryRequest = (value: string) => /(summar|summary|key point|main point)/i.test(value);
const looksLikeTranscriptRequest = (value: string) => /(ocr|extract|read|transcrib|what does this say)/i.test(value);
const looksLikeCodingRequest = (value: string) => /(code|program|java|algorithm|output|class|method|fibonacci|fibonnaci|fibanacci|factorial|prime|palindrome|array|string|max|reverse)/i.test(value);

const buildLowConfidenceImageResponse = (request: {
  imageSource: 'camera' | 'upload' | null;
  prompt: string;
  extractedText: string;
}) => {
  const { imageSource, prompt, extractedText } = request;

  return [
    'I cannot give a correct final answer yet because the image text is too unclear for the local fallback engine.',
    imageSource ? `Image source: ${imageSource}` : 'Image source: image',
    `What I could read:\n${summarizeText(extractedText, 6)}`,
    prompt ? `Your request: ${prompt}` : 'No extra text prompt was provided.',
    'For a more accurate answer, add OpenAI API billing or paste the full question text into the text box.',
  ].join('\n\n');
};

export const solveProblemLocally = async (request: LocalFallbackRequest) => {
  const typedPrompt = normalizeWhitespace(request.prompt ?? '');
  const voiceTranscript = normalizeWhitespace(request.voiceTranscript ?? '');
  const extractedImageContext = request.imageBase64
    ? await extractTextFromImage(request.imageBase64)
    : null;
  const extractedText = extractedImageContext?.text ?? '';

  const effectivePrompt =
    typedPrompt ||
    voiceTranscript ||
    (request.imageBase64
      ? 'Explain the content shown in this image as clearly as possible.'
      : 'Explain this clearly and step by step.');

  const sourceText = [effectivePrompt, extractedText, voiceTranscript].filter(Boolean).join('\n');
  const mathSolution = extractMathSolution(sourceText);

  if (mathSolution) {
    return mathSolution;
  }

  const codingResponse = buildCodingResponse({
    extractedImageContext,
    prompt: effectivePrompt,
    sourceText,
  });

  if (codingResponse) {
    return codingResponse;
  }

  if (extractedImageContext?.quality === 'low' && (request.imageBase64 || looksLikeCodingRequest(effectivePrompt))) {
    return buildLowConfidenceImageResponse({
      imageSource: request.imageSource ?? null,
      prompt: effectivePrompt,
      extractedText,
    });
  }

  if (looksLikeTranscriptRequest(effectivePrompt) && extractedText) {
    return `Extracted text:\n${extractedText}`;
  }

  if (looksLikeSummaryRequest(effectivePrompt) && extractedText) {
    return `Summary:\n${summarizeText(extractedText)}`;
  }

  if (effectivePrompt && !extractedText) {
    return [
      `I understood your request as: ${effectivePrompt}`,
      'The built-in local fallback can answer arithmetic, equations, OCR-based prompts, and several common programming questions such as Fibonacci, factorial, prime, palindrome, array sum, and maximum element.',
      'For broader or more exact answers, add OpenAI API billing so the full model can be used.',
    ].join('\n\n');
  }

  if (extractedText) {
    const preprocessingNote = extractedImageContext?.usedPreprocessing
      ? '\nOCR used an enhanced image pass to improve readability.'
      : '';

    return [
      `I read this from the image:\n${summarizeText(extractedText, 6)}`,
      `OCR quality: ${extractedImageContext?.quality ?? 'medium'}.${preprocessingNote}`,
      'Ask a direct question like "give Java code", "summarize this", or paste the full problem text for a more exact answer.',
    ].join('\n\n');
  }

  return 'Please type or paste your full question, or attach an image, so I can generate an answer.';
};

export const warmLocalFallback = async (onProgress?: (pct: number) => void) => {
  if (!onProgress) {
    return;
  }

  progressListener = onProgress;

  try {
    onProgress(10);
    await getOCRWorker();
    onProgress(100);
  } finally {
    progressListener = null;
  }
};
