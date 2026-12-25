import { capturePhoto } from './capture';

const mockPick = jest.fn();
const mockDeleted: string[] = [];
const mockReleased: string[] = [];
const mockSave = jest.fn();
const mockResize = jest.fn();
let mockRendered = 0;

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: () => mockPick() }));
jest.mock('expo-file-system', () => ({
  File: function File(uri: string) {
    return { delete: () => mockDeleted.push(uri) };
  },
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({
      resize: mockResize,
      renderAsync: async () => {
        const name = `image ${++mockRendered}`;
        return { width: 4000, height: 3000, saveAsync: () => mockSave(), release: () => mockReleased.push(name) };
      },
      release: () => mockReleased.push('context'),
    }),
  },
}));

beforeEach(() => {
  mockDeleted.length = 0;
  mockReleased.length = 0;
  mockRendered = 0;
  mockResize.mockClear();
  mockSave.mockReset().mockResolvedValue({ uri: 'file:///small.jpg', base64: '/9j/x' });
});
const picked = (width: number, height: number) => mockPick.mockResolvedValue({ assets: [{ uri: 'file:///picked.heic', width, height }] });

it('shrinks the photo, and keeps neither the unpacked pictures nor the files', async () => {
  picked(4000, 3000);
  expect(await capturePhoto('library')).toEqual({ kind: 'ok', photo: { base64: '/9j/x' } });
  expect(mockResize).toHaveBeenCalledWith({ height: 1024 });
  expect(mockReleased).toEqual(['image 1', 'context']);
  expect(mockDeleted).toEqual(['file:///small.jpg', 'file:///picked.heic']);
});

it('measures a photo whose size the picker does not know, and gives that picture back too', async () => {
  picked(0, 0);
  expect(await capturePhoto('library')).toMatchObject({ kind: 'ok' });
  expect(mockResize).toHaveBeenCalledWith({ height: 1024 });
  expect(mockReleased).toEqual(['image 1', 'image 2', 'context']);
});

it('gives everything back when the photo cannot be saved', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  picked(4000, 3000);
  mockSave.mockRejectedValue(new Error('disk full'));
  expect(await capturePhoto('library')).toEqual({ kind: 'unreadable' });
  expect(mockReleased).toEqual(['image 1', 'context']);
  expect(mockDeleted).toEqual(['file:///picked.heic']);
});
