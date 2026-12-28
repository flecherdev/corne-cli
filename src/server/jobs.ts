// Firmware jobs take minutes, far longer than an HTTP request should stay open: the
// API starts one, returns its id, and clients poll for new log lines.

import { randomUUID } from 'crypto';
import { HttpError } from './http';

export type JobState = 'running' | 'succeeded' | 'failed';

export interface JobSnapshot<T> {
  id: string;
  profile: string;
  state: JobState;
  log: string[];
  /** Pass it back as `from` to receive only what came after. */
  nextLine: number;
  result?: T;
  error?: string;
}

interface Job<T> {
  id: string;
  profile: string;
  state: JobState;
  log: string[];
  result?: T;
  error?: string;
}

const MAX_KEPT_JOBS = 20;

export class JobRunner<T> {
  private readonly jobs = new Map<string, Job<T>>();

  /** Only one at a time: two QMK builds in the same checkout overwrite each other. */
  start(profile: string, work: (log: (line: string) => void) => Promise<T>): string {
    if ([...this.jobs.values()].some((job) => job.state === 'running')) {
      throw new HttpError(409, 'JOB_RUNNING', 'Ya hay una compilación en curso.');
    }

    const job: Job<T> = { id: randomUUID(), profile, state: 'running', log: [] };
    this.jobs.set(job.id, job);
    this.dropOldest();

    work((line) => job.log.push(line)).then(
      (result) => {
        job.result = result;
        job.state = 'succeeded';
      },
      (error: Error) => {
        job.error = error.message;
        job.state = 'failed';
      }
    );
    return job.id;
  }

  snapshot(id: string, from = 0): JobSnapshot<T> {
    const { log, ...job } = this.find(id);
    return { ...job, log: log.slice(from), nextLine: log.length };
  }

  resultOf(id: string): T {
    const job = this.find(id);
    if (job.result === undefined) {
      throw new HttpError(409, 'JOB_NOT_READY', 'Esa compilación no terminó bien; no hay firmware para copiar.');
    }
    return job.result;
  }

  private find(id: string): Job<T> {
    const job = this.jobs.get(id);
    if (!job) throw new HttpError(404, 'JOB_NOT_FOUND', 'No existe esa compilación.');
    return job;
  }

  private dropOldest(): void {
    while (this.jobs.size > MAX_KEPT_JOBS) {
      const [oldest] = this.jobs.keys();
      this.jobs.delete(oldest);
    }
  }
}
