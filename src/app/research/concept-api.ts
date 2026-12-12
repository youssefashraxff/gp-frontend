import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, retry } from 'rxjs';
import { webSocket } from 'rxjs/webSocket';
import { environment } from '../../environments/environment';
import type { Concept } from '../shared/schemas/concept.schema';
import type { ConceptInput } from '../shared/schemas/concept_input.schema';
import type { Escalation } from '../shared/schemas/escalation.schema';
import type { PhaseResult } from '../shared/schemas/phase_result.schema';
import type { ProgressEvent } from '../shared/schemas/progress_event.schema';

/** The gp-backend routes the UI uses (spec 5.3). Swapped for MockConceptApi in demo mode. */
export abstract class ConceptApi {
  abstract start(input: ConceptInput): Observable<Concept>;
  abstract concept(conceptId: string): Observable<Concept>;
  /** The latest studies, newest first. */
  abstract concepts(): Observable<Concept[]>;
  abstract progress(conceptId: string): Observable<ProgressEvent>;
  abstract research(conceptId: string): Observable<PhaseResult>;
  abstract escalation(conceptId: string, escalationId: string): Observable<Escalation>;
  abstract answer(conceptId: string, escalationId: string, answer: string): Observable<unknown>;
  abstract editField(conceptId: string, fieldPath: string, value: unknown): Observable<unknown>;
}

@Injectable()
export class HttpConceptApi extends ConceptApi {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  start(input: ConceptInput) {
    return this.http.post<Concept>(`${this.api}/concept`, input);
  }

  concept(conceptId: string) {
    return this.http.get<Concept>(`${this.api}/concept/${conceptId}`);
  }

  concepts() {
    return this.http.get<Concept[]>(`${this.api}/concepts`);
  }

  progress(conceptId: string) {
    // Reconnects after a dropped socket; the next event brings the UI up to date.
    return webSocket<ProgressEvent>(`${environment.wsUrl}/ws/concept/${conceptId}`).pipe(
      retry({ delay: 2000 }),
    );
  }

  research(conceptId: string) {
    return this.http.get<PhaseResult>(`${this.api}/concept/${conceptId}/phase/research`);
  }

  escalation(conceptId: string, escalationId: string) {
    return this.http.get<Escalation>(`${this.api}/concept/${conceptId}/escalation/${escalationId}`);
  }

  answer(conceptId: string, escalationId: string, answer: string) {
    return this.http.post(`${this.api}/concept/${conceptId}/escalation/${escalationId}/answer`, {
      answer,
    });
  }

  editField(conceptId: string, fieldPath: string, value: unknown) {
    return this.http.patch(
      `${this.api}/concept/${conceptId}/phase/research/field/${encodeURIComponent(fieldPath)}`,
      { value },
    );
  }
}
