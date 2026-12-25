import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { fitPhoto } from './size';

export type PhotoSource = 'camera' | 'library';

/** A JPEG that exists only in memory: on screen as a data URI, and sent once to be recognised. */
export interface Photo {
  base64: string;
}

export type Capture =
  | { kind: 'ok'; photo: Photo }
  | { kind: 'cancelled' }
  /** The user refused the camera; iOS does not ask twice, so only the system settings help. */
  | { kind: 'denied' }
  | { kind: 'noCamera' }
  | { kind: 'unreadable' };

const JPEG_QUALITY = 0.8;

/** Take or choose one photo and shrink it for the upload. No copy stays on the device. */
export async function capturePhoto(source: PhotoSource): Promise<Capture> {
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return { kind: 'denied' };
  }
  let picked: ImagePicker.ImagePickerResult;
  try {
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
    // The photo library needs no permission: the system shows it and hands over only the choice.
    picked = await (source === 'camera'
      ? ImagePicker.launchCameraAsync(options)
      : ImagePicker.launchImageLibraryAsync(options));
  } catch (thrown) {
    console.warn(`[fitplan] photo: ${source} did not open`, thrown);
    return { kind: source === 'camera' ? 'noCamera' : 'unreadable' };
  }
  const asset = picked.assets?.[0];
  if (!asset) return { kind: 'cancelled' };

  try {
    const base64 = await smallJpeg(asset);
    return base64 ? { kind: 'ok', photo: { base64 } } : { kind: 'unreadable' };
  } catch (thrown) {
    console.warn('[fitplan] photo: could not be read', thrown);
    return { kind: 'unreadable' };
  } finally {
    // The picker's own copy in the app's cache, not the photo in the user's library.
    deleteFile(asset.uri);
  }
}

async function smallJpeg(asset: ImagePicker.ImagePickerAsset): Promise<string | undefined> {
  const context = ImageManipulator.manipulate(asset.uri);
  const images: ImageRef[] = [];
  const render = async () => {
    const image = await context.renderAsync();
    images.push(image);
    return image;
  };
  try {
    // The picker may report 0 × 0; rendering gives the real size.
    const { width, height } = asset.width > 0 && asset.height > 0 ? asset : await render();
    const size = fitPhoto(width, height);
    if (size) context.resize(size);
    const jpeg = await (await render()).saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
    deleteFile(jpeg.uri);
    return jpeg.base64;
  } finally {
    // An unpacked 12-megapixel photo takes about 50 MB: give it back now, not at the next garbage collection.
    for (const image of images) image.release();
    context.release();
  }
}

function deleteFile(uri: string): void {
  try {
    new File(uri).delete();
  } catch (thrown) {
    console.warn('[fitplan] photo: temporary file not deleted', thrown);
  }
}
