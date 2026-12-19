import { PickedFile } from '../types/index';

// The native picker modules are loaded only when a button is pressed, so a missing/unlinked
// native module can never crash the app at startup. If it is missing, the error is thrown to
// the caller, which shows an alert.
const docPicker = () => require('@react-native-documents/picker');
const imagePicker = () => require('react-native-image-picker');

const pickFromDocuments = async (kinds: (types: any) => any[]): Promise<PickedFile | null> => {
  const { pick, types, isErrorWithCode, errorCodes } = docPicker();
  try {
    const [f] = await pick({ type: kinds(types) });
    return { name: f.name ?? 'file', uri: f.uri, type: f.type ?? undefined, size: f.size ?? undefined };
  } catch (e: any) {
    if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) { return null; }
    throw e;
  }
};

export const pickDocument = () => pickFromDocuments(t => [t.allFiles]);
export const pickAudio = () => pickFromDocuments(t => [t.audio]);

export const pickImageOrVideo = async (kind: 'photo' | 'video'): Promise<PickedFile | null> => {
  const { launchImageLibrary } = imagePicker();
  const res = await launchImageLibrary({ mediaType: kind, selectionLimit: 1 });
  if (res.errorCode) throw new Error(res.errorMessage ?? "Media picker failed.");
  const a = res.assets?.[0];
  if (!a?.uri) { return null; }
  return { name: a.fileName ?? kind, uri: a.uri, type: a.type, size: a.fileSize };
};
