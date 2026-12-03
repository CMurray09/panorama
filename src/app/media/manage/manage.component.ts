import { panoramaSource } from '../../clip/panorama-settings';
import { Component, OnDestroy, OnInit } from '@angular/core';
import {Router, ActivatedRoute} from '@angular/router';
import {ClipService} from "src/app/services/clip.service";
import Image from "src/app/models/clip.model";
import {ModalService} from "src/app/services/modal.service";
import {BehaviorSubject, Subscription} from "rxjs";

@Component({
  selector: 'app-manage',
  templateUrl: './manage.component.html',
  styleUrls: ['./manage.component.css']
})
export class ManageComponent implements OnInit, OnDestroy {
  readonly imageSource = panoramaSource;
  videoOrder: string = '1';
  clips: Array<Image> = [];
  activeClip: Image | null = null;
  sort$: BehaviorSubject<string>;
  loadError = false;
  clipboardError = false;
  private readonly subscriptions = new Subscription();

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private clipService: ClipService,
    private modal: ModalService) {
    this.sort$ = new BehaviorSubject(this.videoOrder);
  }

  ngOnInit(): void {
    this.subscriptions.add(this.route.queryParams.subscribe(params => {
      this.videoOrder = params['sort'] === '2' ? params['sort'] : '1';
      this.sort$.next(this.videoOrder);
    }));

    this.subscriptions.add(this.clipService.getUserClips(this.sort$).subscribe({
      next: docs => this.clips = docs.map(doc => ({ ...doc.data(), docID: doc.id })),
      error: () => this.loadError = true
    }));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  sort(event: Event): void {
    const { value }: HTMLSelectElement = (event.target as HTMLSelectElement);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        sort: value
      }
    });
  }

  openEditModal($event: Event, clip: Image): void {
    $event.preventDefault();
    this.activeClip = clip;
    this.modal.toggleModal('editClip');
  }

  openDeleteModal($event: Event, clip: Image): void {
    $event.preventDefault();
    this.activeClip = clip;
    this.modal.toggleModal('deleteClip');
  }

  update($event: Image): void {
    this.clips.forEach((element, index) => {
      if (element.docID == $event.docID) {
        this.clips[index].title = $event.title;
      }
    })
  }

  removeDeletedClip($event: Event): void {
    $event.preventDefault();
    this.clips.forEach((element, index) => {
      if (element.docID == this.activeClip!.docID) {
        this.clips.splice(index, 1);
      }
    })
  }

  async copyToClipboard($event: MouseEvent, docID: string | undefined): Promise<void> {
    $event.preventDefault();
    if (!docID) {
      return;
    }

    const url: string = `${location.origin}/image/${docID}`;
    this.clipboardError = false;
    try {
      await navigator.clipboard.writeText(url);
      alert('Link Copied!');
    } catch {
      this.clipboardError = true;
    }
  }

}
