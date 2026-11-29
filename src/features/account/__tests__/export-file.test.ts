import { shareExport } from '../export-file';

const mockDelete = jest.fn();
const mockCreate = jest.fn();
const mockWrite = jest.fn();
let mockExists = false;
const mockShareAsync = jest.fn();
const mockIsAvailable = jest.fn();
const constructed: unknown[][] = [];

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'CACHE_DIR' },
  File: class {
    uri = 'file:///cache/ai-coach-my-data.json';
    constructor(...args: unknown[]) {
      constructed.push(args);
    }
    get exists() {
      return mockExists;
    }
    create = mockCreate;
    write = mockWrite;
    delete = mockDelete;
  },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsAvailable(),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

const doc = {
  schemaVersion: 1,
  exportedAt: '2026-11-29T12:00:00.000Z',
  about: 'A copy.',
  account: { id: 'u1', email: 'sara@example.com', createdAt: null, lastSignInAt: null },
  data: {},
  notIncluded: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  constructed.length = 0;
  mockExists = false;
  mockIsAvailable.mockResolvedValue(true);
  mockWrite.mockResolvedValue(undefined);
  mockShareAsync.mockResolvedValue(undefined);
});

describe('shareExport', () => {
  test('writes into the private cache, shares it as JSON, then deletes the copy', async () => {
    mockDelete.mockImplementation(() => {
      mockExists = false;
    });
    mockCreate.mockImplementation(() => {
      mockExists = true;
    });
    await expect(shareExport(doc)).resolves.toBe('shared');
    expect(constructed[0]).toEqual(['CACHE_DIR', 'ai-coach-my-data-2026-11-29.json']);
    expect(mockWrite).toHaveBeenCalledWith(expect.stringContaining('"schemaVersion": 1'));
    expect(mockShareAsync).toHaveBeenCalledWith(
      'file:///cache/ai-coach-my-data.json',
      expect.objectContaining({ mimeType: 'application/json' }),
    );
    expect(mockDelete).toHaveBeenCalled();
  });

  test('the file name carries a date and nothing personal', async () => {
    await shareExport(doc);
    expect(String(constructed[0]?.[1])).not.toMatch(/sara|u1|@/);
  });

  test('sharing unavailable: nothing is written at all', async () => {
    mockIsAvailable.mockResolvedValue(false);
    await expect(shareExport(doc)).resolves.toBe('unavailable');
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockWrite).not.toHaveBeenCalled();
  });

  test('the cache copy is deleted even when the share sheet fails', async () => {
    mockCreate.mockImplementation(() => {
      mockExists = true;
    });
    mockShareAsync.mockRejectedValue(new Error('cancelled'));
    await expect(shareExport(doc)).rejects.toThrow('cancelled');
    expect(mockDelete).toHaveBeenCalled();
  });
});
