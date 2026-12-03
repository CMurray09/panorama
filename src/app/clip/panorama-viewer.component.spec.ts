import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanoramaViewerComponent } from './panorama-viewer.component';

describe('PanoramaViewerComponent', () => {
  let fixture: ComponentFixture<PanoramaViewerComponent>;
  let component: PanoramaViewerComponent;
  let canvas: HTMLCanvasElement;
  let wrapper: HTMLDivElement;
  let image: HTMLImageElement;
  let gl: jasmine.SpyObj<WebGLRenderingContext>;
  let background: jasmine.SpyObj<CanvasRenderingContext2D>;
  const angles = {} as WebGLUniformLocation;
  const scale = {} as WebGLUniformLocation;
  let frameTime: number;
  let frameId: number;
  let frames: Map<number, FrameRequestCallback>;

  function advanceFrames(count: number): void {
    for (let i = 0; i < count; i++) {
      frameTime += 1000 / 60;
      const scheduled = [...frames.values()];
      frames.clear();
      scheduled.forEach(callback => callback(frameTime));
    }
  }

  function pointer(type: string, x: number, y: number, pointerId = 1): void {
    const event = new PointerEvent(type, { pointerId, clientX: x, clientY: y, button: 0 });
    Object.defineProperty(event, 'timeStamp', { value: frameTime });
    canvas.dispatchEvent(event);
  }

  function viewAngles(): number[] {
    const calls = gl.uniform2f.calls.allArgs().filter(args => args[0] === angles);
    return calls[calls.length - 1].slice(1).map(value => Number(value) * 180 / Math.PI);
  }

  beforeEach(async () => {
    frameTime = 0;
    frameId = 0;
    frames = new Map();
    spyOn(window, 'requestAnimationFrame').and.callFake(callback => {
      frames.set(++frameId, callback);
      return frameId;
    });
    spyOn(window, 'cancelAnimationFrame').and.callFake(id => { frames.delete(id); });
    gl = jasmine.createSpyObj<WebGLRenderingContext>('WebGL', [
      'createProgram', 'attachShader', 'linkProgram', 'deleteShader', 'getProgramParameter', 'useProgram',
      'createShader', 'shaderSource', 'compileShader', 'getShaderParameter', 'bindBuffer', 'createBuffer',
      'bufferData', 'getAttribLocation', 'enableVertexAttribArray', 'vertexAttribPointer', 'createTexture',
      'bindTexture', 'texParameteri', 'clearColor', 'clear', 'getParameter', 'texImage2D', 'getError',
      'getUniformLocation', 'uniform1i', 'uniform2f', 'uniform3f', 'drawArrays', 'viewport', 'getExtension'
    ], { NO_ERROR: 0 });
    gl.createTexture.and.returnValue({} as WebGLTexture);
    gl.getProgramParameter.and.returnValue(true);
    gl.getShaderParameter.and.returnValue(true);
    gl.getParameter.and.returnValue(4096);
    gl.getError.and.returnValue(0);
    gl.getUniformLocation.and.returnValue(null);
    gl.getUniformLocation.withArgs(jasmine.anything(), 'angles').and.returnValue(angles);
    gl.getUniformLocation.withArgs(jasmine.anything(), 'scale').and.returnValue(scale);
    gl.createProgram.and.returnValue({} as WebGLProgram);
    background = jasmine.createSpyObj<CanvasRenderingContext2D>('Canvas2D', ['clearRect', 'drawImage']);
    const canvasPrototype: { getContext(type: string, options?: unknown): RenderingContext | null } = HTMLCanvasElement.prototype;
    const getContext = spyOn(canvasPrototype, 'getContext').and.returnValue(null);
    getContext.withArgs('webgl', { alpha: true }).and.returnValue(gl);
    getContext.withArgs('2d').and.returnValue(background);
    image = document.createElement('img');
    Object.defineProperties(image, {
      naturalWidth: { value: 1800 },
      naturalHeight: { value: 600 },
      src: { writable: true }
    });
    spyOn(window, 'Image').and.returnValue(image);

    await TestBed.configureTestingModule({ declarations: [PanoramaViewerComponent] }).compileComponents();
    fixture = TestBed.createComponent(PanoramaViewerComponent);
    component = fixture.componentInstance;
    component.source = 'https://example.test/panorama.jpg';
    component.settings = { haov: 180, hfov: 90 };
    fixture.detectChanges();

    canvas = fixture.nativeElement.querySelector('.projection');
    wrapper = fixture.nativeElement.querySelector('.viewer');
    Object.defineProperties(canvas, { clientWidth: { value: 600 }, clientHeight: { value: 400 } });
    spyOn(canvas, 'getBoundingClientRect').and.returnValue(new DOMRect(0, 0, 600, 400));
    spyOn(canvas, 'setPointerCapture');
  });

  function loadImage(): void {
    image.dispatchEvent(new Event('load'));
    fixture.detectChanges();
  }

  it('uses the same downloaded image for the projection and the ambient background', () => {
    expect(wrapper.classList.contains('has-photo')).toBeFalse();
    loadImage();

    expect(image.src).toBe(component.source);
    expect(image.crossOrigin).toBe('anonymous');
    expect(canvas.getContext).toHaveBeenCalledWith('webgl', { alpha: true });
    expect(gl.texImage2D.calls.mostRecent().args[5]).toBe(image);
    expect(background.drawImage.calls.allArgs()).toEqual([jasmine.arrayWithExactContents([image, 0, 0, 32, 24])]);
    expect(wrapper.classList.contains('has-photo')).toBeTrue();
    expect(wrapper.querySelector('.ambient')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('toggles the ambient background between blur and pure black', () => {
    loadImage();
    const effects = wrapper.querySelector<HTMLButtonElement>('button[aria-pressed]')!;
    const ambient = wrapper.querySelector('.ambient')!;
    const renderedFrames = gl.drawArrays.calls.count();

    expect(effects.textContent?.trim()).toBe('Effects');
    expect(effects.getAttribute('aria-pressed')).toBe('true');
    expect(getComputedStyle(ambient).display).toBe('block');

    effects.click();
    fixture.detectChanges();
    expect(effects.getAttribute('aria-pressed')).toBe('false');
    expect(getComputedStyle(ambient).display).toBe('none');
    expect(getComputedStyle(wrapper).backgroundColor).toBe('rgb(0, 0, 0)');

    effects.click();
    fixture.detectChanges();
    expect(effects.getAttribute('aria-pressed')).toBe('true');
    expect(getComputedStyle(ambient).display).toBe('block');
    expect(background.drawImage).toHaveBeenCalledTimes(1);
    expect(gl.drawArrays.calls.count()).toBe(renderedFrames);
  });

  it('keeps the ambient background hidden if the image fails to load', () => {
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(component.status).toContain('Could not load');
    expect(wrapper.classList.contains('has-photo')).toBeFalse();
    expect(background.drawImage).not.toHaveBeenCalled();
  });

  it('accelerates and settles during a drag in both directions', () => {
    loadImage();
    pointer('pointerdown', 300, 200);
    pointer('pointermove', 360, 280);
    expect(viewAngles()).toEqual([0, 0]);

    advanceFrames(1);
    const [firstYaw, firstPitch] = viewAngles();
    advanceFrames(1);
    const [secondYaw, secondPitch] = viewAngles();
    expect(firstYaw).toBeLessThan(0);
    expect(firstPitch).toBeGreaterThan(0);
    expect(firstYaw - secondYaw).toBeGreaterThan(-firstYaw);
    expect(secondPitch - firstPitch).toBeGreaterThan(firstPitch);

    advanceFrames(60);
    pointer('pointerup', 360, 280);
    const [yaw, pitch] = viewAngles();
    expect(yaw).toBeCloseTo(-9);
    expect(pitch).toBeCloseTo(12);
    expect(frames.size).toBe(0);
    expect(background.drawImage).toHaveBeenCalledTimes(1);
  });

  it('coasts for longer after a quick drag and then stops animating', () => {
    loadImage();
    pointer('pointerdown', 300, 200);
    advanceFrames(2);
    pointer('pointermove', 360, 200);
    pointer('pointerup', 360, 200);
    advanceFrames(12);
    expect(viewAngles()[0]).toBeLessThan(-12);

    advanceFrames(60);
    expect(frames.size).toBe(1);
    advanceFrames(30);
    const [stoppedYaw] = viewAngles();
    expect(frames.size).toBe(0);
    advanceFrames(15);
    expect(viewAngles()[0]).toBe(stoppedYaw);
  });

  it('accelerates a held arrow key and slows to a stop after release', () => {
    loadImage();
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    advanceFrames(1);
    const [firstYaw] = viewAngles();
    advanceFrames(8);
    const [beforeFasterFrame] = viewAngles();
    advanceFrames(1);
    const [heldYaw] = viewAngles();
    expect(firstYaw).toBeGreaterThan(0);
    expect(heldYaw - beforeFasterFrame).toBeGreaterThan(firstYaw);

    canvas.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }));
    advanceFrames(1);
    const [afterRelease] = viewAngles();
    expect(afterRelease).toBeGreaterThan(heldYaw);
    advanceFrames(12);
    const [beforeSlowerFrame] = viewAngles();
    advanceFrames(1);
    expect(viewAngles()[0] - beforeSlowerFrame).toBeLessThan(afterRelease - heldYaw);
    advanceFrames(60);
    expect(frames.size).toBe(1);
    advanceFrames(30);
    expect(frames.size).toBe(0);
  });

  it('stops held-key motion on blur and cancels queued movement on reset', () => {
    loadImage();
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    advanceFrames(5);
    expect(viewAngles()[1]).toBeGreaterThan(0);

    canvas.dispatchEvent(new FocusEvent('blur'));
    advanceFrames(100);
    expect(viewAngles()[1]).toBeLessThan(30);
    expect(frames.size).toBe(0);

    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(frames.size).toBe(1);
    component.reset();
    expect(frames.size).toBe(0);
    expect(viewAngles()).toEqual([0, 0]);
  });

  it('limits horizontal panning to the edges of a partial panorama', () => {
    loadImage();
    pointer('pointerdown', 300, 200);
    pointer('pointermove', 1200, 200);
    advanceFrames(60);
    expect(viewAngles()[0]).toBeCloseTo(-90);

    pointer('pointermove', -600, 200);
    advanceFrames(60);
    expect(viewAngles()[0]).toBeCloseTo(90);
  });

  it('pans toward a click and ignores a cancelled gesture', () => {
    loadImage();
    pointer('pointerdown', 300, 50);
    pointer('pointerup', 300, 50);
    advanceFrames(60);
    expect(viewAngles()[1]).toBeCloseTo(26.565);

    pointer('pointerdown', 300, 350);
    pointer('pointercancel', 300, 350);
    pointer('pointerup', 300, 350);
    expect(viewAngles()[1]).toBeCloseTo(26.565);
  });

  it('enters and exits fullscreen while keeping orientation and zoom', async () => {
    loadImage();
    pointer('pointerdown', 300, 200);
    pointer('pointermove', 390, 280);
    advanceFrames(60);
    component.zoom(-8);
    const camera = viewAngles();
    const zoom = gl.uniform2f.calls.allArgs().filter(args => args[0] === scale).pop()![1];
    let fullscreenElement: Element | null = null;
    spyOnProperty(document, 'fullscreenEnabled', 'get').and.returnValue(true);
    spyOnProperty(document, 'fullscreenElement', 'get').and.callFake(() => fullscreenElement);
    spyOn(wrapper, 'requestFullscreen').and.callFake(async () => { fullscreenElement = wrapper; });
    spyOn(document, 'exitFullscreen').and.callFake(async () => { fullscreenElement = null; });

    await component.toggleFullscreen();
    wrapper.dispatchEvent(new Event('fullscreenchange'));
    fixture.detectChanges();
    expect(wrapper.textContent).toContain('Exit fullscreen');
    expect(viewAngles()).toEqual(camera);
    expect(gl.uniform2f.calls.allArgs().filter(args => args[0] === scale).pop()![1]).toBe(zoom);

    await component.toggleFullscreen();
    fixture.detectChanges();
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(wrapper.textContent).not.toContain('Exit fullscreen');
  });
});
