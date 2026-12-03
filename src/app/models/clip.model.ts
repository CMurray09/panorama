import { PanoramaSettings } from '../clip/panorama-settings';
import firebase from 'firebase/compat/app';

export default interface Image {
  docID?: string;
  uid: string;
  displayName: string;
  title: string;
  author: string;
  fileName: string;
  url: string | string[];
  timestamp: firebase.firestore.FieldValue;
  pannellum?: string;
  panorama?: PanoramaSettings;
}
