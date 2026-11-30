import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { environment } from '../environments/environment';
import { ChatView } from './research/chat-view';
import { ResearchStore } from './research/research.store';
import { SidePanel } from './research/side-panel';
import { Avatar } from './ui/avatar';

/** E2: the shell. Floating glass sidebar, the chat, and the Sources/Documents inspector. */
@Component({
  selector: 'app-root',
  imports: [Avatar, ChatView, SidePanel],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly store = inject(ResearchStore);
  protected readonly demo = environment.useMock;
}
