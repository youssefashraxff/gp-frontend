import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { environment } from '../environments/environment';
import { ResearchStore } from './research/research.store';
import { RunView } from './research/run-view';
import { SidePanel } from './research/side-panel';
import { StartView } from './research/start-view';
import { Avatar } from './ui/avatar';

/** E2: the app shell. Studies on the left, the chat in the middle, Sources and Documents on the right. */
@Component({
  selector: 'app-root',
  imports: [Avatar, StartView, RunView, SidePanel],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly store = inject(ResearchStore);
  protected readonly demo = environment.useMock;
}
