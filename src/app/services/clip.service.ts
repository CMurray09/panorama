import { panoramaSource, PanoramaSettings } from '../clip/panorama-settings';
import { Injectable } from '@angular/core';
import {
  AngularFirestore,
  AngularFirestoreCollection,
  DocumentReference, QueryDocumentSnapshot
}
  from "@angular/fire/compat/firestore";
import Image from "src/app/models/clip.model";
import {AngularFireAuth} from '@angular/fire/compat/auth';
import {switchMap, map} from 'rxjs/operators';
import {of, BehaviorSubject, combineLatest, lastValueFrom, Observable} from 'rxjs';
import {AngularFireStorage} from "@angular/fire/compat/storage";
import {ActivatedRouteSnapshot, Resolve, RouterStateSnapshot, Router} from "@angular/router";
import firebase from "firebase/compat/app";

@Injectable({
  providedIn: 'root'
})
export class ClipService implements Resolve<Image | null> {
  public imageCollection: AngularFirestoreCollection<Image>;
  pageClips: Array<Image> = [];
  pendingReq: boolean = false;

  constructor(
    private db: AngularFirestore,
    private auth: AngularFireAuth,
    private storage: AngularFireStorage,
    private router: Router) {
    this.imageCollection = db.collection('images')
  }

  createImage(data: Image): Promise<DocumentReference<Image>> {
    return this.imageCollection.add(data);
  }

  getUploadedImage(id: string): Observable<firebase.firestore.DocumentSnapshot<Image>> {
    return this.imageCollection.doc(id).get();
  }

  getUserClips(sort$: BehaviorSubject<string>): Observable<QueryDocumentSnapshot<Image>[]> {
    return combineLatest([
      this.auth.user,
      sort$
    ]).pipe(
      switchMap(values => {
        const [user, sort]: [user: firebase.User | null, sort: string] = values;
        if (!user) {
          return of([])
        }

        const query: firebase.firestore.Query<Image> =
          this.imageCollection.ref.where(
            'uid', '==', user.uid
          ).orderBy('timestamp', sort === '1' ? 'desc' : 'asc');

        return query.get().then(snapshot => snapshot.docs);
      })
    );
  }

  updateClip(id: string, title: string): Promise<void> {
    return this.imageCollection.doc(id).update({ title });
  }

  updatePanorama(id: string, settings: PanoramaSettings): Promise<void> {
    const { vaov, ...rest } = settings;
    return this.imageCollection.doc(id).update({
      panorama: vaov === undefined ? rest : { ...rest, vaov }
    });
  }

  async deleteClip(image: Image): Promise<void> {
    if (!image.docID) throw new Error('Missing clip ID');
    const source = panoramaSource(image.url);
    const imageRef = source ? this.storage.refFromURL(source) : this.storage.ref(`images/${image.fileName}`);
    try {
      await lastValueFrom(imageRef.delete());
    } catch (error) {
      if ((error as { code?: string }).code !== 'storage/object-not-found') throw error;
    }
    await this.imageCollection.doc(image.docID).delete();
  }

  async getClips(): Promise<void> {
    if (this.pendingReq) {
      return;
    }
    this.pendingReq = true;
    try {
      const snapshot = await this.imageCollection.ref.orderBy('timestamp', 'desc').get();
      this.pageClips = snapshot.docs.map(doc => ({ ...doc.data(), docID: doc.id }));
    } finally {
      this.pendingReq = false;
    }
  }

  resolve(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<Image | null> {
    return this.imageCollection.doc(route.params['id'])
      .get()
      .pipe(
        map(snapshot => {
          const data: Image | undefined = snapshot.data();
          if (!data) {
            this.router.navigate(['/']);
            return null;
          }
          return data;
        })
      )
  }
}
