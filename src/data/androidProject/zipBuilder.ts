import JSZip from 'jszip';
import { ANDROID_CONFIG_FILES } from './configFiles';
import { ANDROID_BLUETOOTH_AND_DATA_FILES } from './bluetoothAndDataFiles';
import { ANDROID_DOMAIN_AND_UI_FILES } from './domainAndUiFiles';

export const ALL_ANDROID_PROJECT_FILES = [
  ...ANDROID_CONFIG_FILES,
  ...ANDROID_BLUETOOTH_AND_DATA_FILES,
  ...ANDROID_DOMAIN_AND_UI_FILES,
];

export async function downloadAndroidStudioProjectZip(): Promise<number> {
  const zip = new JSZip();
  for (const file of ALL_ANDROID_PROJECT_FILES) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'BatterySense-Android.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return ALL_ANDROID_PROJECT_FILES.length;
}
