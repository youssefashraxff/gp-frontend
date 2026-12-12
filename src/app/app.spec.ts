import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { appConfig } from './app.config';
import { ResearchStore } from './research/research.store';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appConfig.providers,
    }).compileComponents();
  });

  it('opens on the start screen with the composer', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('New research');
    expect(el.querySelector('.hero h2')?.textContent).toContain('Where’s the site?');
    expect(el.querySelector('textarea#composer')).toBeTruthy();
  });

  it('starts the study from a chat message with a place, with no form', async () => {
    const fixture = TestBed.createComponent(App);
    TestBed.inject(ResearchStore).send('what can I open at 30.0074, 31.4913?');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.bubble')?.textContent).toContain('30.0074, 31.4913');
    expect(el.querySelector('app-msg-site .locked')).toBeTruthy();
    expect(el.querySelector('app-msg-site form')).toBeNull();
    expect(el.textContent).toContain('I’ll study this location');
  });

  it('asks where the site is when the message has no place', async () => {
    const fixture = TestBed.createComponent(App);
    TestBed.inject(ResearchStore).send('what business can I open?');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Where is the place?');
    expect(el.querySelector('app-msg-site form')).toBeTruthy();
  });
});
