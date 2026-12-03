import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { DeepgramProvider } from './deepgram';
import { DEFAULT_FAKE_SCRIPT, FakeSpeechProvider } from './fake';
import { FailoverSpeechStream, type FailoverOptions } from './failover';
import { SonioxProvider } from './soniox';
import type { SpeechProvider } from './types';

/** Builds the configured provider chain. Tests can replace `providers` to inject faults. */
@Injectable()
export class SpeechService {
  private readonly log = new Logger('Speech');
  providers: SpeechProvider[];

  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig) {
    this.providers = cfg.speechProviders.map((name) => {
      if (name === 'soniox') return new SonioxProvider(cfg.SONIOX_API_KEY, cfg.SONIOX_MODEL);
      if (name === 'deepgram') return new DeepgramProvider(cfg.DEEPGRAM_API_KEY, cfg.DEEPGRAM_MODEL);
      if (name === 'fake') {
        if (cfg.NODE_ENV === 'production') throw new Error('The fake speech provider cannot be used in production.');
        return new FakeSpeechProvider('fake', cfg.FAKE_SPEECH_SCRIPT ? cfg.FAKE_SPEECH_SCRIPT.split('|').map((s) => s.trim()).filter(Boolean) : DEFAULT_FAKE_SCRIPT);
      }
      throw new Error(`Unknown speech provider "${name}".`);
    });
  }

  open(o: Omit<FailoverOptions, 'stallMs' | 'log'>) {
    return new FailoverSpeechStream(this.providers, { ...o, stallMs: this.cfg.SPEECH_STALL_MS, log: (m) => this.log.warn(m) });
  }
}
