import { ToastrService } from 'ngx-toastr';
import Image from '../../models/clip.model';
import { ClipService } from '../../services/clip.service';
import { ModalService } from '../../services/modal.service';
import { DeleteComponent } from './delete.component';

describe('DeleteComponent', () => {
  let component: DeleteComponent;
  let service: jasmine.SpyObj<ClipService>;
  let modal: ModalService;
  let toastr: jasmine.SpyObj<ToastrService>;
  const clip = { docID: 'clip-id', title: 'Mountain view' } as Image;

  beforeEach(() => {
    service = jasmine.createSpyObj<ClipService>('ClipService', ['deleteClip']);
    toastr = jasmine.createSpyObj<ToastrService>('ToastrService', ['success']);
    modal = new ModalService();
    component = new DeleteComponent(modal, service, toastr);
    component.ngOnInit();
    modal.toggleModal('deleteClip');
    component.activeClip = clip;
    component.ngOnChanges();
  });

  it('removes the clip and closes the modal only after deletion succeeds', async () => {
    let completeDeletion!: () => void;
    service.deleteClip.and.returnValue(new Promise<void>(resolve => completeDeletion = resolve));
    const emit = spyOn(component.updateVideoList, 'emit');
    const event = new Event('click', { cancelable: true });

    const submission = component.deleteClip(event);
    await component.deleteClip(event);
    expect(service.deleteClip).toHaveBeenCalledOnceWith(clip);
    expect(event.defaultPrevented).toBeTrue();
    expect(emit).not.toHaveBeenCalled();
    expect(modal.isModalOpen('deleteClip')).toBeTrue();

    completeDeletion();
    await submission;
    expect(emit).toHaveBeenCalledOnceWith(event);
    expect(modal.isModalOpen('deleteClip')).toBeFalse();
    expect(toastr.success).toHaveBeenCalled();
  });

  it('keeps the modal open and allows retry after a deletion failure', async () => {
    service.deleteClip.and.rejectWith(new Error('Storage unavailable'));
    spyOn(console, 'error');
    const emit = spyOn(component.updateVideoList, 'emit');

    await component.deleteClip(new Event('click'));

    expect(emit).not.toHaveBeenCalled();
    expect(modal.isModalOpen('deleteClip')).toBeTrue();
    expect(component.showAlert).toBeTrue();
    expect(component.alertColour).toBe('red');
    expect(component.inSubmission).toBeFalse();
  });
});
