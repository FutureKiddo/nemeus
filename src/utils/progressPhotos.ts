import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

// Progress photos live in the app's own documents folder (not the gallery), so they're private to
// the app and survive the picker's cache being cleared. The database only stores the file name.

function photosDir(): Directory {
  const dir = new Directory(Paths.document, 'progreso');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function photoUri(fileName: string): string {
  return new File(photosDir(), fileName).uri;
}

export function deletePhotoFile(fileName: string) {
  try {
    const f = new File(photosDir(), fileName);
    if (f.exists) f.delete();
  } catch (err) {
    console.warn('Could not delete progress photo file', err);
  }
}

export type PhotoSource = 'camera' | 'gallery';

/**
 * Takes or picks a photo and copies it into the app. Returns the stored file name, null if the
 * user backed out, or 'sin_permiso' if the camera/gallery permission was refused.
 */
export async function captureProgressPhoto(source: PhotoSource): Promise<string | null | 'sin_permiso'> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.75,
    allowsEditing: true,
    aspect: [3, 4],
  };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return 'sin_permiso';
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled || !result.assets?.[0]) return null;

  const fileName = `foto_${Date.now()}.jpg`;
  await new File(result.assets[0].uri).copy(new File(photosDir(), fileName));
  return fileName;
}
