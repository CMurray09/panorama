import { OnInit, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import { panoramaCoverage, PanoramaSettings } from './panorama-settings';

interface Pan {
  yaw: number;
  pitch: number;
}

const arrowDirection = new Map<string, Pan>([
  ['ArrowLeft', { yaw: -1, pitch: 0 }],
  ['ArrowRight', { yaw: 1, pitch: 0 }],
  ['ArrowUp', { yaw: 0, pitch: 1 }],
  ['ArrowDown', { yaw: 0, pitch: -1 }]
]);

@Component({
  selector: 'app-panorama-viewer',
  template: `
    <div #viewer class="viewer" [class.has-photo]="!status" [class.effects-enabled]="effectsEnabled" (fullscreenchange)="onFullscreenChange()">
      <canvas #ambient class="ambient" width="32" height="24" aria-hidden="true"></canvas>
      <canvas #canvas class="projection" tabindex="0" aria-label="Panorama. Drag, click, or use arrow keys to pan. Use plus or minus to zoom."
        (pointerdown)="start($event)" (pointerup)="finish($event)" (pointercancel)="stop($event)"
        (lostpointercapture)="stop($event)" (pointermove)="move($event)" (keydown)="keyDown($event)"
        (keyup)="keyUp($event)" (blur)="releaseKeys()" (window:blur)="releaseKeys()"></canvas>
      <div *ngIf="status" class="status" role="status">{{ status }}</div>
      <div *ngIf="fullscreenError" class="fullscreen-error" role="status">{{ fullscreenError }}</div>
      <div class="controls" *ngIf="!status">
        <button type="button" aria-label="Zoom in" (click)="zoom(-8)">+</button>
        <button type="button" aria-label="Zoom out" (click)="zoom(8)">−</button>
        <button type="button" (click)="reset()">Reset</button>
        <button type="button" [attr.aria-pressed]="effectsEnabled" (click)="effectsEnabled = !effectsEnabled">Effects</button>
        <button *ngIf="fullscreenAvailable" type="button" [disabled]="fullscreenPending" (click)="toggleFullscreen()">
          {{ isFullscreen ? 'Exit fullscreen' : 'Fullscreen' }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .viewer { position: relative; width: 100%; max-width: 600px; aspect-ratio: 3 / 2; margin: auto; overflow: hidden; background: #111; color: white; }
    .viewer:fullscreen { width: 100%; height: 100%; max-width: none; aspect-ratio: auto; margin: 0; }
    .fullscreen-error { position: absolute; top: .5rem; left: .5rem; padding: .3rem .65rem; background: #222; }
    .viewer.has-photo { background: #000; }
    .viewer.has-photo.effects-enabled { background: #eee; }
    .ambient {
      position: absolute; inset: -18%; width: 136%; height: 136%; pointer-events: none; display: none;
      filter: blur(clamp(14px, 3vmin, 38px)); opacity: .88;
    }
    .has-photo.effects-enabled .ambient { display: block; }
    .projection { position: relative; display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; }
    .projection:active { cursor: grabbing; }
    .status { position: absolute; inset: 0; display: grid; place-items: center; padding: 1rem; pointer-events: none; }
    .controls {
      position: absolute; bottom: .5rem; right: .5rem; max-width: calc(100% - 1rem);
      display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .25rem;
    }
    button { background: #222; padding: .3rem .65rem; border-radius: .25rem; }
    button[aria-pressed="true"] { box-shadow: inset 0 0 0 1px #a3a3a3; }
  `]
})
export class PanoramaViewerComponent implements OnInit, OnChanges, OnDestroy {
  @Input() source = '';
  @Input() settings?: PanoramaSettings;
  @ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLCanvasElement>;

  @ViewChild('viewer', { static: true }) private viewer!: ElementRef<HTMLDivElement>;
  @ViewChild('ambient', { static: true }) private ambient!: ElementRef<HTMLCanvasElement>;

  effectsEnabled = true;
  fullscreenError = '';
  fullscreenPending = false;
  status = 'Loading panorama…';
  private gl?: WebGLRenderingContext;
  private program?: WebGLProgram;
  private texture?: WebGLTexture;
  private observer?: ResizeObserver;
  private image?: HTMLImageElement;
  private loadedSource?: string;
  private ready = false;
  private pointer?: { id: number; x: number; y: number; time: number; dragging: boolean; velocity: Pan };
  private pending: Pan = { yaw: 0, pitch: 0 };
  private followVelocity: Pan = { yaw: 0, pitch: 0 };
  private velocity: Pan = { yaw: 0, pitch: 0 };
  private readonly keys = new Set<string>();
  private frame?: number;
  private previousFrame?: number;
  private yaw = 0;
  private pitch = 0;
  private fov = 90;
  private haov = 360;
  private vaov = 180;
  private offset = 0;
  private imageRatio = 2;

  constructor(private zone: NgZone) {}

  ngOnInit(): void {
    const canvas = this.canvas.nativeElement;
    try {
      const gl = canvas.getContext('webgl', { alpha: true });
      if (!gl) throw new Error('WebGL unavailable');
      this.gl = gl;
      const program = gl.createProgram()!;
      this.program = program;
      const shaders = [
        this.shader(gl.VERTEX_SHADER, `
          attribute vec2 position;
          varying vec2 screen;
          void main() {
            screen = position;
            gl_Position = vec4(position, 0.0, 1.0);
          }
        `),
        this.shader(gl.FRAGMENT_SHADER, `
          precision mediump float;
          varying vec2 screen;
          uniform sampler2D photo;
          uniform vec2 scale;
          uniform vec2 angles;
          uniform vec3 coverage;
          uniform bool wrapLongitude;

          void main() {
            vec3 ray = normalize(vec3(screen * scale, 1.0));
            float s = sin(angles.y), c = cos(angles.y);
            ray = vec3(ray.x, c * ray.y + s * ray.z, c * ray.z - s * ray.y);
            float longitude = atan(ray.x, ray.z) + angles.x;
            if (wrapLongitude) {
              longitude = mod(longitude + 3.14159265, 6.2831853) - 3.14159265;
            }
            float latitude = asin(clamp(ray.y, -1.0, 1.0));
            vec2 uv = vec2(longitude / coverage.x, (coverage.z - latitude) / coverage.y) + 0.5;
            if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) {
              gl_FragColor = vec4(0.0);
            } else {
              gl_FragColor = texture2D(photo, uv);
            }
          }
        `)
      ];
      for (const shader of shaders) gl.attachShader(program, shader);
      gl.linkProgram(program);
      for (const shader of shaders) gl.deleteShader(shader);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader link failed');
      gl.useProgram(program);

      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      this.texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      canvas.addEventListener('wheel', this.wheel, { passive: false });
      this.observer = new ResizeObserver(() => this.draw());
      this.observer.observe(canvas);
      this.load();
    } catch {
      this.status = 'Panorama viewer is unavailable.';
    }
  }

  ngOnChanges(): void {
    if (!this.texture) return;
    if (this.loadedSource !== this.source) this.load();
    else this.reset();
  }

  ngOnDestroy(): void {
    this.stopMotion();
    this.cancelImage();
    this.observer?.disconnect();
    this.canvas.nativeElement.removeEventListener('wheel', this.wheel);
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }

  get fullscreenAvailable(): boolean {
    const element = this.viewer.nativeElement;
    return element.ownerDocument.fullscreenEnabled && typeof element.requestFullscreen === 'function';
  }

  get isFullscreen(): boolean {
    const element = this.viewer.nativeElement;
    return element.ownerDocument.fullscreenElement === element;
  }

  async toggleFullscreen(): Promise<void> {
    if (!this.fullscreenAvailable || this.fullscreenPending) return;

    const element = this.viewer.nativeElement;
    this.fullscreenPending = true;
    this.fullscreenError = '';
    try {
      if (this.isFullscreen) {
        await element.ownerDocument.exitFullscreen();
      } else {
        await element.requestFullscreen();
      }
    } catch {
      this.fullscreenError = 'Could not change fullscreen mode.';
    } finally {
      this.fullscreenPending = false;
    }
  }

  onFullscreenChange(): void {
    this.fullscreenError = '';
    this.draw();
  }

  private shader(type: number, source: string): WebGLShader {
    const gl = this.gl!;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Shader compilation failed');
    return shader;
  }

  private cancelImage(): void {
    if (this.image) {
      this.image.onload = this.image.onerror = null;
      this.image = undefined;
    }
  }

  private load(): void {
    this.stopMotion();
    this.cancelImage();
    this.loadedSource = this.source;
    this.ready = false;
    const gl = this.gl!;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.status = this.source ? 'Loading panorama…' : 'No panorama image is available.';
    if (!this.source) return;

    const image = new Image();
    this.image = image;
    image.crossOrigin = 'anonymous';
    image.onerror = () => this.status = 'Could not load the panorama image.';
    image.onload = () => {
      try {
        const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
        const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
        let bitmap: TexImageSource = image;
        if (scale < 1) {
          const resized = document.createElement('canvas');
          resized.width = Math.max(1, Math.floor(image.naturalWidth * scale));
          resized.height = Math.max(1, Math.floor(image.naturalHeight * scale));
          resized.getContext('2d')!.drawImage(image, 0, 0, resized.width, resized.height);
          bitmap = resized;
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Texture upload failed');
        const ambient = this.ambient.nativeElement;
        const context = ambient.getContext('2d');
        if (context) {
          context.clearRect(0, 0, ambient.width, ambient.height);
          context.imageSmoothingQuality = 'high';
          context.drawImage(bitmap, 0, 0, ambient.width, ambient.height);
        }
        this.imageRatio = image.naturalWidth / image.naturalHeight;
        this.ready = true;
        this.status = '';
        this.reset();
      } catch {
        this.status = 'Could not display the panorama image.';
      }
    };
    image.src = this.source;
  }

  reset(): void {
    this.stopMotion();
    const settings = this.settings;
    ({ haov: this.haov, vaov: this.vaov } = panoramaCoverage(this.imageRatio, settings));
    this.offset = this.clamp(settings?.vOffset ?? 0, -90 + this.vaov / 2, 90 - this.vaov / 2);
    this.yaw = settings?.yaw ?? 0;
    this.pitch = settings?.pitch ?? this.offset;
    this.fov = this.clamp(settings?.hfov ?? Math.min(90, this.haov), Math.min(20, this.haov), Math.min(120, this.haov));
    this.draw();
  }

  start(event: PointerEvent): void {
    if (!this.ready || this.pointer || event.button !== 0) return;
    this.stopMotion();
    this.pointer = {
      id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      dragging: false, velocity: { yaw: 0, pitch: 0 }
    };
    this.canvas.nativeElement.setPointerCapture(event.pointerId);
  }

  finish(event: PointerEvent): void {
    const pointer = this.pointer;
    if (pointer?.id !== event.pointerId) return;
    this.move(event);
    this.stop(event);
    if (pointer.dragging) {
      if (event.timeStamp - pointer.time <= 80) {
        this.velocity = pointer.velocity;
        this.scheduleFrame();
      }
      return;
    }

    const bounds = this.canvas.nativeElement.getBoundingClientRect();
    if (!bounds.width) return;
    const radians = Math.PI / 180;
    const scale = 2 * Math.tan(this.fov * radians / 2) / bounds.width;
    const x = (event.clientX - bounds.left - bounds.width / 2) * scale;
    const y = (bounds.top + bounds.height / 2 - event.clientY) * scale;
    const pitch = this.pitch * radians;
    // Rotate the clicked ray into the same coordinates used by the panorama shader.
    const latitude = Math.cos(pitch) * y + Math.sin(pitch);
    const depth = Math.cos(pitch) - Math.sin(pitch) * y;
    const yaw = Math.atan2(x, depth) / radians;
    const targetPitch = Math.atan2(latitude, Math.hypot(x, depth)) / radians;
    this.queuePan(yaw, targetPitch - this.pitch);
  }

  stop(event: PointerEvent): void {
    if (this.pointer?.id === event.pointerId) this.pointer = undefined;
  }

  move(event: PointerEvent): void {
    const pointer = this.pointer;
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if ((!dx && !dy) || (!pointer.dragging && Math.hypot(dx, dy) < 4)) return;
    const width = this.canvas.nativeElement.clientWidth;
    if (!width) return;

    const degreesPerPixel = this.fov / width;
    const yaw = -dx * degreesPerPixel;
    const pitch = dy * degreesPerPixel;
    const elapsed = Math.max(0.008, (event.timeStamp - pointer.time) / 1000);
    const weight = 1 - Math.exp(-elapsed / 0.04);
    const maxSpeed = this.fov * 1.3;
    pointer.velocity.yaw += (this.clamp(yaw / elapsed, -maxSpeed, maxSpeed) - pointer.velocity.yaw) * weight;
    pointer.velocity.pitch += (this.clamp(pitch / elapsed, -maxSpeed, maxSpeed) - pointer.velocity.pitch) * weight;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.time = event.timeStamp;
    pointer.dragging = true;
    this.queuePan(yaw, pitch);
  }

  keyDown(event: KeyboardEvent): void {
    if (!this.ready || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = arrowDirection.get(event.key);
    if (direction) {
      event.preventDefault();
      if (!this.pointer && !this.keys.has(event.key)) {
        this.keys.add(event.key);
        this.queuePan(1.5 * direction.yaw, 1.5 * direction.pitch);
      }
    } else if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault();
      this.zoom(event.key === '-' ? 8 : -8);
    }
  }

  keyUp(event: KeyboardEvent): void {
    if (this.keys.delete(event.key)) {
      event.preventDefault();
      this.scheduleFrame();
    }
  }

  releaseKeys(): void {
    this.keys.clear();
  }

  private queuePan(yaw: number, pitch: number): void {
    const targetYaw = this.yaw + this.pending.yaw + yaw;
    const targetPitch = this.pitch + this.pending.pitch + pitch;
    this.pending.yaw = (this.haov === 360 ? targetYaw : this.clamp(targetYaw, -this.haov / 2, this.haov / 2)) - this.yaw;
    this.pending.pitch = this.clamp(targetPitch, this.offset - this.vaov / 2, this.offset + this.vaov / 2) - this.pitch;
    this.scheduleFrame();
  }

  private scheduleFrame(): void {
    if (this.frame === undefined) {
      this.zone.runOutsideAngular(() => this.frame = requestAnimationFrame(this.animate));
    }
  }

  private animate = (time: number): void => {
    this.frame = undefined;
    const elapsed = this.previousFrame === undefined ? 1 / 60 : Math.min(0.05, (time - this.previousFrame) / 1000);
    this.previousFrame = time;

    let horizontal = 0;
    let vertical = 0;
    for (const key of this.keys) {
      horizontal += arrowDirection.get(key)!.yaw;
      vertical += arrowDirection.get(key)!.pitch;
    }
    const keySpeed = this.fov * 0.8 / Math.max(1, Math.hypot(horizontal, vertical));
    const followRate = 48;
    const followDecay = Math.exp(-elapsed * followRate);
    for (const axis of ['yaw', 'pitch'] as const) {
      const targetSpeed = (axis === 'yaw' ? horizontal : vertical) * keySpeed;
      const responseTime = targetSpeed ? 0.12 : 0.24;
      const response = 1 - Math.exp(-elapsed / responseTime);
      const previousSpeed = this.velocity[axis];
      const speed = previousSpeed + (targetSpeed - previousSpeed) * response;
      this.velocity[axis] = !targetSpeed && Math.abs(speed) < 0.2 ? 0 : speed;
      const remaining = this.pending[axis];
      // A critically damped response follows the pointer without oscillating.
      const spring = (followRate * remaining - this.followVelocity[axis]) * elapsed;
      const next = (remaining + spring) * followDecay;
      const followSpeed = (this.followVelocity[axis] + followRate * spring) * followDecay;
      const settled = Math.abs(next) < 0.02 && Math.abs(followSpeed) < 0.2;
      this.pending[axis] = settled ? 0 : next;
      this.followVelocity[axis] = settled ? 0 : followSpeed;
      this[axis] += remaining - this.pending[axis] + (previousSpeed + this.velocity[axis]) * elapsed / 2;
    }
    this.draw();

    if (horizontal || vertical || this.pending.yaw || this.pending.pitch ||
        this.followVelocity.yaw || this.followVelocity.pitch || this.velocity.yaw || this.velocity.pitch) {
      this.scheduleFrame();
    } else {
      this.previousFrame = undefined;
    }
  };

  private stopMotion(): void {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = this.previousFrame = undefined;
    this.keys.clear();
    this.pointer = undefined;
    this.pending = { yaw: 0, pitch: 0 };
    this.followVelocity = { yaw: 0, pitch: 0 };
    this.velocity = { yaw: 0, pitch: 0 };
  }

  zoom(delta: number): void {
    this.fov = this.clamp(this.fov + delta, Math.min(20, this.haov), Math.min(120, this.haov));
    this.draw();
  }

  private wheel = (event: WheelEvent): void => {
    if (!this.ready) return;
    event.preventDefault();
    this.zoom(Math.sign(event.deltaY) * 5);
  };

  private draw(): void {
    if (!this.ready) return;
    const canvas = this.canvas.nativeElement;
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const gl = this.gl!;
    const program = this.program!;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);

    const wraps = this.haov === 360;
    const yawLimit = this.haov / 2;
    if (!wraps) this.yaw = this.clamp(this.yaw, -yawLimit, yawLimit);
    else this.yaw = ((this.yaw % 360 + 540) % 360) - 180;

    const radians = Math.PI / 180;
    const scale = Math.tan(this.fov * radians / 2);
    const pitchLimit = this.vaov / 2;
    this.pitch = this.clamp(this.pitch, this.offset - pitchLimit, this.offset + pitchLimit);
    gl.uniform2f(gl.getUniformLocation(program, 'scale'), scale, scale * height / width);
    gl.uniform2f(gl.getUniformLocation(program, 'angles'), this.yaw * radians, this.pitch * radians);
    gl.uniform1i(gl.getUniformLocation(program, 'wrapLongitude'), wraps ? 1 : 0);
    gl.uniform3f(gl.getUniformLocation(program, 'coverage'), this.haov * radians, this.vaov * radians, this.offset * radians);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }
}
