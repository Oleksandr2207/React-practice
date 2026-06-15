export default class SoundDriver {
  private audioContext: AudioContext;
  private audioBuffer: AudioBuffer | null = null;
  private audioSource: AudioBufferSourceNode | null = null;
  private gainNode: GainNode;

  private startTime: number = 0;
  private pauseTime: number = 0;
  private isPlaying: boolean = false;

  private onTimeUpdateCallback: ((currentTime: number) => void) | null = null;
  private playbackTimerId: number | null = null;

  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.audioContext = new AudioContextClass();
    this.gainNode = this.audioContext.createGain();
    this.gainNode.connect(this.audioContext.destination);
  }

  public async loadAudioFile(file: File): Promise<AudioBuffer> {
    const arrayBuffer = await file.arrayBuffer();
    this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
    this.stop();
    return this.audioBuffer;
  }

  public onTimeUpdate(callback: (currentTime: number) => void) {
    this.onTimeUpdateCallback = callback;
  }

  private startTimer() {
    if (this.playbackTimerId) cancelAnimationFrame(this.playbackTimerId);

    const update = () => {
      if (!this.isPlaying) return;
      if (this.onTimeUpdateCallback) {
        this.onTimeUpdateCallback(this.getCurrentTime());
      }
      this.playbackTimerId = requestAnimationFrame(update);
    };
    this.playbackTimerId = requestAnimationFrame(update);
  }

  private stopTimer() {
    if (this.playbackTimerId) {
      cancelAnimationFrame(this.playbackTimerId);
      this.playbackTimerId = null;
    }
  }

  public getCurrentTime(): number {
    if (!this.isPlaying) return this.pauseTime;
    const current = this.audioContext.currentTime - this.startTime;
    if (this.audioBuffer && current >= this.audioBuffer.duration) {
      this.stop();
      if (this.onTimeUpdateCallback) this.onTimeUpdateCallback(0);
      return 0;
    }
    return current;
  }

  public getDuration(): number {
    return this.audioBuffer ? this.audioBuffer.duration : 0;
  }

  public play(customOffset?: number) {
    if (!this.audioBuffer) return;

    if (this.isPlaying && this.audioSource) {
      this.audioSource.stop();
    }

    this.audioSource = this.audioContext.createBufferSource();
    this.audioSource.buffer = this.audioBuffer;
    this.audioSource.connect(this.gainNode);

    const offset = customOffset !== undefined ? customOffset : this.pauseTime;

    this.audioSource.start(0, offset);
    this.startTime = this.audioContext.currentTime - offset;
    this.pauseTime = offset;
    this.isPlaying = true;

    this.startTimer();
  }

  public pause() {
    if (!this.isPlaying || !this.audioSource) return;
    this.pauseTime = this.audioContext.currentTime - this.startTime;
    this.audioSource.stop();
    this.isPlaying = false;
    this.stopTimer();
  }

  public stop() {
    if (this.audioSource && this.isPlaying) {
      try {
        this.audioSource.stop();
      } catch {
        // Вузол вже зупинений — ігноруємо
      }
    }
    this.audioSource = null; 
    this.pauseTime = 0;
    this.startTime = 0;
    this.isPlaying = false;
    this.stopTimer();
    if (this.onTimeUpdateCallback) this.onTimeUpdateCallback(0);
  }

  public setVolume(volume: number) {
    if (this.gainNode) {
      this.gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
    }
  }
}